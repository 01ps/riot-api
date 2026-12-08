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
import { getLatestWindowTimestamp } from "@/utils/time";

export const LOLESPORTS_API_KEY = "0TvQnueqKa5mxJntVWt0w4LpLfEkrV1Ta8rQBb9Z";
export const LOLESPORTS_PERSISTED_BASE_URL =
  "https://esports-api.lolesports.com/persisted/gw";
export const LOLESPORTS_LIVESTATS_BASE_URL =
  "https://feed.lolesports.com/livestats/v1";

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

export async function getSchedule(options?: {
  pageToken?: string;
  hl?: string;
  signal?: AbortSignal;
}): Promise<ScheduleResult> {
  const hl = options?.hl ?? DEFAULT_LOCALE;
  const params = new URLSearchParams({ hl });

  if (options?.pageToken) {
    params.set("pageToken", options.pageToken);
  }

  const url = `${LOLESPORTS_PERSISTED_BASE_URL}/getSchedule?${params.toString()}`;
  const response = await fetch(url, {
    headers: {
      "x-api-key": LOLESPORTS_API_KEY,
    },
    signal: options?.signal,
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

export async function getEventDetails(
  matchId: string,
  options?: {
    hl?: string;
    signal?: AbortSignal;
  },
): Promise<EventDetails> {
  const hl = options?.hl ?? DEFAULT_LOCALE;
  const url = `${LOLESPORTS_PERSISTED_BASE_URL}/getEventDetails?hl=${encodeURIComponent(hl)}&id=${encodeURIComponent(matchId)}`;

  const response = await fetch(url, {
    headers: {
      "x-api-key": LOLESPORTS_API_KEY,
    },
    signal: options?.signal,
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
    redTeam: normalizeTeam(
      lastWindowFrame.redTeam,
      redMetadataMap,
      detailsMap,
    ),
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

async function fetchLiveWindow(
  gameId: string,
  startingTime: string,
  signal?: AbortSignal,
): Promise<LiveWindowResponse | null> {
  const url = `${LOLESPORTS_LIVESTATS_BASE_URL}/window/${encodeURIComponent(gameId)}?startingTime=${encodeURIComponent(startingTime)}`;
  const response = await fetch(url, { signal });

  if (response.status === 204 || response.status === 404) {
    return null;
  }

  if (!response.ok) {
    throw new ApiError(
      `Failed to fetch live window (HTTP ${response.status})`,
      response.status,
    );
  }

  const body = await response.text();
  if (!body.trim()) {
    return null;
  }

  return JSON.parse(body) as LiveWindowResponse;
}

async function fetchLiveDetailsSafe(
  gameId: string,
  startingTime: string,
  signal?: AbortSignal,
): Promise<LiveDetailsResponse | null> {
  const url = `${LOLESPORTS_LIVESTATS_BASE_URL}/details/${encodeURIComponent(gameId)}?startingTime=${encodeURIComponent(startingTime)}`;

  try {
    const response = await fetch(url, { signal });
    if (response.status === 204 || response.status === 404 || !response.ok) {
      return null;
    }

    const body = await response.text();
    if (!body.trim()) {
      return null;
    }

    return JSON.parse(body) as LiveDetailsResponse;
  } catch {
    return null;
  }
}

export async function getLiveGameSnapshot(
  gameId: string,
  options?: {
    startingTime?: string;
    signal?: AbortSignal;
  },
): Promise<LiveGameSnapshot | null> {
  const startingTime = options?.startingTime ?? getLatestWindowTimestamp();

  const [windowData, detailsData] = await Promise.all([
    fetchLiveWindow(gameId, startingTime, options?.signal),
    fetchLiveDetailsSafe(gameId, startingTime, options?.signal),
  ]);

  if (!windowData) {
    return null;
  }

  return normalizeLiveSnapshot(windowData, detailsData);
}
