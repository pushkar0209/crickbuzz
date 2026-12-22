import type {
  BallInput,
  BallTimelineItem,
  InningsState,
  ScoringMatchState,
  WinProbabilityEstimate,
} from "./types.js";

const NON_BOWLER_WICKETS = new Set([
  "run out",
  "retired hurt",
  "retired out",
  "obstructing the field",
  "timed out",
  "handled the ball",
]);

export function formatOvers(legalBalls: number, ballsPerOver = 6): string {
  const completed = Math.floor(legalBalls / ballsPerOver);
  const rem = legalBalls % ballsPerOver;
  return `${completed}.${rem}`;
}

export function createInitialInnings(
  inningsNumber: 1 | 2,
  battingTeam: { id: string; name: string },
  bowlingTeam: { id: string; name: string }
): InningsState {
  return {
    inningsNumber,
    battingTeamId: battingTeam.id,
    battingTeamName: battingTeam.name,
    bowlingTeamId: bowlingTeam.id,
    bowlingTeamName: bowlingTeam.name,
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    oversText: "0.0",
    extras: { total: 0, wides: 0, noballs: 0, byes: 0, legbyes: 0, penalty: 0 },
    currentOverRuns: 0,
    currentOverLegalBalls: 0,
    currentOverBowlerId: null,
    dotBalls: 0,
    foursCount: 0,
    sixesCount: 0,
    batters: {},
    battingOrder: [],
    bowlers: {},
    bowlingOrder: [],
    fallOfWickets: [],
    overSummaries: [],
  };
}

export function calculateWinProbability(state: ScoringMatchState): WinProbabilityEstimate | null {
  if (state.status === "COMPLETED" || state.oversLimit <= 0) {
    return null;
  }

  const inn = state.innings[state.currentInningsIndex];
  if (!inn) {
    return null;
  }
  const totalBallsInInnings = state.oversLimit * state.ballsPerOver;
  const ballsRemaining = Math.max(0, totalBallsInInnings - inn.legalBalls);
  const wicketsInHand = Math.max(0, 10 - inn.wickets);

  let battingWinProb = 0.5;

  if (inn.inningsNumber === 2 && state.targetRuns !== null) {
    const runsNeeded = Math.max(0, state.targetRuns - inn.runs);
    if (runsNeeded === 0) {
      battingWinProb = 1;
    } else if (ballsRemaining === 0 || wicketsInHand === 0) {
      battingWinProb = 0;
    } else {
      const rrr = (runsNeeded / ballsRemaining) * state.ballsPerOver;
      const crr = inn.legalBalls > 0 ? (inn.runs / inn.legalBalls) * state.ballsPerOver : 7.5;
      const resourceFactor = (wicketsInHand / 10) * 0.65 + (ballsRemaining / totalBallsInInnings) * 0.35;
      const rateDiff = crr - rrr;
      const z = rateDiff * 0.35 + (resourceFactor - 0.5) * 2.2 - (runsNeeded > 60 && ballsRemaining < 24 ? 1.5 : 0);
      battingWinProb = 1 / (1 + Math.exp(-z));
    }
  } else {
    // 1st innings par-score logistic estimate (par ~ 8.2 RPO in T20, 5.5 in ODI)
    const parRpo = state.format === "T20" ? 8.2 : state.format === "ODI" ? 5.5 : 3.5;
    const crr = inn.legalBalls > 0 ? (inn.runs / inn.legalBalls) * state.ballsPerOver : parRpo;
    const z = (crr - parRpo) * 0.25 + ((wicketsInHand - 6) * 0.12);
    battingWinProb = 1 / (1 + Math.exp(-z));
  }

  const clampedBat = Math.min(0.98, Math.max(0.02, battingWinProb));
  const battingIsTeamA = inn.battingTeamId === state.teamA.id;
  const teamAProb = Math.round((battingIsTeamA ? clampedBat : 1 - clampedBat) * 100);
  const teamBProb = 100 - teamAProb;

  return {
    teamAId: state.teamA.id,
    teamAName: state.teamA.name,
    teamAProb,
    teamBId: state.teamB.id,
    teamBName: state.teamB.name,
    teamBProb,
    model: "statistical-logistic-v1",
    isEstimate: true,
    note: "Statistical estimate based on run rate, wickets in hand, and overs remaining; not a guaranteed outcome.",
  };
}

function ensureBatter(inn: InningsState, playerId: string, name: string) {
  if (!inn.batters[playerId]) {
    inn.batters[playerId] = {
      playerId,
      name,
      runs: 0,
      balls: 0,
      fours: 0,
      sixes: 0,
      strikeRate: 0,
      isOut: false,
    };
    inn.battingOrder.push(playerId);
  }
  return inn.batters[playerId];
}

function ensureBowler(inn: InningsState, playerId: string, name: string) {
  if (!inn.bowlers[playerId]) {
    inn.bowlers[playerId] = {
      playerId,
      name,
      ballsBowled: 0,
      overs: "0.0",
      maidens: 0,
      runsConceded: 0,
      wickets: 0,
      economy: 0,
      wides: 0,
      noballs: 0,
    };
    inn.bowlingOrder.push(playerId);
  }
  return inn.bowlers[playerId];
}

export function applyBallEvent(
  prev: ScoringMatchState,
  ball: BallInput
): {
  state: ScoringMatchState;
  timelineItem: BallTimelineItem;
  overCompleted: boolean;
  inningsCompleted: boolean;
  matchCompleted: boolean;
} {
  if (prev.status === "COMPLETED") {
    throw new Error("Cannot apply ball event to a completed match");
  }

  const state: ScoringMatchState = structuredClone(prev);
  if (state.status === "INNINGS_BREAK") {
    state.status = "LIVE";
  }

  const inn = state.innings[state.currentInningsIndex];
  if (!inn) {
    throw new Error("Active innings not found");
  }
  const bpo = state.ballsPerOver;

  const wides = ball.wides ?? 0;
  const noballs = ball.noballs ?? 0;
  const byes = ball.byes ?? 0;
  const legbyes = ball.legbyes ?? 0;
  const penalty = ball.penalty ?? 0;

  const isLegal = wides === 0 && noballs === 0;
  const extrasTotalThisBall = wides + noballs + byes + legbyes + penalty;
  const totalRunsThisBall = ball.batterRuns + extrasTotalThisBall;

  const batter = ensureBatter(inn, ball.batterId, ball.batterName);
  ensureBatter(inn, ball.nonStrikerId, ball.nonStrikerName);
  const bowler = ensureBowler(inn, ball.bowlerId, ball.bowlerName);

  state.strikerId = ball.batterId;
  state.nonStrikerId = ball.nonStrikerId;
  state.currentBowlerId = ball.bowlerId;

  const overNumberBefore = Math.floor(inn.legalBalls / bpo);
  if (isLegal) {
    inn.legalBalls += 1;
    inn.currentOverLegalBalls += 1;
    bowler.ballsBowled += 1;
  }

  const ballInOver = isLegal ? ((inn.legalBalls - 1) % bpo) + 1 : (inn.legalBalls % bpo) + 1;

  inn.runs += totalRunsThisBall;
  inn.oversText = formatOvers(inn.legalBalls, bpo);
  inn.extras.total += extrasTotalThisBall;
  inn.extras.wides += wides;
  inn.extras.noballs += noballs;
  inn.extras.byes += byes;
  inn.extras.legbyes += legbyes;
  inn.extras.penalty += penalty;

  batter.runs += ball.batterRuns;
  if (wides === 0) {
    batter.balls += 1;
  }
  if (ball.batterRuns === 4) {
    batter.fours += 1;
    inn.foursCount += 1;
  }
  if (ball.batterRuns === 6) {
    batter.sixes += 1;
    inn.sixesCount += 1;
  }
  if (totalRunsThisBall === 0 && isLegal) {
    inn.dotBalls += 1;
  }
  batter.strikeRate = batter.balls > 0 ? Number(((batter.runs / batter.balls) * 100).toFixed(2)) : 0;

  const bowlerRunsThisBall = ball.batterRuns + wides + noballs;
  bowler.runsConceded += bowlerRunsThisBall;
  if (wides > 0) bowler.wides += 1;
  if (noballs > 0) bowler.noballs += 1;
  bowler.overs = formatOvers(bowler.ballsBowled, bpo);
  const bowlerOversDec = bowler.ballsBowled / bpo;
  bowler.economy =
    bowlerOversDec > 0 ? Number((bowler.runsConceded / bowlerOversDec).toFixed(2)) : 0;

  inn.currentOverRuns += bowlerRunsThisBall;
  inn.currentOverBowlerId = bowler.playerId;

  state.partnership.runs += totalRunsThisBall;
  if (wides === 0) {
    state.partnership.balls += 1;
  }

  let isWicket = false;
  if (ball.wicket) {
    isWicket = true;
    inn.wickets += 1;
    const outBatter = ensureBatter(inn, ball.wicket.playerOutId, ball.wicket.playerOutName);
    outBatter.isOut = true;
    outBatter.dismissalText = ball.wicket.kind;

    if (!NON_BOWLER_WICKETS.has(ball.wicket.kind.toLowerCase())) {
      bowler.wickets += 1;
    }

    inn.fallOfWickets.push({
      wicketNo: inn.wickets,
      teamScore: inn.runs,
      overText: inn.oversText,
      playerOutName: ball.wicket.playerOutName,
      kind: ball.wicket.kind,
    });

    state.partnership = { runs: 0, balls: 0 };
  }

  // Strike rotation on odd runs ran
  const runsRan = ball.batterRuns + byes + legbyes + (wides > 1 ? wides - 1 : 0);
  if (runsRan % 2 === 1) {
    const tmp = state.strikerId;
    state.strikerId = state.nonStrikerId;
    state.nonStrikerId = tmp;
  }

  let overCompleted = false;
  if (isLegal && inn.currentOverLegalBalls === bpo) {
    overCompleted = true;
    if (inn.currentOverRuns === 0) {
      bowler.maidens += 1;
    }
    const oversCompleted = Math.floor(inn.legalBalls / bpo);
    const overWickets = inn.fallOfWickets.filter(
      (w) => w.overText.startsWith(`${oversCompleted - 1}.`) || w.overText === `${oversCompleted}.0`
    ).length;
    const momentumScore = inn.currentOverRuns - 7 - overWickets * 8;
    inn.overSummaries.push({
      over: oversCompleted,
      runs: inn.currentOverRuns,
      wickets: overWickets,
      cumulativeRuns: inn.runs,
      runRate: Number((inn.runs / oversCompleted).toFixed(2)),
      momentumScore,
    });
    inn.currentOverRuns = 0;
    inn.currentOverLegalBalls = 0;

    // End of over strike swap
    const tmp = state.strikerId;
    state.strikerId = state.nonStrikerId;
    state.nonStrikerId = tmp;
  }

  state.sequenceNo += 1;
  const label = isWicket
    ? "W"
    : wides > 0
      ? `${wides > 1 ? wides : ""}Wd`
      : noballs > 0
        ? `${totalRunsThisBall}Nb`
        : String(totalRunsThisBall);

  const commentaryHint = isWicket
    ? `WICKET! ${ball.wicket!.playerOutName} is out (${ball.wicket!.kind}) off ${ball.bowlerName}!`
    : ball.batterRuns === 6
      ? `SIX! ${ball.batterName} launches ${ball.bowlerName} over the ropes!`
      : ball.batterRuns === 4
        ? `FOUR! Crisp boundary by ${ball.batterName} off ${ball.bowlerName}.`
        : wides > 0
          ? `Wide bowled by ${ball.bowlerName}.`
          : `${ball.bowlerName} to ${ball.batterName}, ${totalRunsThisBall} run${totalRunsThisBall === 1 ? "" : "s"}.`;

  const timelineItem: BallTimelineItem = {
    sequenceNo: state.sequenceNo,
    inningsNumber: inn.inningsNumber,
    overNumber: overNumberBefore + 1,
    ballInOver,
    label,
    batterName: ball.batterName,
    bowlerName: ball.bowlerName,
    totalRuns: totalRunsThisBall,
    batterRuns: ball.batterRuns,
    isFour: ball.batterRuns === 4,
    isSix: ball.batterRuns === 6,
    isWicket,
    isExtra: extrasTotalThisBall > 0,
    commentaryHint,
  };

  state.recentBalls = [timelineItem, ...state.recentBalls].slice(0, 36);

  const maxLegalBalls = state.oversLimit * bpo;
  const inningsAllOut = inn.wickets >= 10;
  const inningsOversDone = inn.legalBalls >= maxLegalBalls;
  const targetChased =
    inn.inningsNumber === 2 && state.targetRuns !== null && inn.runs >= state.targetRuns;

  let inningsCompleted = false;
  let matchCompleted = false;

  if (inn.inningsNumber === 1 && (inningsAllOut || inningsOversDone)) {
    inningsCompleted = true;
    state.targetRuns = inn.runs + 1;
    state.status = "INNINGS_BREAK";
    const secondInnings = createInitialInnings(
      2,
      { id: inn.bowlingTeamId, name: inn.bowlingTeamName },
      { id: inn.battingTeamId, name: inn.battingTeamName }
    );
    state.innings = [inn, secondInnings];
    state.currentInningsIndex = 1;
    state.partnership = { runs: 0, balls: 0 };
  } else if (inn.inningsNumber === 2 && (targetChased || inningsAllOut || inningsOversDone)) {
    inningsCompleted = true;
    matchCompleted = true;
    state.status = "COMPLETED";
    const firstInn = state.innings[0];
    if (inn.runs > firstInn.runs) {
      state.winnerTeamId = inn.battingTeamId;
      state.outcomeText = `${inn.battingTeamName} won by ${10 - inn.wickets} wickets`;
    } else if (firstInn.runs > inn.runs) {
      state.winnerTeamId = firstInn.battingTeamId;
      state.outcomeText = `${firstInn.battingTeamName} won by ${firstInn.runs - inn.runs} runs`;
    } else {
      state.outcomeText = "Match tied";
    }
  }

  state.winProbability = calculateWinProbability(state);
  state.updatedAt = new Date().toISOString();

  return { state, timelineItem, overCompleted, inningsCompleted, matchCompleted };
}
