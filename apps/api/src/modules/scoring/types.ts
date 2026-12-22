export interface ScoringPlayerRef {
  id: string;
  name: string;
}

export interface LiveBatterLine {
  playerId: string;
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  isOut: boolean;
  dismissalText?: string;
}

export interface LiveBowlerLine {
  playerId: string;
  name: string;
  ballsBowled: number;
  overs: string;
  maidens: number;
  runsConceded: number;
  wickets: number;
  economy: number;
  wides: number;
  noballs: number;
}

export interface BallInput {
  batterId: string;
  batterName: string;
  nonStrikerId: string;
  nonStrikerName: string;
  bowlerId: string;
  bowlerName: string;
  batterRuns: number;
  wides?: number;
  noballs?: number;
  byes?: number;
  legbyes?: number;
  penalty?: number;
  wicket?: {
    playerOutId: string;
    playerOutName: string;
    kind: string;
    fielderName?: string;
  };
}

export interface BallTimelineItem {
  sequenceNo: number;
  inningsNumber: number;
  overNumber: number;
  ballInOver: number;
  label: string;
  batterName: string;
  bowlerName: string;
  totalRuns: number;
  batterRuns: number;
  isFour: boolean;
  isSix: boolean;
  isWicket: boolean;
  isExtra: boolean;
  commentaryHint: string;
}

export interface OverSummaryItem {
  over: number;
  runs: number;
  wickets: number;
  cumulativeRuns: number;
  runRate: number;
  momentumScore: number;
}

export interface FallOfWicketItem {
  wicketNo: number;
  teamScore: number;
  overText: string;
  playerOutName: string;
  kind: string;
}

export interface InningsState {
  inningsNumber: 1 | 2;
  battingTeamId: string;
  battingTeamName: string;
  bowlingTeamId: string;
  bowlingTeamName: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  oversText: string;
  extras: {
    total: number;
    wides: number;
    noballs: number;
    byes: number;
    legbyes: number;
    penalty: number;
  };
  currentOverRuns: number;
  currentOverLegalBalls: number;
  currentOverBowlerId: string | null;
  dotBalls: number;
  foursCount: number;
  sixesCount: number;
  batters: Record<string, LiveBatterLine>;
  battingOrder: string[];
  bowlers: Record<string, LiveBowlerLine>;
  bowlingOrder: string[];
  fallOfWickets: FallOfWicketItem[];
  overSummaries: OverSummaryItem[];
}

export interface WinProbabilityEstimate {
  teamAId: string;
  teamAName: string;
  teamAProb: number;
  teamBId: string;
  teamBName: string;
  teamBProb: number;
  model: string;
  isEstimate: true;
  note: string;
}

export interface ScoringMatchState {
  matchId: string;
  format: "T20" | "ODI" | "TEST";
  oversLimit: number;
  ballsPerOver: number;
  status: "LIVE" | "INNINGS_BREAK" | "COMPLETED";
  teamA: { id: string; name: string; shortName: string };
  teamB: { id: string; name: string; shortName: string };
  currentInningsIndex: 0 | 1;
  innings: [InningsState] | [InningsState, InningsState];
  strikerId: string;
  nonStrikerId: string;
  currentBowlerId: string;
  partnership: {
    runs: number;
    balls: number;
  };
  targetRuns: number | null;
  sequenceNo: number;
  recentBalls: BallTimelineItem[];
  outcomeText: string | null;
  winnerTeamId: string | null;
  winProbability: WinProbabilityEstimate | null;
  updatedAt: string;
}
