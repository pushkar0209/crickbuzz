import { Router } from "express";
import { z } from "zod";
import { prisma } from "@krikbuzz/db";
import { authenticate, optionalAuth, type AuthenticatedRequest } from "../middleware/auth.js";
import {
  ensureAchievementsSeeded,
  submitPrediction,
} from "../modules/arena/arenaService.js";

const router = Router();

const createPredictionSchema = z.object({
  matchId: z.string().min(1),
  type: z.enum(["MATCH_WINNER", "NEXT_OVER_RUNS", "NEXT_OVER_WICKET"]),
  targetOver: z.number().int().min(0).max(100).default(0),
  predictedValue: z.string().min(1).max(100),
});

router.post("/predictions", authenticate, async (req: AuthenticatedRequest, res, next) => {
  try {
    const input = createPredictionSchema.parse(req.body);
    const prediction = await submitPrediction({
      userId: req.user!.sub,
      ...input,
    });
    res.status(201).json({ prediction });
  } catch (err) {
    next(err);
  }
});

router.get("/predictions/me", authenticate, async (req: AuthenticatedRequest, res, next) => {
  try {
    const [predictions, user] = await Promise.all([
      prisma.prediction.findMany({
        where: { userId: req.user!.sub },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
      prisma.user.findUnique({
        where: { id: req.user!.sub },
        select: {
          fanPoints: true,
          predictionStreak: true,
          bestStreak: true,
          correctPredictions: true,
          totalPredictions: true,
        },
      }),
    ]);

    res.json({ predictions, summary: user });
  } catch (err) {
    next(err);
  }
});

router.get("/leaderboard", async (_req, res, next) => {
  try {
    const leaders = await prisma.user.findMany({
      where: { isActive: true },
      orderBy: [{ fanPoints: "desc" }, { correctPredictions: "desc" }],
      take: 50,
      select: {
        id: true,
        username: true,
        displayName: true,
        fanPoints: true,
        predictionStreak: true,
        bestStreak: true,
        correctPredictions: true,
        totalPredictions: true,
        _count: { select: { achievements: true } },
      },
    });

    res.json({
      leaderboard: leaders.map((u, idx) => ({
        rank: idx + 1,
        ...u,
        accuracyPct:
          u.totalPredictions > 0
            ? Math.round((u.correctPredictions / u.totalPredictions) * 100)
            : 0,
        badgesCount: u._count.achievements,
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.get("/achievements", optionalAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    await ensureAchievementsSeeded();
    const all = await prisma.achievement.findMany({
      orderBy: { pointsBonus: "asc" },
    });

    const unlockedSet = new Set<string>();
    if (req.user) {
      const unlocked = await prisma.userAchievement.findMany({
        where: { userId: req.user.sub },
        select: { achievementId: true },
      });
      for (const u of unlocked) unlockedSet.add(u.achievementId);
    }

    res.json({
      achievements: all.map((a) => ({
        ...a,
        unlocked: unlockedSet.has(a.id),
      })),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
