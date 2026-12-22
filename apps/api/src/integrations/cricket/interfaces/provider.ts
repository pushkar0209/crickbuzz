import type { MatchFormat, MatchStatus } from "@krikbuzz/shared";

export interface NormalizedTeam {
  sourceId: string;
  name: string;
  shortName: string;
  country?: string;
}

export interface NormalizedPlayer {
  sourceId: string;
  name: string;
  country?: string;
  role?: string;
}

export interface NormalizedVenue {
  sourceId: string;
  name: string;
  city?: string;
  country?: string;
}

export interface NormalizedCompetition {
  sourceId: string;
  key: string;
  name: string;
  shortName: string;
  format: MatchFormat;
}

export interface NormalizedMatchSummary {
  sourceMatchId: string;
  provider: string;
  competitionName: string;
  format: MatchFormat;
  status: MatchStatus;
  startDate: string;
  teamA: NormalizedTeam;
  teamB: NormalizedTeam;
  venue?: NormalizedVenue;
  outcomeText?: string;
  updatedAt: string;
}

export interface NormalizedScorecard {
  sourceMatchId: string;
  provider: string;
  innings: Array<{
    inningsNumber: number;
    battingTeamName: string;
    totalRuns: number;
    totalWickets: number;
    totalOvers: number;
  }>;
  updatedAt: string;
}

export interface NormalizedBallEvent {
  sourceMatchId: string;
  inningsNumber: number;
  overNumber: number;
  ballInOver: number;
  batterName: string;
  bowlerName: string;
  runs: number;
  isWicket: boolean;
  timestamp: string;
}

export interface ProviderHealthStatus {
  provider: string;
  configured: boolean;
  healthy: boolean;
  mode: "live" | "historical" | "unconfigured";
  message: string;
  rateLimitRemaining?: number;
  lastCheckedAt: string;
}

export interface CricketDataProvider {
  readonly name: string;
  isConfigured(): boolean;
  getHealth(): Promise<ProviderHealthStatus>;
  getUpcomingFixtures(): Promise<NormalizedMatchSummary[]>;
  getLiveMatches(): Promise<NormalizedMatchSummary[]>;
  getCompletedMatches(limit?: number): Promise<NormalizedMatchSummary[]>;
  getMatchDetails(sourceMatchId: string): Promise<NormalizedMatchSummary | null>;
  getScorecard(sourceMatchId: string): Promise<NormalizedScorecard | null>;
  getBallByBallEvents(sourceMatchId: string): Promise<NormalizedBallEvent[]>;
  getTeams(): Promise<NormalizedTeam[]>;
  getPlayers(query?: string): Promise<NormalizedPlayer[]>;
  getCompetitions(): Promise<NormalizedCompetition[]>;
  getVenues(): Promise<NormalizedVenue[]>;
}
