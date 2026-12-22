import { describe, it, expect, beforeAll, afterAll } from "vitest";
import http from "node:http";
import { WebSocket } from "ws";
import request from "supertest";
import { createApp } from "../app.js";
import { RealtimeMatchHub } from "../ws/hub.js";

describe("WebSocket /ws Sequence Replay & Provider Health", () => {
  let server: http.Server;
  let port: number;
  const hub = new RealtimeMatchHub();

  beforeAll(async () => {
    const app = createApp();
    server = http.createServer(app);
    hub.attach(server);
    await new Promise<void>((resolve) => {
      server.listen(0, () => {
        const addr = server.address();
        port = typeof addr === "object" && addr ? addr.port : 0;
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it("replays missed events when subscribing with lastSequenceNo", async () => {
    const matchId = "ws-test-match";
    hub.publish(matchId, {
      type: "BALL_EVENT",
      matchId,
      sequenceNo: 1,
      timestamp: new Date().toISOString(),
      payload: { runs: 1 },
    });
    hub.publish(matchId, {
      type: "BALL_EVENT",
      matchId,
      sequenceNo: 2,
      timestamp: new Date().toISOString(),
      payload: { runs: 4 },
    });
    hub.publish(matchId, {
      type: "BALL_EVENT",
      matchId,
      sequenceNo: 3,
      timestamp: new Date().toISOString(),
      payload: { runs: 6 },
    });

    const received: Array<{ type: string; sequenceNo?: number; replayed?: boolean }> = [];

    await new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(`ws://localhost:${port}/ws`);
      ws.on("error", reject);
      ws.on("message", (raw) => {
        const msg = JSON.parse(raw.toString()) as {
          type: string;
          sequenceNo?: number;
          replayed?: boolean;
        };
        received.push(msg);

        if (msg.type === "CONNECTED") {
          ws.send(JSON.stringify({ type: "SUBSCRIBE", matchId, lastSequenceNo: 1 }));
        } else if (msg.type === "REPLAY_COMPLETE") {
          ws.close();
          resolve();
        }
      });
    });

    const replayed = received.filter((m) => m.replayed === true);
    expect(replayed.map((m) => m.sequenceNo)).toEqual([2, 3]);
    expect(received.some((m) => m.type === "REPLAY_COMPLETE")).toBe(true);
  });

  it("GET /api/v1/providers/health reports cricsheet and unconfigured live providers", async () => {
    const res = await request(server).get("/api/v1/providers/health");
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.providers)).toBe(true);
    const names = res.body.providers.map((p: { provider: string }) => p.provider);
    expect(names).toContain("cricsheet");
    expect(names).toContain("sportmonks");
    expect(names).toContain("entity-sport");
  });
});
