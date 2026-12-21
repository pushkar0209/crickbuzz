import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { createApp } from "../app.js";
import { prisma } from "@krikbuzz/db";

const app = createApp();

describe("Krikbuzz Live API — Core & Auth", () => {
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

  it("PUT /api/v1/preferences persists user preferences", async () => {
    const res = await request(app)
      .put("/api/v1/preferences")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ theme: "light", notifyWickets: false, onboardingCompleted: true });

    expect(res.status).toBe(200);
    expect(res.body.preferences.theme).toBe("light");
    expect(res.body.preferences.notifyWickets).toBe(false);
    expect(res.body.preferences.onboardingCompleted).toBe(true);
  });

  it("POST /api/v1/auth/refresh rotates refresh token", async () => {
    const res = await request(app).post("/api/v1/auth/refresh").send({
      refreshToken,
    });
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeTruthy();
    expect(res.body.refreshToken).toBeTruthy();
  });

  it("GET /api/v1/dataset/status returns Cricsheet attribution and totals", async () => {
    const res = await request(app).get("/api/v1/dataset/status");
    expect(res.status).toBe(200);
    expect(res.body.attribution.sourceName).toBe("Cricsheet");
    expect(typeof res.body.totals.matches).toBe("number");
  });
});
