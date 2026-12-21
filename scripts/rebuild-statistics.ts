import { prisma, type MatchFormat } from "@krikbuzz/db";
import "./lib/cricsheet-utils.js";

async function rebuildPlayerStats() {
  const players = await prisma.player.findMany({ select: { id: true } });
  console.log(`Rebuilding statistics for ${players.length} players...`);

  const battingCards = await prisma.battingScorecard.findMany({
    include: { match: { select: { format: true } } },
  });
  const bowlingCards = await prisma.bowlingScorecard.findMany({
    include: { match: { select: { format: true } } },
  });
  const matchPlayers = await prisma.matchPlayer.findMany({
    include: { match: { select: { format: true } } },
  });

  type Agg = {
    matches: Set<string>;
    inningsBatted: number;
    runs: number;
    ballsFaced: number;
    notOuts: number;
    highestScore: number;
    fours: number;
    sixes: number;
    hundreds: number;
    fifties: number;
    inningsBowled: number;
    ballsBowled: number;
    maidens: number;
    runsConceded: number;
    wickets: number;
    bestWickets: number;
    bestRuns: number;
    fiveWickets: number;
  };

  const map = new Map<string, Agg>();
  const getKey = (playerId: string, format: MatchFormat) => `${playerId}::${format}`;
  const ensure = (key: string): Agg => {
    let a = map.get(key);
    if (!a) {
      a = {
        matches: new Set(),
        inningsBatted: 0,
        runs: 0,
        ballsFaced: 0,
        notOuts: 0,
        highestScore: 0,
        fours: 0,
        sixes: 0,
        hundreds: 0,
        fifties: 0,
        inningsBowled: 0,
        ballsBowled: 0,
        maidens: 0,
        runsConceded: 0,
        wickets: 0,
        bestWickets: 0,
        bestRuns: 0,
        fiveWickets: 0,
      };
      map.set(key, a);
    }
    return a;
  };

  for (const mp of matchPlayers) {
    ensure(getKey(mp.playerId, mp.match.format)).matches.add(mp.matchId);
  }

  for (const bc of battingCards) {
    const a = ensure(getKey(bc.playerId, bc.match.format));
    a.matches.add(bc.matchId);
    a.inningsBatted++;
    a.runs += bc.runs;
    a.ballsFaced += bc.balls;
    if (bc.isNotOut) a.notOuts++;
    if (bc.runs > a.highestScore) a.highestScore = bc.runs;
    a.fours += bc.fours;
    a.sixes += bc.sixes;
    if (bc.runs >= 100) a.hundreds++;
    else if (bc.runs >= 50) a.fifties++;
  }

  for (const bw of bowlingCards) {
    const a = ensure(getKey(bw.playerId, bw.match.format));
    a.matches.add(bw.matchId);
    a.inningsBowled++;
    a.ballsBowled += bw.ballsBowled;
    a.maidens += bw.maidens;
    a.runsConceded += bw.runsConceded;
    a.wickets += bw.wickets;
    if (bw.wickets >= 5) a.fiveWickets++;
    if (
      bw.wickets > a.bestWickets ||
      (bw.wickets === a.bestWickets && (a.bestWickets === 0 || bw.runsConceded < a.bestRuns))
    ) {
      a.bestWickets = bw.wickets;
      a.bestRuns = bw.runsConceded;
    }
  }

  let upserted = 0;
  for (const [key, a] of map.entries()) {
    const [playerId, format] = key.split("::") as [string, MatchFormat];
    const dismissals = a.inningsBatted - a.notOuts;
    const battingAverage = dismissals > 0 ? Number((a.runs / dismissals).toFixed(2)) : null;
    const strikeRate = a.ballsFaced > 0 ? Number(((a.runs / a.ballsFaced) * 100).toFixed(2)) : null;

    const oversDecimal = a.ballsBowled / 6;
    const oversBowled = Number(`${Math.floor(a.ballsBowled / 6)}.${a.ballsBowled % 6}`);
    const bowlingAverage = a.wickets > 0 ? Number((a.runsConceded / a.wickets).toFixed(2)) : null;
    const economyRate = oversDecimal > 0 ? Number((a.runsConceded / oversDecimal).toFixed(2)) : null;
    const bowlingStrikeRate = a.wickets > 0 ? Number((a.ballsBowled / a.wickets).toFixed(2)) : null;

    await prisma.playerStat.upsert({
      where: { playerId_format: { playerId, format } },
      update: {
        matches: a.matches.size,
        inningsBatted: a.inningsBatted,
        runs: a.runs,
        ballsFaced: a.ballsFaced,
        notOuts: a.notOuts,
        highestScore: a.highestScore,
        battingAverage,
        strikeRate,
        fours: a.fours,
        sixes: a.sixes,
        hundreds: a.hundreds,
        fifties: a.fifties,
        inningsBowled: a.inningsBowled,
        ballsBowled: a.ballsBowled,
        oversBowled,
        maidens: a.maidens,
        runsConceded: a.runsConceded,
        wickets: a.wickets,
        bowlingAverage,
        economyRate,
        bowlingStrikeRate,
        bestBowlingWickets: a.bestWickets,
        bestBowlingRuns: a.bestRuns,
        fiveWicketHauls: a.fiveWickets,
      },
      create: {
        playerId,
        format,
        matches: a.matches.size,
        inningsBatted: a.inningsBatted,
        runs: a.runs,
        ballsFaced: a.ballsFaced,
        notOuts: a.notOuts,
        highestScore: a.highestScore,
        battingAverage,
        strikeRate,
        fours: a.fours,
        sixes: a.sixes,
        hundreds: a.hundreds,
        fifties: a.fifties,
        inningsBowled: a.inningsBowled,
        ballsBowled: a.ballsBowled,
        oversBowled,
        maidens: a.maidens,
        runsConceded: a.runsConceded,
        wickets: a.wickets,
        bowlingAverage,
        economyRate,
        bowlingStrikeRate,
        bestBowlingWickets: a.bestWickets,
        bestBowlingRuns: a.bestRuns,
        fiveWicketHauls: a.fiveWickets,
      },
    });
    upserted++;
  }

  console.log(`Upserted ${upserted} PlayerStat records.`);
}

async function rebuildTeamStats() {
  const matches = await prisma.match.findMany({
    include: { innings: true },
  });

  type TeamAgg = {
    matches: number;
    wins: number;
    losses: number;
    ties: number;
    noResults: number;
    totalRuns: number;
    inningsCount: number;
    highestTotal: number;
    lowestTotal: number | null;
  };

  const map = new Map<string, TeamAgg>();
  const ensure = (teamId: string, format: MatchFormat): TeamAgg => {
    const key = `${teamId}::${format}`;
    let a = map.get(key);
    if (!a) {
      a = {
        matches: 0,
        wins: 0,
        losses: 0,
        ties: 0,
        noResults: 0,
        totalRuns: 0,
        inningsCount: 0,
        highestTotal: 0,
        lowestTotal: null,
      };
      map.set(key, a);
    }
    return a;
  };

  for (const m of matches) {
    const aA = ensure(m.teamAId, m.format);
    const aB = ensure(m.teamBId, m.format);
    aA.matches++;
    aB.matches++;

    if (m.status === "NO_RESULT" || m.status === "ABANDONED") {
      aA.noResults++;
      aB.noResults++;
    } else if (m.outcomeResult === "tie") {
      aA.ties++;
      aB.ties++;
    } else if (m.winnerTeamId === m.teamAId) {
      aA.wins++;
      aB.losses++;
    } else if (m.winnerTeamId === m.teamBId) {
      aB.wins++;
      aA.losses++;
    }

    for (const inn of m.innings) {
      const tAgg = ensure(inn.battingTeamId, m.format);
      tAgg.totalRuns += inn.totalRuns;
      tAgg.inningsCount++;
      if (inn.totalRuns > tAgg.highestTotal) tAgg.highestTotal = inn.totalRuns;
      if (tAgg.lowestTotal === null || inn.totalRuns < tAgg.lowestTotal) {
        tAgg.lowestTotal = inn.totalRuns;
      }
    }
  }

  let upserted = 0;
  for (const [key, a] of map.entries()) {
    const [teamId, format] = key.split("::") as [string, MatchFormat];
    const decided = a.wins + a.losses + a.ties;
    const winPct = decided > 0 ? Number(((a.wins / decided) * 100).toFixed(2)) : 0;
    const averageScore = a.inningsCount > 0 ? Number((a.totalRuns / a.inningsCount).toFixed(2)) : null;

    await prisma.teamStat.upsert({
      where: { teamId_format: { teamId, format } },
      update: {
        matches: a.matches,
        wins: a.wins,
        losses: a.losses,
        ties: a.ties,
        noResults: a.noResults,
        winPct,
        totalRuns: a.totalRuns,
        averageScore,
        highestTotal: a.highestTotal,
        lowestTotal: a.lowestTotal,
      },
      create: {
        teamId,
        format,
        matches: a.matches,
        wins: a.wins,
        losses: a.losses,
        ties: a.ties,
        noResults: a.noResults,
        winPct,
        totalRuns: a.totalRuns,
        averageScore,
        highestTotal: a.highestTotal,
        lowestTotal: a.lowestTotal,
      },
    });
    upserted++;
  }

  console.log(`Upserted ${upserted} TeamStat records.`);
}

async function main() {
  await rebuildPlayerStats();
  await rebuildTeamStats();
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
