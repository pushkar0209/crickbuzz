import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { env } from "./config/env.js";
import { errorHandler } from "./middleware/errorHandler.js";
import healthRoutes from "./routes/health.js";
import authRoutes from "./routes/auth.js";
import cricketRoutes from "./routes/cricket.js";
import preferencesRoutes from "./routes/preferences.js";
import personalizedRoutes from "./routes/personalized.js";
import liveRoutes from "./routes/live.js";
import arenaRoutes from "./routes/arena.js";
import socialRoutes from "./routes/social.js";

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGIN.split(",").map((s) => s.trim()),
      credentials: true,
    })
  );
  app.use(express.json({ limit: "1mb" }));

  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 500,
    standardHeaders: true,
    legacyHeaders: false,
  });
  app.use(limiter);

  app.use("/health", healthRoutes);
  app.use("/api/v1/health", healthRoutes);
  app.use("/api/v1/auth", authRoutes);
  app.use("/api/v1/preferences", preferencesRoutes);
  app.use("/api/v1/personalized", personalizedRoutes);
  app.use("/api/v1/arena", arenaRoutes);
  app.use("/api/v1/social", socialRoutes);
  app.use("/api/v1", liveRoutes);
  app.use("/api/v1", cricketRoutes);

  app.use((_req, res) => {
    res.status(404).json({
      error: {
        code: "NOT_FOUND",
        message: "Route not found",
      },
    });
  });

  app.use(errorHandler);
  return app;
}
