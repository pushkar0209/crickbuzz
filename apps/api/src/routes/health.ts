import { Router } from "express";
import { prisma } from "@krikbuzz/db";
import { isRedisHealthy } from "../config/redis.js";

const router = Router();

router.get("/", async (_req, res) => {
  let dbHealthy = false;
  try {
    await prisma.$queryRaw`SELECT 1`;
    dbHealthy = true;
  } catch {
    dbHealthy = false;
  }

  const statusCode = dbHealthy ? 200 : 503;
  res.status(statusCode).json({
    status: dbHealthy ? "ok" : "degraded",
    service: "krikbuzz-api",
    timestamp: new Date().toISOString(),
    dependencies: {
      postgres: dbHealthy ? "connected" : "disconnected",
      redis: isRedisHealthy() ? "connected" : "fallback-memory",
    },
  });
});

export default router;
