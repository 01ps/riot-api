export type ScheduleEventState = "unstarted" | "inProgress" | "completed";

export interface ScheduleTeamResult {
  outcome: "win" | "loss" | null;
  gameWins: number;
}

export interface ScheduleTeamRecord {
  wins: number;
  losses: number;
}

export interface ScheduleTeam {
  name: string;
  code: string;
  image?: string;
  result?: ScheduleTeamResult | null;
  record?: ScheduleTeamRecord | null;
}

export interface ScheduleMatch {
  id: string;
  flags?: string[];
  teams: ScheduleTeam[];
  strategy?: {
    type: string;
    count: number;
  };
}

export interface ScheduleLeague {
  name: string;
  slug: string;
  image?: string;
}

export interface ScheduleEvent {
  startTime: string;
  state: ScheduleEventState;
  type: string;
  blockName?: string;
  league: ScheduleLeague;
  match?: ScheduleMatch;
}

export interface ScheduleResult {
  events: ScheduleEvent[];
  pages: {
    older: string | null;
    newer: string | null;
  };
}

export type EventGameState =
  | "unstarted"
  | "inProgress"
  | "completed"
  | "unneeded";

export interface EventGameTeamSide {
  id: string;
  side: "blue" | "red";
}

export interface EventGame {
  number: number;
  id: string;
  state: EventGameState;
  teams?: EventGameTeamSide[];
}

export interface EventTeam {
  id?: string;
  name: string;
  code: string;
  image?: string;
  result?: {
    gameWins: number;
  } | null;
}

export interface EventDetails {
  id: string;
  type: string;
  league: {
    id?: string;
    slug?: string;
    name: string;
    image?: string;
  };
  match: {
    id?: string;
    strategy?: {
      type: string;
      count: number;
    };
    teams: EventTeam[];
    games: EventGame[];
  };
}

export type LiveGameState = "in_game" | "paused" | "finished";

export interface ParticipantMetadata {
  participantId: number;
  esportsPlayerId?: string;
  summonerName: string;
  championId: string;
  role: string;
}

export interface WindowParticipantStats {
  participantId: number;
  totalGold: number;
  level: number;
  kills: number;
  deaths: number;
  assists: number;
  creepScore: number;
  currentHealth: number;
  maxHealth: number;
}

export interface TeamWindowStats {
  totalGold: number;
  inhibitors: number;
  towers: number;
  barons: number;
  totalKills: number;
  dragons: string[];
  participants: WindowParticipantStats[];
}

export interface WindowFrame {
  rfc460Timestamp: string;
  gameState: LiveGameState;
  blueTeam: TeamWindowStats;
  redTeam: TeamWindowStats;
}

export interface LiveWindowResponse {
  esportsGameId: string;
  esportsMatchId: string;
  gameMetadata: {
    patchVersion?: string;
    blueTeamMetadata: {
      esportsTeamId?: string;
      participantMetadata: ParticipantMetadata[];
    };
    redTeamMetadata: {
      esportsTeamId?: string;
      participantMetadata: ParticipantMetadata[];
    };
  };
  frames: WindowFrame[];
}

export interface DetailsParticipantStats {
  participantId: number;
  level: number;
  kills: number;
  deaths: number;
  assists: number;
  totalGoldEarned: number;
  creepScore: number;
  killParticipation: number;
  championDamageShare: number;
  wardsPlaced: number;
  wardsDestroyed: number;
  items: number[];
}

export interface DetailsFrame {
  rfc460Timestamp: string;
  participants: DetailsParticipantStats[];
}

export interface LiveDetailsResponse {
  frames: DetailsFrame[];
}

export interface NormalizedPlayer {
  participantId: number;
  summonerName: string;
  championId: string;
  role: string;
  level: number;
  kills: number;
  deaths: number;
  assists: number;
  creepScore: number;
  totalGold: number;
  currentHealth: number;
  maxHealth: number;
  healthPercent: number;
  championDamageShare: number;
  killParticipation: number;
  items: number[];
}

export interface NormalizedTeam {
  totalGold: number;
  inhibitors: number;
  towers: number;
  barons: number;
  totalKills: number;
  dragons: string[];
  players: NormalizedPlayer[];
}

export interface LiveGameSnapshot {
  gameId: string;
  esportsMatchId: string;
  patchVersion?: string;
  timestamp: string;
  gameState: LiveGameState;
  blueTeam: NormalizedTeam;
  redTeam: NormalizedTeam;
}
