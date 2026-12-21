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
          },
        },
      },
    });

    if (!match) {
      throw new AppError(404, "MATCH_NOT_FOUND", "Match not found");
    }

    res.json({ match });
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
      take: 50,
      include: {
        stats: true,
      },
    });
    res.json({ teams });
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
        take: 25,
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
      take: 30,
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
    res.json({ player });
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

export default router;
