import { Router } from "express";
import { prisma } from "@krikbuzz/db";
import { optionalAuth, type AuthenticatedRequest } from "../middleware/auth.js";

const router = Router();

router.get("/feed", optionalAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    let favoriteTeamIds: string[] = [];
    let favoriteCompetitionIds: string[] = [];
    let favoritePlayerIds: string[] = [];
    let onboardingCompleted = false;

    if (req.user) {
      const pref = await prisma.userPreference.findUnique({
        where: { userId: req.user.sub },
      });
      if (pref) {
        favoriteTeamIds = pref.favoriteTeamIds;
        favoriteCompetitionIds = pref.favoriteCompetitionIds;
        favoritePlayerIds = pref.favoritePlayerIds;
        onboardingCompleted = pref.onboardingCompleted;
      }
    }

    const hasFavorites =
      favoriteTeamIds.length > 0 || favoriteCompetitionIds.length > 0;

    const recommendedMatches = await prisma.match.findMany({
      where: hasFavorites
        ? {
            OR: [
              ...(favoriteTeamIds.length > 0
                ? [
                    { teamAId: { in: favoriteTeamIds } },
                    { teamBId: { in: favoriteTeamIds } },
                  ]
                : []),
              ...(favoriteCompetitionIds.length > 0
                ? [{ competitionId: { in: favoriteCompetitionIds } }]
                : []),
            ],
          }
        : undefined,
      orderBy: { startDate: "desc" },
      take: 6,
      include: {
        competition: { select: { id: true, key: true, name: true, shortName: true } },
        teamA: { select: { id: true, name: true, shortName: true } },
        teamB: { select: { id: true, name: true, shortName: true } },
        innings: {
          orderBy: { inningsNumber: "asc" },
          select: { battingTeamId: true, totalRuns: true, totalWickets: true, totalOvers: true },
        },
      },
    });

    const favoritePlayers =
      favoritePlayerIds.length > 0
        ? await prisma.player.findMany({
            where: { id: { in: favoritePlayerIds } },
            include: { stats: true },
          })
        : [];

    res.json({
      personalized: hasFavorites,
      onboardingCompleted,
      recommendedMatches,
      favoritePlayers,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
