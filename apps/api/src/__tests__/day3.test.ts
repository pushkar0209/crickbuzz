import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { createApp } from "../app.js";
import { prisma } from "@krikbuzz/db";
import { settleOverPredictions } from "../modules/arena/arenaService.js";

const app = createApp();

describe("Day 3 — Arena Predictions, Leaderboard, Fan Chat, Polls & Historical Stats", () => {
  const email = `arena_${Date.now()}@krikbuzz.live`;
  const username = `arena_${Date.now().toString().slice(-6)}`;
  let token = "";
  let userId = "";
  let matchId = "";

  beforeAll(async () => {
    const reg = await request(app).post("/api/v1/auth/register").send({
      email,
      username,
      password: "StrongPassword123!",
      displayName: "Arena Tester",
    });
    token = reg.body.accessToken;
    userId = reg.body.user.id;

    const match = await prisma.match.findFirst({ select: { id: true } });
    matchId = match!.id;
  });

  afterAll(async () => {
    await prisma.chatMessage.deleteMany({ where: { userId } });
    await prisma.user.deleteMany({ where: { id: userId } });
    await prisma.$disconnect();
  });

  it("submits prediction, prevents duplicates, and settles over predictions with points", async () => {
    const predRes = await request(app)
      .post("/api/v1/arena/predictions")
      .set("Authorization", `Bearer ${token}`)
      .send({
        matchId,
        type: "NEXT_OVER_RUNS",
        targetOver: 5,
        predictedValue: "7-11",
      });

    expect(predRes.status).toBe(201);
    expect(predRes.body.prediction.status).toBe("PENDING");

    const dupRes = await request(app)
      .post("/api/v1/arena/predictions")
      .set("Authorization", `Bearer ${token}`)
      .send({
        matchId,
        type: "NEXT_OVER_RUNS",
        targetOver: 5,
        predictedValue: "12+",
      });
    expect(dupRes.status).toBe(409);

    await settleOverPredictions(matchId, 5, 9, 0);

    const meRes = await request(app)
      .get("/api/v1/arena/predictions/me")
      .set("Authorization", `Bearer ${token}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.summary.fanPoints).toBe(20);
    expect(meRes.body.summary.predictionStreak).toBe(1);
    expect(meRes.body.predictions[0].status).toBe("WON");
  });

  it("returns leaderboard and achievements", async () => {
    const [lb, ach] = await Promise.all([
      request(app).get("/api/v1/arena/leaderboard"),
      request(app).get("/api/v1/arena/achievements").set("Authorization", `Bearer ${token}`),
    ]);

    expect(lb.status).toBe(200);
    expect(lb.body.leaderboard.length).toBeGreaterThan(0);
    expect(ach.status).toBe(200);
    expect(ach.body.achievements.length).toBe(6);
  });

  it("supports match fan chat, reactions, reporting, and polls", async () => {
    const chatRes = await request(app)
      .post(`/api/v1/social/matches/${matchId}/chat`)
      .set("Authorization", `Bearer ${token}`)
      .send({ content: "What a cracking match!" });
    expect(chatRes.status).toBe(201);
    const messageId = chatRes.body.message.id;

    const reactRes = await request(app)
      .post(`/api/v1/social/chat/${messageId}/react`)
      .set("Authorization", `Bearer ${token}`)
      .send({ emoji: "🔥" });
    expect(reactRes.status).toBe(201);

    const pollsRes = await request(app).get(`/api/v1/social/matches/${matchId}/polls`);
    expect(pollsRes.status).toBe(200);
    expect(pollsRes.body.polls.length).toBeGreaterThan(0);

    const pollId = pollsRes.body.polls[0].id;
    const voteRes = await request(app)
      .post(`/api/v1/social/polls/${pollId}/vote`)
      .set("Authorization", `Bearer ${token}`)
      .send({ optionIndex: 0 });
    expect(voteRes.status).toBe(201);

    const dupVote = await request(app)
      .post(`/api/v1/social/polls/${pollId}/vote`)
      .set("Authorization", `Bearer ${token}`)
      .send({ optionIndex: 1 });
    expect(dupVote.status).toBe(409);
  });

  it("GET /api/v1/stats/historical returns format leaderboards", async () => {
    const res = await request(app).get("/api/v1/stats/historical?format=T20");
    expect(res.status).toBe(200);
    expect(res.body.format).toBe("T20");
    expect(res.body.topRunScorers.length).toBeGreaterThan(0);
    expect(res.body.teamRankings.length).toBeGreaterThan(0);
  });
});
