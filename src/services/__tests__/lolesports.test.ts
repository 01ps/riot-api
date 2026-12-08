import { describe, it, expect } from "vitest";
import type {
  EventGame,
  LiveDetailsResponse,
  LiveWindowResponse,
  TeamWindowStats,
  WindowFrame,
} from "@/types/lolesports";
import {
  formatGold,
  formatGoldDiff,
  getLatestWindowTimestamp,
} from "@/utils/time";
import {
  normalizeLiveSnapshot,
  selectDefaultGameId,
} from "@/services/lolesports";

function createTeamStats(
  participants: TeamWindowStats["participants"],
): TeamWindowStats {
  return {
    totalGold: participants.reduce((sum, p) => sum + p.totalGold, 0),
    inhibitors: 1,
    towers: 4,
    barons: 1,
    totalKills: participants.reduce((sum, p) => sum + p.kills, 0),
    dragons: ["infernal", "ocean"],
    participants,
  };
}

function createWindowResponse(frames: WindowFrame[]): LiveWindowResponse {
  return {
    esportsGameId: "game-100",
    esportsMatchId: "match-200",
    gameMetadata: {
      patchVersion: "15.10.1",
      blueTeamMetadata: {
        esportsTeamId: "team-blue",
        participantMetadata: [
          {
            participantId: 2,
            summonerName: "BlueJungle",
            championId: "LeeSin",
            role: "jungle",
          },
          {
            participantId: 1,
            summonerName: "BlueTop",
            championId: "Aatrox",
            role: "top",
          },
        ],
      },
      redTeamMetadata: {
        esportsTeamId: "team-red",
        participantMetadata: [
          {
            participantId: 7,
            summonerName: "RedJungle",
            championId: "Viego",
            role: "jungle",
          },
          {
            participantId: 6,
            summonerName: "RedTop",
            championId: "Renekton",
            role: "top",
          },
        ],
      },
    },
    frames,
  };
}

describe("getLatestWindowTimestamp", () => {
  it("floors timestamps to a 10-second UTC boundary", () => {
    const now = new Date("2026-05-15T14:23:49.999Z");
    expect(getLatestWindowTimestamp(0, now)).toBe("2026-05-15T14:23:40.000Z");
    expect(getLatestWindowTimestamp(-60_000, now)).toBe(
      "2026-05-15T14:22:40.000Z",
    );
  });

  it("handles exact UTC rollover across month and year boundaries", () => {
    const newYear = new Date("2026-01-01T00:00:25.500Z");
    expect(getLatestWindowTimestamp(-60_000, newYear)).toBe(
      "2025-12-31T23:59:20.000Z",
    );
  });

  it("preserves exact 10-second boundaries without shifting earlier", () => {
    const exact = new Date("2026-03-01T00:00:00.000Z");
    expect(getLatestWindowTimestamp(-60_000, exact)).toBe(
      "2026-02-28T23:59:00.000Z",
    );
  });
});

describe("formatGold and formatGoldDiff", () => {
  it("formats gold values below and above 1000", () => {
    expect(formatGold(0)).toBe("0");
    expect(formatGold(850)).toBe("850");
    expect(formatGold(999.4)).toBe("999");
    expect(formatGold(1000)).toBe("1.0k");
    expect(formatGold(12540)).toBe("12.5k");
  });

  it("formats positive, negative, and zero gold differentials", () => {
    expect(formatGoldDiff(2300)).toBe("+2.3k");
    expect(formatGoldDiff(-1200)).toBe("-1.2k");
    expect(formatGoldDiff(0)).toBe("0");
    expect(formatGoldDiff(450)).toBe("+450");
    expect(formatGoldDiff(-325)).toBe("-325");
  });
});

describe("normalizeLiveSnapshot", () => {
  it("returns null when frames array is empty", () => {
    const windowData = createWindowResponse([]);
    expect(normalizeLiveSnapshot(windowData, null)).toBeNull();
  });

  it("picks the last frame even when frame count is not 10", () => {
    const frame1: WindowFrame = {
      rfc460Timestamp: "2026-05-15T14:20:00.000Z",
      gameState: "in_game",
      blueTeam: createTeamStats([
        {
          participantId: 1,
          totalGold: 4000,
          level: 8,
          kills: 1,
          deaths: 0,
          assists: 1,
          creepScore: 100,
          currentHealth: 1000,
          maxHealth: 1500,
        },
      ]),
      redTeam: createTeamStats([
        {
          participantId: 6,
          totalGold: 3800,
          level: 8,
          kills: 0,
          deaths: 1,
          assists: 0,
          creepScore: 95,
          currentHealth: 1200,
          maxHealth: 1600,
        },
      ]),
    };

    const frame2: WindowFrame = {
      rfc460Timestamp: "2026-05-15T14:20:10.000Z",
      gameState: "paused",
      blueTeam: createTeamStats([
        {
          participantId: 1,
          totalGold: 5200,
          level: 10,
          kills: 2,
          deaths: 0,
          assists: 2,
          creepScore: 130,
          currentHealth: 1400,
          maxHealth: 1800,
        },
      ]),
      redTeam: createTeamStats([
        {
          participantId: 6,
          totalGold: 4900,
          level: 9,
          kills: 1,
          deaths: 2,
          assists: 0,
          creepScore: 120,
          currentHealth: 900,
          maxHealth: 1700,
        },
      ]),
    };

    const snapshot = normalizeLiveSnapshot(
      createWindowResponse([frame1, frame2]),
      null,
    );

    expect(snapshot).not.toBeNull();
    expect(snapshot?.timestamp).toBe("2026-05-15T14:20:10.000Z");
    expect(snapshot?.gameState).toBe("paused");
    expect(snapshot?.blueTeam.players[0].totalGold).toBe(5200);
    expect(snapshot?.redTeam.players[0].totalGold).toBe(4900);
  });

  it("pairs players by participantId rather than array index, handles maxHealth === 0, and filters item ID 0", () => {
    const windowFrame: WindowFrame = {
      rfc460Timestamp: "2026-05-15T14:25:00.000Z",
      gameState: "in_game",
      blueTeam: createTeamStats([
        {
          participantId: 1,
          totalGold: 9500,
          level: 13,
          kills: 4,
          deaths: 1,
          assists: 3,
          creepScore: 210,
          currentHealth: 100,
          maxHealth: 0,
        },
        {
          participantId: 2,
          totalGold: 8200,
          level: 12,
          kills: 2,
          deaths: 2,
          assists: 7,
          creepScore: 165,
          currentHealth: 1500,
          maxHealth: 2000,
        },
      ]),
      redTeam: createTeamStats([
        {
          participantId: 6,
          totalGold: 8900,
          level: 13,
          kills: 3,
          deaths: 2,
          assists: 2,
          creepScore: 198,
          currentHealth: 2500,
          maxHealth: 2000,
        },
        {
          participantId: 7,
          totalGold: 7900,
          level: 11,
          kills: 1,
          deaths: 3,
          assists: 4,
          creepScore: 150,
          currentHealth: 0,
          maxHealth: 1800,
        },
      ]),
    };

    const detailsData: LiveDetailsResponse = {
      frames: [
        {
          rfc460Timestamp: "2026-05-15T14:24:50.000Z",
          participants: [],
        },
        {
          rfc460Timestamp: "2026-05-15T14:25:00.000Z",
          participants: [
            {
              participantId: 7,
              level: 11,
              kills: 1,
              deaths: 3,
              assists: 4,
              totalGoldEarned: 7900,
              creepScore: 150,
              killParticipation: 0.5,
              championDamageShare: 0.18,
              wardsPlaced: 12,
              wardsDestroyed: 4,
              items: [3153, 0, 3047, 0],
            },
            {
              participantId: 1,
              level: 13,
              kills: 4,
              deaths: 1,
              assists: 3,
              totalGoldEarned: 9500,
              creepScore: 210,
              killParticipation: 0.7,
              championDamageShare: 0.31,
              wardsPlaced: 9,
              wardsDestroyed: 3,
              items: [6692, 3071, 0, 0, 3047, -1],
            },
            {
              participantId: 6,
              level: 13,
              kills: 3,
              deaths: 2,
              assists: 2,
              totalGoldEarned: 8900,
              creepScore: 198,
              killParticipation: 0.62,
              championDamageShare: 0.27,
              wardsPlaced: 8,
              wardsDestroyed: 2,
              items: [0, 3071, 3111],
            },
            {
              participantId: 2,
              level: 12,
              kills: 2,
              deaths: 2,
              assists: 7,
              totalGoldEarned: 8200,
              creepScore: 165,
              killParticipation: 0.9,
              championDamageShare: 0.22,
              wardsPlaced: 14,
              wardsDestroyed: 6,
              items: [6610, 0, 3111],
            },
          ],
        },
      ],
    };

    const snapshot = normalizeLiveSnapshot(
      createWindowResponse([windowFrame]),
      detailsData,
    );

    expect(snapshot).not.toBeNull();
    if (!snapshot) return;

    const blueTop = snapshot.blueTeam.players.find(
      (p) => p.participantId === 1,
    );
    const blueJungle = snapshot.blueTeam.players.find(
      (p) => p.participantId === 2,
    );
    const redTop = snapshot.redTeam.players.find((p) => p.participantId === 6);
    const redJungle = snapshot.redTeam.players.find(
      (p) => p.participantId === 7,
    );

    expect(blueTop).toMatchObject({
      summonerName: "BlueTop",
      championId: "Aatrox",
      role: "top",
      healthPercent: 0,
      items: [6692, 3071, 3047],
    });
    expect(Number.isFinite(blueTop?.healthPercent)).toBe(true);
    expect(blueTop?.championDamageShare).toBeCloseTo(31);
    expect(blueTop?.killParticipation).toBeCloseTo(70);

    expect(blueJungle).toMatchObject({
      summonerName: "BlueJungle",
      championId: "LeeSin",
      role: "jungle",
      healthPercent: 75,
      items: [6610, 3111],
    });
    expect(blueJungle?.killParticipation).toBeCloseTo(90);

    expect(redTop).toMatchObject({
      summonerName: "RedTop",
      championId: "Renekton",
      role: "top",
      healthPercent: 100,
      items: [3071, 3111],
    });

    expect(redJungle).toMatchObject({
      summonerName: "RedJungle",
      championId: "Viego",
      role: "jungle",
      healthPercent: 0,
      items: [3153, 3047],
    });
  });
});

describe("selectDefaultGameId", () => {
  it("prefers an inProgress game over completed and unstarted games", () => {
    const games: EventGame[] = [
      { id: "g1", number: 1, state: "completed" },
      { id: "g2", number: 2, state: "inProgress" },
      { id: "g3", number: 3, state: "unstarted" },
    ];
    expect(selectDefaultGameId(games)).toBe("g2");
  });

  it("falls back to the last completed game when none is inProgress", () => {
    const games: EventGame[] = [
      { id: "g1", number: 1, state: "completed" },
      { id: "g2", number: 2, state: "completed" },
      { id: "g3", number: 3, state: "unneeded" },
    ];
    expect(selectDefaultGameId(games)).toBe("g2");
  });

  it("ignores unneeded games and picks the first non-unneeded game", () => {
    const games: EventGame[] = [
      { id: "g1", number: 1, state: "unneeded" },
      { id: "g2", number: 2, state: "unstarted" },
      { id: "g3", number: 3, state: "unstarted" },
    ];
    expect(selectDefaultGameId(games)).toBe("g2");
  });

  it("returns null when all games are unneeded or list is empty", () => {
    expect(selectDefaultGameId([])).toBeNull();
    expect(
      selectDefaultGameId([
        { id: "g1", number: 1, state: "unneeded" },
        { id: "g2", number: 2, state: "unneeded" },
      ]),
    ).toBeNull();
  });
});
