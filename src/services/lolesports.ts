import type {
  DetailsParticipantStats,
  EventDetails,
  EventGame,
  LiveDetailsResponse,
  LiveGameSnapshot,
  LiveWindowResponse,
  NormalizedPlayer,
  NormalizedTeam,
  ParticipantMetadata,
  ScheduleEvent,
  ScheduleResult,
  TeamWindowStats,
} from "@/types/lolesports";
import { createCache, DAY } from "./cache";
import { getLatestWindowTimestamp } from "@/utils/time";

export const LOLESPORTS_API_KEY = "0TvQnueqKa5mxJntVWt0w4LpLfEkrV1Ta8rQBb9Z";
export const LOLESPORTS_PERSISTED_BASE_URL =
  "https://esports-api.lolesports.com/persisted/gw";
const DEFAULT_LOCALE = "pt-BR";

export class ApiError extends Error {
  readonly status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

interface RawScheduleResponse {
  data?: {
    schedule?: {
      events?: ScheduleEvent[];
      pages?: {
        older?: string | null;
        newer?: string | null;
      };
    };
  };
}

interface RawEventDetailsResponse {
  data?: {
    event?: EventDetails;
  };
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.min(100, Math.max(0, value));
}

function computeHealthPercent(
  currentHealth: number,
  maxHealth: number,
): number {
  if (
    !Number.isFinite(currentHealth) ||
    !Number.isFinite(maxHealth) ||
    maxHealth <= 0
  ) {
    return 0;
  }
  return clampPercent(Math.round((currentHealth / maxHealth) * 100));
}

function indexParticipantMetadata(
  metadataList: ParticipantMetadata[] | undefined,
): Map<number, ParticipantMetadata> {
  const map = new Map<number, ParticipantMetadata>();
  if (!Array.isArray(metadataList)) {
    return map;
  }
  for (const metadata of metadataList) {
    map.set(metadata.participantId, metadata);
  }
  return map;
}

function normalizeTeam(
  teamStats: TeamWindowStats,
  metadataMap: Map<number, ParticipantMetadata>,
  detailsMap: Map<number, DetailsParticipantStats>,
): NormalizedTeam {
  const players: NormalizedPlayer[] = teamStats.participants.map(
    (participant) => {
      const metadata = metadataMap.get(participant.participantId);
      const details = detailsMap.get(participant.participantId);

      const items = (details?.items ?? []).filter(
        (id) => Number.isFinite(id) && id > 0,
      );

      return {
        participantId: participant.participantId,
        summonerName:
          metadata?.summonerName ?? `Player ${participant.participantId}`,
        championId: metadata?.championId ?? "",
        role: metadata?.role ?? "unknown",
        level: participant.level,
        kills: participant.kills,
        deaths: participant.deaths,
        assists: participant.assists,
        creepScore: participant.creepScore,
        totalGold: participant.totalGold,
        currentHealth: participant.currentHealth,
        maxHealth: participant.maxHealth,
        healthPercent: computeHealthPercent(
          participant.currentHealth,
          participant.maxHealth,
        ),
        championDamageShare: clampPercent(
          (details?.championDamageShare ?? 0) * 100,
        ),
        killParticipation: clampPercent(
          (details?.killParticipation ?? 0) * 100,
        ),
        items,
      };
    },
  );

  return {
    totalGold: teamStats.totalGold,
    inhibitors: teamStats.inhibitors,
    towers: teamStats.towers,
    barons: teamStats.barons,
    totalKills: teamStats.totalKills,
    dragons: Array.isArray(teamStats.dragons) ? teamStats.dragons : [],
    players,
  };
}

const schedules = createCache<ScheduleResult>(12);
const events = createCache<EventDetails>();

interface RequestOptions {
  hl?: string;
  signal?: AbortSignal;
  force?: boolean;
}

export function getSchedule(
  options?: RequestOptions & {
    pageToken?: string;
  },
): Promise<ScheduleResult> {
  const hl = options?.hl ?? DEFAULT_LOCALE;
  const params = new URLSearchParams({ hl });

  if (options?.pageToken) {
    params.set("pageToken", options.pageToken);
  }

  const url = `${LOLESPORTS_PERSISTED_BASE_URL}/getSchedule?${params.toString()}`;
  return schedules.get(
    url,
    (signal) => fetchSchedule(url, signal),
    ({ events }) =>
      options?.pageToken && events.every((event) => event.state === "completed")
        ? 300_000
        : 30_000,
    options,
  );
}

async function fetchSchedule(
  url: string,
  signal: AbortSignal,
): Promise<ScheduleResult> {
  const response = await fetch(url, {
    headers: {
      "x-api-key": LOLESPORTS_API_KEY,
    },
    signal: AbortSignal.any([signal, AbortSignal.timeout(18_000)]),
  });

  if (!response.ok) {
    throw new ApiError(
      `Failed to fetch schedule (HTTP ${response.status})`,
      response.status,
    );
  }

  const payload = (await response.json()) as RawScheduleResponse;
  const schedule = payload?.data?.schedule;

  if (!schedule || !Array.isArray(schedule.events)) {
    throw new ApiError(
      "Malformed schedule response from LoL Esports API",
      response.status,
    );
  }

  return {
    events: schedule.events,
    pages: {
      older: schedule.pages?.older ?? null,
      newer: schedule.pages?.newer ?? null,
    },
  };
}

export function getEventDetails(
  matchId: string,
  options?: RequestOptions,
): Promise<EventDetails> {
  const hl = options?.hl ?? DEFAULT_LOCALE;
  const url = `${LOLESPORTS_PERSISTED_BASE_URL}/getEventDetails?hl=${encodeURIComponent(hl)}&id=${encodeURIComponent(matchId)}`;

  return events.get(
    url,
    (signal) => fetchEvent(url, signal),
    (event) => {
      const games = event.match.games;
      return games.some((game) => game.state === "completed") &&
        games.every(
          (game) => game.state === "completed" || game.state === "unneeded",
        )
        ? DAY
        : 30_000;
    },
    options,
  );
}

async function fetchEvent(
  url: string,
  signal: AbortSignal,
): Promise<EventDetails> {
  const response = await fetch(url, {
    headers: {
      "x-api-key": LOLESPORTS_API_KEY,
    },
    signal: AbortSignal.any([signal, AbortSignal.timeout(18_000)]),
  });

  if (!response.ok) {
    throw new ApiError(
      `Failed to fetch event details (HTTP ${response.status})`,
      response.status,
    );
  }

  const payload = (await response.json()) as RawEventDetailsResponse;
  const event = payload?.data?.event;

  if (!event) {
    throw new ApiError("Event details not found", response.status);
  }

  return event;
}

export function normalizeLiveSnapshot(
  windowData: LiveWindowResponse,
  detailsData: LiveDetailsResponse | null,
): LiveGameSnapshot | null {
  if (!Array.isArray(windowData.frames) || windowData.frames.length === 0) {
    return null;
  }

  const lastWindowFrame = windowData.frames[windowData.frames.length - 1];

  const detailsMap = new Map<number, DetailsParticipantStats>();
  if (
    detailsData &&
    Array.isArray(detailsData.frames) &&
    detailsData.frames.length > 0
  ) {
    const lastDetailsFrame = detailsData.frames[detailsData.frames.length - 1];
    if (Array.isArray(lastDetailsFrame.participants)) {
      for (const participant of lastDetailsFrame.participants) {
        detailsMap.set(participant.participantId, participant);
      }
    }
  }

  const blueMetadataMap = indexParticipantMetadata(
    windowData.gameMetadata?.blueTeamMetadata?.participantMetadata,
  );
  const redMetadataMap = indexParticipantMetadata(
    windowData.gameMetadata?.redTeamMetadata?.participantMetadata,
  );

  return {
    gameId: windowData.esportsGameId,
    esportsMatchId: windowData.esportsMatchId,
    patchVersion: windowData.gameMetadata?.patchVersion,
    timestamp: lastWindowFrame.rfc460Timestamp,
    gameState: lastWindowFrame.gameState,
    blueTeam: normalizeTeam(
      lastWindowFrame.blueTeam,
      blueMetadataMap,
      detailsMap,
    ),
    redTeam: normalizeTeam(lastWindowFrame.redTeam, redMetadataMap, detailsMap),
  };
}

export function selectDefaultGameId(games: EventGame[]): string | null {
  if (games.length === 0) {
    return null;
  }

  const inProgressGame = games.find((game) => game.state === "inProgress");
  if (inProgressGame) {
    return inProgressGame.id;
  }

  for (let index = games.length - 1; index >= 0; index -= 1) {
    if (games[index].state === "completed") {
      return games[index].id;
    }
  }

  const firstNeededGame = games.find((game) => game.state !== "unneeded");
  return firstNeededGame ? firstNeededGame.id : null;
}

const windows = createCache<LiveWindowResponse | null>();
const details = createCache<LiveDetailsResponse | null>();
const finals = createCache<LiveGameSnapshot>();

async function fetchFrame<T>(
  url: string,
  signal: AbortSignal,
): Promise<T | null> {
  const response = await fetch(url, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(18_000)]),
  });
  if (response.status === 204 || response.status === 404) return null;
  if (!response.ok)
    throw new ApiError(
      `Falha no feed (HTTP ${response.status})`,
      response.status,
    );
  return response.json();
}

function frameUrl(kind: "window" | "details", gameId: string, time: number) {
  return `/api/feed?kind=${kind}&id=${encodeURIComponent(gameId)}&time=${time}`;
}

// These values belong to one game, including when polling is suspended.
export function createLiveReader(gameId: string) {
  let lastDetails: LiveDetailsResponse | null = null;
  let nextDetailsAt = 0;
  let offset = -30_000;
  let previous: LiveGameSnapshot | null = null;

  return async function read(
    signal: AbortSignal,
    completed: boolean,
    force = false,
    onPreview?: (snapshot: LiveGameSnapshot) => void,
  ) {
    const final = finals.read(gameId);
    if (final && !force) return final;

    const now = new Date();
    const loadWindow = (time: number) => {
      const url = frameUrl("window", gameId, time);
      return windows.get(
        url,
        (shared) => fetchFrame<LiveWindowResponse>(url, shared),
        0,
        { signal },
      );
    };

    if (completed) offset = -60_000;
    let time = Date.parse(getLatestWindowTimestamp(offset, now));
    let frame = await loadWindow(time);
    signal.throwIfAborted();
    if (!frame?.frames.length && offset === -30_000) {
      // Some games only publish frames with the original one-minute delay.
      offset = -60_000;
      time = Date.parse(getLatestWindowTimestamp(offset, now));
      frame = await loadWindow(time);
      signal.throwIfAborted();
    }
    const latest = frame?.frames.at(-1);
    if (!frame || !latest) return null;

    if (
      previous &&
      Date.parse(latest.rfc460Timestamp) < Date.parse(previous.timestamp)
    ) {
      return previous;
    }
    const finished = latest.gameState === "finished";
    const unchanged =
      previous?.timestamp === latest.rfc460Timestamp &&
      previous?.gameState === latest.gameState;
    const current = unchanged
      ? previous
      : normalizeLiveSnapshot(frame, lastDetails);
    let snapshot = current;
    if (force || finished || time >= nextDetailsAt) {
      if (current && !unchanged) onPreview?.(current);
      const url = frameUrl("details", gameId, time);
      const fresh = await details
        .get(url, (shared) => fetchFrame<LiveDetailsResponse>(url, shared), 0, {
          signal,
        })
        .catch(() => null);
      signal.throwIfAborted();
      nextDetailsAt = time + 30_000;
      const last = fresh?.frames.at(-1);
      if (
        fresh &&
        last &&
        (!lastDetails ||
          last.rfc460Timestamp !== lastDetails.frames.at(-1)?.rfc460Timestamp)
      ) {
        lastDetails = fresh;
        snapshot = normalizeLiveSnapshot(frame, fresh);
      }
    }
    previous = snapshot;
    if (snapshot && finished) finals.write(gameId, snapshot, DAY);
    return snapshot;
  };
}
