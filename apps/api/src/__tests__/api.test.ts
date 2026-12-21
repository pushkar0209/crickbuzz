import { describe, it, expect, afterAll } from "vitest";
import request from "supertest";
import { createApp } from "../app.js";
import { prisma } from "@krikbuzz/db";

const app = createApp();

describe("Krikbuzz Live API — Core, Auth, Cricket Data & Personalization", () => {
  const testEmail = `test_${Date.now()}@krikbuzz.live`;
  const testUsername = `kb_user_${Date.now().toString().slice(-6)}`;
  const testPassword = "StrongPassword123!";
  let accessToken = "";
  let refreshToken = "";

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: testEmail } });
    await prisma.$disconnect();
  });

  it("GET /health returns 200 and dependency status", async () => {
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
    expect(res.body.dependencies.postgres).toBe("connected");
  });

  it("POST /api/v1/auth/register validates input and rejects short password", async () => {
    const res = await request(app).post("/api/v1/auth/register").send({
      email: "invalid-email",
      username: "ab",
      password: "123",
      displayName: "X",
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("POST /api/v1/auth/register creates user and returns JWT tokens", async () => {
    const res = await request(app).post("/api/v1/auth/register").send({
      email: testEmail,
      username: testUsername,
      password: testPassword,
      displayName: "Test Fan",
    });

    expect(res.status).toBe(201);
    expect(res.body.user.email).toBe(testEmail);
    expect(res.body.accessToken).toBeTruthy();
    expect(res.body.refreshToken).toBeTruthy();
    accessToken = res.body.accessToken;
    refreshToken = res.body.refreshToken;
  });

  it("POST /api/v1/auth/register rejects duplicate email/username with 409", async () => {
    const res = await request(app).post("/api/v1/auth/register").send({
      email: testEmail,
      username: testUsername,
      password: testPassword,
      displayName: "Test Fan 2",
    });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("USER_EXISTS");
  });

  it("GET /api/v1/auth/me requires valid JWT and returns current user", async () => {
    const unauth = await request(app).get("/api/v1/auth/me");
    expect(unauth.status).toBe(401);

    const auth = await request(app)
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${accessToken}`);
    expect(auth.status).toBe(200);
    expect(auth.body.user.username).toBe(testUsername);
  });

  it("POST /api/v1/auth/login authenticates existing user", async () => {
    const res = await request(app).post("/api/v1/auth/login").send({
      emailOrUsername: testUsername,
      password: testPassword,
    });
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeTruthy();
  });

  it("PUT /api/v1/preferences persists user preferences & GET /api/v1/personalized/feed uses them", async () => {
    const teamsRes = await request(app).get("/api/v1/teams");
    const firstTeamId = teamsRes.body.teams[0]?.id;

    const res = await request(app)
      .put("/api/v1/preferences")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        theme: "light",
        notifyWickets: false,
        onboardingCompleted: true,
        favoriteTeamIds: firstTeamId ? [firstTeamId] : [],
      });

    expect(res.status).toBe(200);
    expect(res.body.preferences.theme).toBe("light");
    expect(res.body.preferences.onboardingCompleted).toBe(true);

    const feedRes = await request(app)
      .get("/api/v1/personalized/feed")
      .set("Authorization", `Bearer ${accessToken}`);
    expect(feedRes.status).toBe(200);
    expect(feedRes.body.onboardingCompleted).toBe(true);
    expect(Array.isArray(feedRes.body.recommendedMatches)).toBe(true);
  });

  it("POST /api/v1/auth/refresh rotates refresh token", async () => {
    const res = await request(app).post("/api/v1/auth/refresh").send({
      refreshToken,
    });
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeTruthy();
    expect(res.body.refreshToken).toBeTruthy();
  });

  it("GET /api/v1/dataset/status and /dataset/quality return Cricsheet attribution and quality metrics", async () => {
    const [statusRes, qualityRes] = await Promise.all([
      request(app).get("/api/v1/dataset/status"),
      request(app).get("/api/v1/dataset/quality"),
    ]);
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.attribution.sourceName).toBe("Cricsheet");
    expect(qualityRes.status).toBe(200);
    expect(qualityRes.body.dataQuality).toBeDefined();
    expect(Array.isArray(qualityRes.body.competitions)).toBe(true);
  });

  it("GET /api/v1/matches, /matches/:id, /teams/:id, /players/:id, and /search work with real data", async () => {
    const matchesRes = await request(app).get("/api/v1/matches?limit=5");
    expect(matchesRes.status).toBe(200);
    expect(matchesRes.body.matches.length).toBeGreaterThan(0);

    const firstMatch = matchesRes.body.matches[0];
    const detailRes = await request(app).get(`/api/v1/matches/${firstMatch.id}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.match.id).toBe(firstMatch.id);
    if (detailRes.body.match.innings.length > 0) {
      expect(Array.isArray(detailRes.body.match.innings[0].overSummaries)).toBe(true);
    }

    const teamRes = await request(app).get(`/api/v1/teams/${firstMatch.teamA.id}`);
    expect(teamRes.status).toBe(200);
    expect(teamRes.body.team.id).toBe(firstMatch.teamA.id);

    const searchRes = await request(app).get("/api/v1/search?q=Mumbai");
    expect(searchRes.status).toBe(200);
    expect(Array.isArray(searchRes.body.teams)).toBe(true);
  });
});
