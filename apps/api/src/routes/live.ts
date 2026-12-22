import { Router } from "express";
import { z } from "zod";
import { demoSimulator } from "../modules/simulator/DemoSimulator.js";
import { realtimeHub } from "../ws/hub.js";
import { providerRegistry } from "../integrations/cricket/registry/index.js";
import { AppError } from "../middleware/errorHandler.js";

const router = Router();

router.get("/live/matches", (_req, res) => {
  const liveState = demoSimulator.getLiveState();
  res.json({
    matches: liveState ? [liveState] : [],
  });
});

router.get("/live/matches/:id", (req, res, next) => {
  const snapshot = realtimeHub.getSnapshot(req.params.id);
  if (!snapshot) {
    return next(new AppError(404, "LIVE_MATCH_NOT_FOUND", "Live match not found"));
  }
  res.json({ match: snapshot });
});

router.get("/live/matches/:id/events", (req, res) => {
  const afterSequenceNo = Number.parseInt(String(req.query.afterSequenceNo ?? "0"), 10) || 0;
  const events = realtimeHub.getEventsAfter(req.params.id, afterSequenceNo);
  res.json({ events });
});

router.get("/simulator/status", (_req, res) => {
  res.json({ simulator: demoSimulator.getStatus() });
});

router.post("/simulator/start", (_req, res) => {
  demoSimulator.start();
  res.json({ simulator: demoSimulator.getStatus() });
});

router.post("/simulator/pause", (_req, res) => {
  demoSimulator.pause();
  res.json({ simulator: demoSimulator.getStatus() });
});

router.post("/simulator/reset", async (req, res, next) => {
  try {
    const body = z
      .object({ competitionKey: z.string().optional() })
      .optional()
      .parse(req.body);
    await demoSimulator.reset(body?.competitionKey);
    res.json({ simulator: demoSimulator.getStatus() });
  } catch (err) {
    next(err);
  }
});

router.post("/simulator/step", async (_req, res, next) => {
  try {
    const state = await demoSimulator.stepOnce(true);
    res.json({ simulator: demoSimulator.getStatus(), state });
  } catch (err) {
    next(err);
  }
});

router.post("/simulator/speed", (req, res, next) => {
  try {
    const { intervalMs } = z
      .object({ intervalMs: z.number().int().min(400).max(10000) })
      .parse(req.body);
    demoSimulator.setSpeed(intervalMs);
    res.json({ simulator: demoSimulator.getStatus() });
  } catch (err) {
    next(err);
  }
});

router.get("/providers/health", async (_req, res, next) => {
  try {
    const providers = await providerRegistry.getHealthReport();
    res.json({ providers });
  } catch (err) {
    next(err);
  }
});

export default router;
