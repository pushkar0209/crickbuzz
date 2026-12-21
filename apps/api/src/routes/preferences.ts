import { Router } from "express";
import { z } from "zod";
import { prisma } from "@krikbuzz/db";
import { authenticate, type AuthenticatedRequest } from "../middleware/auth.js";

const router = Router();

const updatePreferencesSchema = z.object({
  favoriteTeamIds: z.array(z.string()).optional(),
  favoritePlayerIds: z.array(z.string()).optional(),
  favoriteCompetitionIds: z.array(z.string()).optional(),
  notifyLiveScores: z.boolean().optional(),
  notifyWickets: z.boolean().optional(),
  notifyPredictions: z.boolean().optional(),
  theme: z.enum(["dark", "light"]).optional(),
  onboardingCompleted: z.boolean().optional(),
});

router.get("/", authenticate, async (req: AuthenticatedRequest, res, next) => {
  try {
    const preferences = await prisma.userPreference.upsert({
      where: { userId: req.user!.sub },
      update: {},
      create: { userId: req.user!.sub },
    });
    res.json({ preferences });
  } catch (err) {
    next(err);
  }
});

router.put("/", authenticate, async (req: AuthenticatedRequest, res, next) => {
  try {
    const input = updatePreferencesSchema.parse(req.body);
    const preferences = await prisma.userPreference.upsert({
      where: { userId: req.user!.sub },
      update: input,
      create: { userId: req.user!.sub, ...input },
    });
    res.json({ preferences });
  } catch (err) {
    next(err);
  }
});

export default router;
