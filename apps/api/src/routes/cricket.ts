import { Router } from "express";
import { z } from "zod";
import { prisma } from "@krikbuzz/db";
import { CRICSHEET_ATTRIBUTION } from "@krikbuzz/shared";
import { AppError } from "../middleware/errorHandler.js";

const router = Router();

router.get("/competitions", async (_req, res, next) => {
  try {
    const competitions = await prisma.competition.findMany({
      orderBy: { name: "asc" },
      include: {
        _count: {
          select: { matches: true, seasons: true },
        },
      },
    });
    res.json({ competitions });
  } catch (err) {
    next(err);
  }
});

const matchesQuerySchema = z.object({
  format: z.enum(["T20", "ODI", "TEST", "T10", "THE_HUNDRED", "OTHER"]).optional(),
  competition: z.string().optional(),
  team: z.string().optional(),
  status: z.enum(["UPCOMING", "LIVE", "COMPLETED", "ABANDONED", "NO_RESULT"]).optional(),
  q: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

router.get("/matches", async (req, res, next) => {
  try {
    const query = matchesQuerySchema.parse(req.query);
    const skip = (query.page - 1) * query.limit;

    const where: Record<string, unknown> = {};
    if (query.format) where.format = query.format;
    if (query.status) where.status = query.status;
    if (query.competition) {
      where.competition = { key: query.competition };
    }
    if (query.team) {
      where.OR = [
        { teamA: { slug: query.team } },
        { teamB: { slug: query.team } },
        { teamA: { id: query.team } },
        { teamB: { id: query.team } },
        { teamA: { name: { contains: query.team, mode: "insensitive" } } },
        { teamB: { name: { contains: query.team, mode: "insensitive" } } },
      ];
    }
    if (query.q) {
      where.OR = [
        { teamA: { name: { contains: query.q, mode: "insensitive" } } },
        { teamB: { name: { contains: query.q, mode: "insensitive" } } },
        { competition: { name: { contains: query.q, mode: "insensitive" } } },
        { venue: { name: { contains: query.q, mode: "insensitive" } } },
        { venue: { city: { contains: query.q, mode: "insensitive" } } },
      ];
    }

    const [matches, total] = await Promise.all([
      prisma.match.findMany({
        where,
        orderBy: { startDate: "desc" },
        skip,
        take: query.limit,
        include: {
          competition: { select: { id: true, key: true, name: true, shortName: true } },
          venue: { select: { id: true, name: true, city: true } },
          teamA: { select: { id: true, name: true, shortName: true, slug: true } },
          teamB: { select: { id: true, name: true, shortName: true, slug: true } },
          winnerTeam: { select: { id: true, name: true, shortName: true } },
          innings: {
            orderBy: { inningsNumber: "asc" },
            select: {
              id: true,
              inningsNumber: true,
              battingTeamId: true,
              totalRuns: true,
              totalWickets: true,
              totalOvers: true,
            },
          },
        },
      }),
      prisma.match.count({ where }),
    ]);

    res.json({
      matches,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get("/matches/:id", async (req, res, next) => {
  try {
    const match = await prisma.match.findUnique({
      where: { id: req.params.id },
      include: {
        competition: true,
        season: true,
        venue: true,
        teamA: true,
        teamB: true,
        winnerTeam: true,
        tossWinner: true,
        provenance: true,
        innings: {
          orderBy: { inningsNumber: "asc" },
          include: {
            battingTeam: { select: { id: true, name: true, shortName: true } },
            battingCards: {
              orderBy: { battingOrder: "asc" },
              include: { player: { select: { id: true, name: true, slug: true } } },
            },
            bowlingCards: {
              orderBy: { bowlingOrder: "asc" },
              include: { player: { select: { id: true, name: true, slug: true } } },
            },
            wickets: {
              orderBy: { wicketNo: "asc" },
              include: { playerOut: { select: { id: true, name: true } } },
            },
            deliveries: {
              orderBy: { sequenceNo: "asc" },
              select: {
                overNumber: true,
                totalRuns: true,
                isWicket: true,
                isFour: true,
                isSix: true,
              },
            },
          },
        },
      },
    });

    if (!match) {
      throw new AppError(404, "MATCH_NOT_FOUND", "Match not found");
    }

    const enrichedInnings = match.innings.map(({ deliveries, ...inn }) => {
      const overMap = new Map<
        number,
        { over: number; runs: number; wickets: number; fours: number; sixes: number; cumulativeRuns: number }
      >();
      let runningTotal = 0;
      for (const d of deliveries) {
        runningTotal += d.totalRuns;
        let entry = overMap.get(d.overNumber);
        if (!entry) {
          entry = {
            over: d.overNumber + 1,
            runs: 0,
            wickets: 0,
            fours: 0,
            sixes: 0,
            cumulativeRuns: runningTotal,
          };
          overMap.set(d.overNumber, entry);
        }
        entry.runs += d.totalRuns;
        if (d.isWicket) entry.wickets += 1;
        if (d.isFour) entry.fours += 1;
        if (d.isSix) entry.sixes += 1;
        entry.cumulativeRuns = runningTotal;
      }

      return {
        ...inn,
        overSummaries: Array.from(overMap.values()),
      };
    });

    res.json({ match: { ...match, innings: enrichedInnings } });
  } catch (err) {
    next(err);
  }
});

router.get("/teams", async (req, res, next) => {
  try {
    const q = typeof req.query.q === "string" ? req.query.q.trim() : undefined;
    const teams = await prisma.team.findMany({
      where: q ? { name: { contains: q, mode: "insensitive" } } : undefined,
      orderBy: { name: "asc" },
      take: 100,
      include: {
        stats: true,
      },
    });
    res.json({ teams });
  } catch (err) {
    next(err);
  }
});

router.get("/teams/:id", async (req, res, next) => {
  try {
    const team = await prisma.team.findUnique({
      where: { id: req.params.id },
      include: { stats: true },
    });
    if (!team) {
      throw new AppError(404, "TEAM_NOT_FOUND", "Team not found");
    }

    const recentMatches = await prisma.match.findMany({
      where: { OR: [{ teamAId: team.id }, { teamBId: team.id }] },
      orderBy: { startDate: "desc" },
      take: 12,
      include: {
        competition: { select: { id: true, key: true, name: true, shortName: true } },
        teamA: { select: { id: true, name: true, shortName: true } },
        teamB: { select: { id: true, name: true, shortName: true } },
        winnerTeam: { select: { id: true, name: true } },
        innings: {
          orderBy: { inningsNumber: "asc" },
          select: { battingTeamId: true, totalRuns: true, totalWickets: true, totalOvers: true },
        },
      },
    });

    res.json({ team, recentMatches });
  } catch (err) {
    next(err);
  }
});

router.get("/players", async (req, res, next) => {
  try {
    const q = typeof req.query.q === "string" ? req.query.q.trim() : undefined;
    const format = typeof req.query.format === "string" ? req.query.format : undefined;
    const sortBy = req.query.sortBy === "wickets" ? "wickets" : "runs";

    if (!q && format) {
      const stats = await prisma.playerStat.findMany({
        where: { format: format as "T20" | "ODI" | "TEST" },
        orderBy: sortBy === "wickets" ? { wickets: "desc" } : { runs: "desc" },
        take: 30,
        include: {
          player: { select: { id: true, name: true, slug: true, cricsheetId: true } },
        },
      });
      res.json({ players: stats.map((s) => ({ ...s.player, stat: s })) });
      return;
    }

    const players = await prisma.player.findMany({
      where: q ? { name: { contains: q, mode: "insensitive" } } : undefined,
      orderBy: { name: "asc" },
      take: 50,
      include: {
        stats: true,
      },
    });
    res.json({ players });
  } catch (err) {
    next(err);
  }
});

router.get("/players/:id", async (req, res, next) => {
  try {
    const player = await prisma.player.findUnique({
      where: { id: req.params.id },
      include: { stats: true },
    });
    if (!player) {
      throw new AppError(404, "PLAYER_NOT_FOUND", "Player not found");
    }

    const [recentBatting, recentBowling] = await Promise.all([
      prisma.battingScorecard.findMany({
        where: { playerId: player.id },
        orderBy: { match: { startDate: "desc" } },
        take: 10,
        include: {
          match: {
            select: {
              id: true,
              format: true,
              startDate: true,
              teamA: { select: { shortName: true } },
              teamB: { select: { shortName: true } },
              competition: { select: { shortName: true } },
            },
          },
        },
      }),
      prisma.bowlingScorecard.findMany({
        where: { playerId: player.id },
        orderBy: { match: { startDate: "desc" } },
        take: 10,
        include: {
          match: {
            select: {
              id: true,
              format: true,
              startDate: true,
              teamA: { select: { shortName: true } },
              teamB: { select: { shortName: true } },
              competition: { select: { shortName: true } },
            },
          },
        },
      }),
    ]);

    res.json({ player, recentBatting, recentBowling });
  } catch (err) {
    next(err);
  }
});

router.get("/search", async (req, res, next) => {
  try {
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    if (q.length < 2) {
      res.json({ teams: [], players: [], competitions: [], matches: [] });
      return;
    }

    const [teams, players, competitions, matches] = await Promise.all([
      prisma.team.findMany({
        where: { name: { contains: q, mode: "insensitive" } },
        take: 6,
        select: { id: true, name: true, shortName: true, slug: true },
      }),
      prisma.player.findMany({
        where: { name: { contains: q, mode: "insensitive" } },
        take: 8,
        select: { id: true, name: true, slug: true },
      }),
      prisma.competition.findMany({
        where: {
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { shortName: { contains: q, mode: "insensitive" } },
          ],
        },
        take: 6,
        select: { id: true, key: true, name: true, shortName: true, format: true },
      }),
      prisma.match.findMany({
        where: {
          OR: [
            { teamA: { name: { contains: q, mode: "insensitive" } } },
            { teamB: { name: { contains: q, mode: "insensitive" } } },
            { venue: { name: { contains: q, mode: "insensitive" } } },
          ],
        },
        orderBy: { startDate: "desc" },
        take: 6,
        include: {
          teamA: { select: { shortName: true, name: true } },
          teamB: { select: { shortName: true, name: true } },
          competition: { select: { shortName: true } },
        },
      }),
    ]);

    res.json({ teams, players, competitions, matches });
  } catch (err) {
    next(err);
  }
});

router.get("/dataset/status", async (_req, res, next) => {
  try {
    const [
      competitionsCount,
      matchesCount,
      teamsCount,
      playersCount,
      deliveriesCount,
      latestImports,
    ] = await Promise.all([
      prisma.competition.count(),
      prisma.match.count(),
      prisma.team.count(),
      prisma.player.count(),
      prisma.delivery.count(),
      prisma.datasetImport.findMany({
        orderBy: { startedAt: "desc" },
        take: 15,
      }),
    ]);

    res.json({
      totals: {
        competitions: competitionsCount,
        matches: matchesCount,
        teams: teamsCount,
        players: playersCount,
        deliveries: deliveriesCount,
      },
      latestImports,
      attribution: CRICSHEET_ATTRIBUTION,
    });
  } catch (err) {
    next(err);
  }
});

router.get("/dataset/quality", async (_req, res, next) => {
  try {
    const [
      competitions,
      totalMatches,
      missingVenues,
      incompleteInnings,
      totalPlayers,
      totalTeams,
      totalDeliveries,
      imports,
    ] = await Promise.all([
      prisma.competition.findMany({
        include: { _count: { select: { matches: true } } },
        orderBy: { name: "asc" },
      }),
      prisma.match.count(),
      prisma.match.count({ where: { venueId: null } }),
      prisma.match.count({ where: { isComplete: false } }),
      prisma.player.count(),
      prisma.team.count(),
      prisma.delivery.count(),
      prisma.datasetImport.findMany({
        orderBy: { startedAt: "desc" },
        take: 25,
      }),
    ]);

    res.json({
      totals: {
        competitions: competitions.length,
        matches: totalMatches,
        teams: totalTeams,
        players: totalPlayers,
        deliveries: totalDeliveries,
      },
      dataQuality: {
        validMatches: totalMatches,
        missingVenues,
        incompleteInnings,
        duplicateRecordsSkipped: imports.reduce((acc, i) => acc + i.duplicateMatches, 0),
        invalidRecordsSkipped: imports.reduce((acc, i) => acc + i.invalidMatches, 0),
      },
      competitions: competitions.map((c) => ({
        id: c.id,
        key: c.key,
        name: c.name,
        shortName: c.shortName,
        format: c.format,
        gender: c.gender,
        matches: c._count.matches,
      })),
      imports,
      attribution: CRICSHEET_ATTRIBUTION,
    });
  } catch (err) {
    next(err);
  }
});

router.get("/stats/historical", async (req, res, next) => {
  try {
    const format = (typeof req.query.format === "string" ? req.query.format.toUpperCase() : "T20") as
      | "T20"
      | "ODI"
      | "TEST";

    const [topRunScorers, topWicketTakers, bestStrikeRates, bestEconomies, teamRankings] =
      await Promise.all([
        prisma.playerStat.findMany({
          where: { format, runs: { gt: 0 } },
          orderBy: { runs: "desc" },
          take: 15,
          include: { player: { select: { id: true, name: true } } },
        }),
        prisma.playerStat.findMany({
          where: { format, wickets: { gt: 0 } },
          orderBy: { wickets: "desc" },
          take: 15,
          include: { player: { select: { id: true, name: true } } },
        }),
        prisma.playerStat.findMany({
          where: { format, ballsFaced: { gte: 50 }, strikeRate: { not: null } },
          orderBy: { strikeRate: "desc" },
          take: 15,
          include: { player: { select: { id: true, name: true } } },
        }),
        prisma.playerStat.findMany({
          where: { format, ballsBowled: { gte: 60 }, economyRate: { not: null } },
          orderBy: { economyRate: "asc" },
          take: 15,
          include: { player: { select: { id: true, name: true } } },
        }),
        prisma.teamStat.findMany({
          where: { format, matches: { gt: 0 } },
          orderBy: [{ winPct: "desc" }, { wins: "desc" }],
          take: 20,
          include: { team: { select: { id: true, name: true, shortName: true } } },
        }),
      ]);

    res.json({
      format,
      topRunScorers,
      topWicketTakers,
      bestStrikeRates,
      bestEconomies,
      teamRankings,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
