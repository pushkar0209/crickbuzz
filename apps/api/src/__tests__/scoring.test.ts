import { describe, it, expect } from "vitest";
import { applyBallEvent, createInitialInnings } from "../modules/scoring/engine.js";
import type { ScoringMatchState } from "../modules/scoring/types.js";

function createTestMatch(): ScoringMatchState {
  const inn1 = createInitialInnings(
    1,
    { id: "tA", name: "Mumbai Indians" },
    { id: "tB", name: "Chennai Super Kings" }
  );
  return {
    matchId: "m1",
    format: "T20",
    oversLimit: 2,
    ballsPerOver: 6,
    status: "LIVE",
    teamA: { id: "tA", name: "Mumbai Indians", shortName: "MI" },
    teamB: { id: "tB", name: "Chennai Super Kings", shortName: "CSK" },
    currentInningsIndex: 0,
    innings: [inn1],
    strikerId: "p1",
    nonStrikerId: "p2",
    currentBowlerId: "b1",
    partnership: { runs: 0, balls: 0 },
    targetRuns: null,
    sequenceNo: 0,
    recentBalls: [],
    outcomeText: null,
    winnerTeamId: null,
    winProbability: null,
    updatedAt: new Date().toISOString(),
  };
}

describe("Cricket Scoring Engine", () => {
  it("handles wides, strike rotation, maiden overs, and wickets accurately", () => {
    let state = createTestMatch();

    // Ball 1: Wide (no legal ball, no ball faced by batter, 1 run to team & bowler)
    let res = applyBallEvent(state, {
      batterId: "p1",
      batterName: "Rohit",
      nonStrikerId: "p2",
      nonStrikerName: "Ishan",
      bowlerId: "b1",
      bowlerName: "Chahar",
      batterRuns: 0,
      wides: 1,
    });
    state = res.state;
    expect(state.innings[0].runs).toBe(1);
    expect(state.innings[0].legalBalls).toBe(0);
    expect(state.innings[0].batters["p1"].balls).toBe(0);
    expect(state.strikerId).toBe("p1");

    // Ball 2: 1 run -> odd run swaps strike to p2
    res = applyBallEvent(state, {
      batterId: "p1",
      batterName: "Rohit",
      nonStrikerId: "p2",
      nonStrikerName: "Ishan",
      bowlerId: "b1",
      bowlerName: "Chahar",
      batterRuns: 1,
    });
    state = res.state;
    expect(state.innings[0].runs).toBe(2);
    expect(state.innings[0].legalBalls).toBe(1);
    expect(state.strikerId).toBe("p2");

    // Complete remaining 5 balls of over 1 with dots + 1 wicket (run out should not credit bowler)
    for (let i = 0; i < 4; i++) {
      state = applyBallEvent(state, {
        batterId: state.strikerId,
        batterName: "Ishan",
        nonStrikerId: state.nonStrikerId,
        nonStrikerName: "Rohit",
        bowlerId: "b1",
        bowlerName: "Chahar",
        batterRuns: 0,
      }).state;
    }

    res = applyBallEvent(state, {
      batterId: state.strikerId,
      batterName: "Ishan",
      nonStrikerId: state.nonStrikerId,
      nonStrikerName: "Rohit",
      bowlerId: "b1",
      bowlerName: "Chahar",
      batterRuns: 0,
      wicket: {
        playerOutId: "p2",
        playerOutName: "Ishan",
        kind: "run out",
      },
    });
    state = res.state;
    expect(res.overCompleted).toBe(true);
    expect(state.innings[0].oversText).toBe("1.0");
    expect(state.innings[0].wickets).toBe(1);
    expect(state.innings[0].dotBalls).toBe(5);
    expect(state.innings[0].overSummaries[0].momentumScore).toBeLessThan(0);
    expect(state.innings[0].bowlers["b1"].wickets).toBe(0);
    expect(state.partnership.runs).toBe(0);
  });

  it("transitions to 2nd innings and completes match when target is chased", () => {
    let state = createTestMatch();
    state.oversLimit = 1;

    // Over 1: 6 legal balls, 10 runs total
    for (let i = 0; i < 5; i++) {
      state = applyBallEvent(state, {
        batterId: "p1",
        batterName: "Rohit",
        nonStrikerId: "p2",
        nonStrikerName: "Ishan",
        bowlerId: "b1",
        bowlerName: "Chahar",
        batterRuns: 2,
      }).state;
    }
    const endInn1 = applyBallEvent(state, {
      batterId: "p1",
      batterName: "Rohit",
      nonStrikerId: "p2",
      nonStrikerName: "Ishan",
      bowlerId: "b1",
      bowlerName: "Chahar",
      batterRuns: 0,
    });
    state = endInn1.state;

    expect(endInn1.inningsCompleted).toBe(true);
    expect(state.status).toBe("INNINGS_BREAK");
    expect(state.targetRuns).toBe(11);
    expect(state.currentInningsIndex).toBe(1);

    // Innings 2: two sixes chase 11
    state = applyBallEvent(state, {
      batterId: "c1",
      batterName: "Ruturaj",
      nonStrikerId: "c2",
      nonStrikerName: "Conway",
      bowlerId: "m1",
      bowlerName: "Bumrah",
      batterRuns: 6,
    }).state;

    const chase = applyBallEvent(state, {
      batterId: "c1",
      batterName: "Ruturaj",
      nonStrikerId: "c2",
      nonStrikerName: "Conway",
      bowlerId: "m1",
      bowlerName: "Bumrah",
      batterRuns: 6,
    });

    expect(chase.matchCompleted).toBe(true);
    expect(chase.state.status).toBe("COMPLETED");
    expect(chase.state.outcomeText).toBe("Chennai Super Kings won by 10 wickets");
  });
});
