import { prisma, type PredictionType } from "@krikbuzz/db";
import { AppError } from "../../middleware/errorHandler.js";

const DEFAULT_ACHIEVEMENTS = [
  {
    key: "boundary_hunter",
    name: "Boundary Hunter",
    description: "Predict 3+ high-scoring overs (12+ runs) or submit 5 over predictions.",
    icon: "zap",
    pointsBonus: 30,
  },
  {
    key: "wicket_wizard",
    name: "Wicket Wizard",
    description: "Correctly predict a wicket in an over.",
    icon: "target",
    pointsBonus: 35,
  },
  {
    key: "prediction_pro",
    name: "Prediction Pro",
    description: "Win your first 3 predictions in Krikbuzz Arena.",
    icon: "trophy",
    pointsBonus: 50,
  },
  {
    key: "sixer_specialist",
    name: "Sixer Specialist",
    description: "Reach 100+ Fan Points in Krikbuzz Arena.",
    icon: "flame",
    pointsBonus: 40,
  },
  {
    key: "match_master",
    name: "Match Master",
    description: "Correctly predict a Match Winner.",
    icon: "award",
    pointsBonus: 50,
  },
  {
    key: "consistent_fan",
    name: "Consistent Fan",
    description: "Build a 3-prediction winning streak.",
    icon: "star",
    pointsBonus: 45,
  },
];

let seeded = false;

export async function ensureAchievementsSeeded(): Promise<void> {
  if (seeded) return;
  for (const ach of DEFAULT_ACHIEVEMENTS) {
    await prisma.achievement.upsert({
      where: { key: ach.key },
      update: {},
      create: ach,
    });
  }
  seeded = true;
}

async function unlockAchievement(userId: string, key: string): Promise<void> {
  await ensureAchievementsSeeded();
  const ach = await prisma.achievement.findUnique({ where: { key } });
  if (!ach) return;

  const existing = await prisma.userAchievement.findUnique({
    where: { userId_achievementId: { userId, achievementId: ach.id } },
  });
  if (existing) return;

  await prisma.$transaction([
    prisma.userAchievement.create({
      data: { userId, achievementId: ach.id },
    }),
    prisma.user.update({
      where: { id: userId },
      data: { fanPoints: { increment: ach.pointsBonus } },
    }),
  ]);
}

export async function submitPrediction(input: {
  userId: string;
  matchId: string;
  type: PredictionType;
  targetOver: number;
  predictedValue: string;
}) {
  const existing = await prisma.prediction.findUnique({
    where: {
      userId_matchId_type_targetOver: {
        userId: input.userId,
        matchId: input.matchId,
        type: input.type,
        targetOver: input.targetOver,
      },
    },
  });

  if (existing) {
    throw new AppError(
      409,
      "DUPLICATE_PREDICTION",
      "You have already submitted this prediction for this match/over"
    );
  }

  const [prediction] = await prisma.$transaction([
    prisma.prediction.create({
      data: {
        userId: input.userId,
        matchId: input.matchId,
        type: input.type,
        targetOver: input.targetOver,
        predictedValue: input.predictedValue,
      },
    }),
    prisma.user.update({
      where: { id: input.userId },
      data: { totalPredictions: { increment: 1 } },
    }),
    prisma.analyticsEvent.create({
      data: {
        userId: input.userId,
        eventName: "prediction_submitted",
        entityId: input.matchId,
        metadata: { type: input.type, targetOver: input.targetOver },
      },
    }),
  ]);

  return prediction;
}

function getRunsBucket(runs: number): string {
  if (runs <= 6) return "0-6";
  if (runs <= 11) return "7-11";
  return "12+";
}

export async function settleOverPredictions(
  matchId: string,
  overNumber: number,
  overRuns: number,
  overWickets: number
): Promise<void> {
  const pending = await prisma.prediction.findMany({
    where: {
      matchId,
      status: "PENDING",
      targetOver: overNumber,
      type: { in: ["NEXT_OVER_RUNS", "NEXT_OVER_WICKET"] },
    },
  });

  if (pending.length === 0) return;

  const actualBucket = getRunsBucket(overRuns);
  const actualWicket = overWickets > 0 ? "YES" : "NO";

  for (const pred of pending) {
    const won =
      pred.type === "NEXT_OVER_RUNS"
        ? pred.predictedValue === actualBucket
        : pred.predictedValue.toUpperCase() === actualWicket;

    const points = won ? (pred.type === "NEXT_OVER_WICKET" ? 25 : 20) : 0;

    await prisma.prediction.update({
      where: { id: pred.id },
      data: {
        status: won ? "WON" : "LOST",
        pointsAwarded: points,
        settledAt: new Date(),
      },
    });

    const user = await prisma.user.findUnique({ where: { id: pred.userId } });
    if (!user) continue;

    const nextStreak = won ? user.predictionStreak + 1 : 0;
    const nextBest = Math.max(user.bestStreak, nextStreak);
    const updatedUser = await prisma.user.update({
      where: { id: user.id },
      data: {
        fanPoints: { increment: points },
        predictionStreak: nextStreak,
        bestStreak: nextBest,
        correctPredictions: won ? { increment: 1 } : undefined,
      },
    });

    if (won && pred.type === "NEXT_OVER_WICKET" && actualWicket === "YES") {
      await unlockAchievement(user.id, "wicket_wizard");
    }
    if (won && pred.type === "NEXT_OVER_RUNS" && actualBucket === "12+") {
      await unlockAchievement(user.id, "boundary_hunter");
    }
    if (updatedUser.correctPredictions >= 3) {
      await unlockAchievement(user.id, "prediction_pro");
    }
    if (updatedUser.predictionStreak >= 3) {
      await unlockAchievement(user.id, "consistent_fan");
    }
    if (updatedUser.fanPoints >= 100) {
      await unlockAchievement(user.id, "sixer_specialist");
    }
  }
}

export async function settleMatchWinnerPredictions(
  matchId: string,
  winnerTeamId: string | null
): Promise<void> {
  const pending = await prisma.prediction.findMany({
    where: {
      matchId,
      status: "PENDING",
      type: "MATCH_WINNER",
    },
  });

  if (pending.length === 0) return;

  for (const pred of pending) {
    if (!winnerTeamId) {
      await prisma.prediction.update({
        where: { id: pred.id },
        data: { status: "VOID", settledAt: new Date() },
      });
      continue;
    }

    const won = pred.predictedValue === winnerTeamId;
    const points = won ? 50 : 0;

    await prisma.prediction.update({
      where: { id: pred.id },
      data: {
        status: won ? "WON" : "LOST",
        pointsAwarded: points,
        settledAt: new Date(),
      },
    });

    const user = await prisma.user.findUnique({ where: { id: pred.userId } });
    if (!user) continue;

    const nextStreak = won ? user.predictionStreak + 1 : 0;
    const updatedUser = await prisma.user.update({
      where: { id: user.id },
      data: {
        fanPoints: { increment: points },
        predictionStreak: nextStreak,
        bestStreak: Math.max(user.bestStreak, nextStreak),
        correctPredictions: won ? { increment: 1 } : undefined,
      },
    });

    if (won) {
      await unlockAchievement(user.id, "match_master");
    }
    if (updatedUser.correctPredictions >= 3) {
      await unlockAchievement(user.id, "prediction_pro");
    }
    if (updatedUser.fanPoints >= 100) {
      await unlockAchievement(user.id, "sixer_specialist");
    }
  }
}
