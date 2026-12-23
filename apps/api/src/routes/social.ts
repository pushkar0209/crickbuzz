import { Router } from "express";
import { z } from "zod";
import { prisma } from "@krikbuzz/db";
import { authenticate, optionalAuth, type AuthenticatedRequest } from "../middleware/auth.js";
import { AppError } from "../middleware/errorHandler.js";
import { realtimeHub } from "../ws/hub.js";

const router = Router();

const chatSchema = z.object({
  content: z.string().trim().min(1).max(500),
});

const reactSchema = z.object({
  emoji: z.enum(["🔥", "👏", "🏏", "🤯"]),
});

const reportSchema = z.object({
  reason: z.string().trim().min(3).max(200),
});

const voteSchema = z.object({
  optionIndex: z.number().int().min(0).max(10),
});

router.get("/matches/:matchId/chat", async (req, res, next) => {
  try {
    const matchId = String(req.params.matchId);
    const messages = await prisma.chatMessage.findMany({
      where: { matchId, isDeleted: false },
      orderBy: { createdAt: "desc" },
      take: 50,
      include: {
        user: { select: { id: true, username: true, displayName: true, reputation: true } },
        reactions: { select: { emoji: true, userId: true } },
      },
    });

    res.json({
      messages: messages.reverse().map((m) => {
        const reactionCounts: Record<string, number> = {};
        for (const r of m.reactions) {
          reactionCounts[r.emoji] = (reactionCounts[r.emoji] ?? 0) + 1;
        }
        return {
          id: m.id,
          matchId: m.matchId,
          content: m.content,
          createdAt: m.createdAt,
          user: m.user,
          reactionCounts,
        };
      }),
    });
  } catch (err) {
    next(err);
  }
});

router.post("/matches/:matchId/chat", authenticate, async (req: AuthenticatedRequest, res, next) => {
  try {
    const { content } = chatSchema.parse(req.body);
    const matchId = String(req.params.matchId);
    const userId = req.user!.sub;

    const msg = await prisma.chatMessage.create({
      data: {
        matchId,
        userId,
        content,
      },
      include: {
        user: { select: { id: true, username: true, displayName: true, reputation: true } },
      },
    });

    await Promise.all([
      prisma.user.update({
        where: { id: userId },
        data: { reputation: { increment: 1 } },
      }),
      prisma.analyticsEvent.create({
        data: {
          userId,
          eventName: "chat_message_sent",
          entityId: matchId,
        },
      }),
    ]);

    const formatted = {
      id: msg.id,
      matchId: msg.matchId,
      content: msg.content,
      createdAt: msg.createdAt,
      user: msg.user,
      reactionCounts: {},
    };

    realtimeHub.publish(matchId, {
      type: "CHAT_MESSAGE",
      matchId,
      sequenceNo: Date.now(),
      timestamp: new Date().toISOString(),
      payload: formatted,
    });

    res.status(201).json({ message: formatted });
  } catch (err) {
    next(err);
  }
});

router.post("/chat/:messageId/react", authenticate, async (req: AuthenticatedRequest, res, next) => {
  try {
    const { emoji } = reactSchema.parse(req.body);
    const messageId = String(req.params.messageId);
    const userId = req.user!.sub;

    const existing = await prisma.chatReaction.findUnique({
      where: { messageId_userId_emoji: { messageId, userId, emoji } },
    });

    if (existing) {
      await prisma.chatReaction.delete({ where: { id: existing.id } });
      res.json({ toggled: "removed", emoji });
      return;
    }

    await prisma.chatReaction.create({
      data: { messageId, userId, emoji },
    });
    res.status(201).json({ toggled: "added", emoji });
  } catch (err) {
    next(err);
  }
});

router.post("/chat/:messageId/report", authenticate, async (req: AuthenticatedRequest, res, next) => {
  try {
    const { reason } = reportSchema.parse(req.body);
    const messageId = String(req.params.messageId);
    const reporterId = req.user!.sub;

    const report = await prisma.messageReport.upsert({
      where: {
        messageId_reporterId: {
          messageId,
          reporterId,
        },
      },
      update: { reason },
      create: {
        messageId,
        reporterId,
        reason,
      },
    });
    res.status(201).json({ report });
  } catch (err) {
    next(err);
  }
});

router.get("/matches/:matchId/polls", optionalAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const matchId = String(req.params.matchId);
    let polls = await prisma.matchPoll.findMany({
      where: { matchId, isActive: true },
      include: { votes: true },
      orderBy: { createdAt: "asc" },
    });

    if (polls.length === 0) {
      const match = await prisma.match.findUnique({
        where: { id: matchId },
        include: { teamA: true, teamB: true },
      });
      if (match) {
        const created = await prisma.matchPoll.create({
          data: {
            matchId,
            question: `Who wins ${match.teamA.shortName} vs ${match.teamB.shortName}?`,
            options: [match.teamA.name, match.teamB.name],
          },
          include: { votes: true },
        });
        polls = [created];
      }
    }

    res.json({
      polls: polls.map((p) => {
        const counts = p.options.map((_, idx) => p.votes.filter((v) => v.optionIndex === idx).length);
        const totalVotes = p.votes.length;
        const userVote = req.user
          ? p.votes.find((v) => v.userId === req.user!.sub)?.optionIndex ?? null
          : null;
        return {
          id: p.id,
          matchId: p.matchId,
          question: p.question,
          options: p.options,
          counts,
          totalVotes,
          userVote,
        };
      }),
    });
  } catch (err) {
    next(err);
  }
});

router.post("/polls/:pollId/vote", authenticate, async (req: AuthenticatedRequest, res, next) => {
  try {
    const { optionIndex } = voteSchema.parse(req.body);
    const pollId = String(req.params.pollId);
    const poll = await prisma.matchPoll.findUnique({ where: { id: pollId } });
    if (!poll || optionIndex >= poll.options.length) {
      throw new AppError(400, "INVALID_POLL_OPTION", "Invalid poll or option index");
    }

    const existing = await prisma.pollVote.findUnique({
      where: { pollId_userId: { pollId: poll.id, userId: req.user!.sub } },
    });
    if (existing) {
      throw new AppError(409, "ALREADY_VOTED", "You have already voted in this poll");
    }

    await prisma.pollVote.create({
      data: { pollId: poll.id, userId: req.user!.sub, optionIndex },
    });
    res.status(201).json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post("/users/:userId/follow", authenticate, async (req: AuthenticatedRequest, res, next) => {
  try {
    const followingId = String(req.params.userId);
    const followerId = req.user!.sub;
    if (followingId === followerId) {
      throw new AppError(400, "INVALID_FOLLOW", "Cannot follow yourself");
    }

    const existing = await prisma.userFollow.findUnique({
      where: { followerId_followingId: { followerId, followingId } },
    });
    if (existing) {
      await prisma.userFollow.delete({ where: { id: existing.id } });
      res.json({ following: false });
      return;
    }

    await prisma.userFollow.create({ data: { followerId, followingId } });
    res.status(201).json({ following: true });
  } catch (err) {
    next(err);
  }
});

export default router;
