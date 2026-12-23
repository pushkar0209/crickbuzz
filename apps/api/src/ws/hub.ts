import { WebSocketServer, WebSocket } from "ws";
import type http from "node:http";
import type { ScoringMatchState } from "../modules/scoring/types.js";
import { logger } from "../config/logger.js";

export interface WsMatchEvent {
  type: "BALL_EVENT" | "INNINGS_BREAK" | "MATCH_COMPLETE" | "SIMULATOR_RESET" | "CHAT_MESSAGE";
  matchId: string;
  sequenceNo: number;
  timestamp: string;
  replayed?: boolean;
  payload: unknown;
}

interface ClientMeta {
  subscriptions: Set<string>;
}

export class RealtimeMatchHub {
  private wss: WebSocketServer | null = null;
  private readonly clients = new Map<WebSocket, ClientMeta>();
  private readonly eventBuffers = new Map<string, WsMatchEvent[]>();
  private readonly snapshots = new Map<string, ScoringMatchState>();
  private readonly maxBufferPerMatch = 600;

  attach(server: http.Server): WebSocketServer {
    if (this.wss) return this.wss;
    const wss = new WebSocketServer({ server, path: "/ws" });
    this.wss = wss;

    wss.on("connection", (ws) => {
      this.clients.set(ws, { subscriptions: new Set() });

      ws.send(
        JSON.stringify({
          type: "CONNECTED",
          service: "krikbuzz-live-ws",
          timestamp: new Date().toISOString(),
        })
      );

      ws.on("message", (raw) => {
        try {
          const msg = JSON.parse(raw.toString()) as {
            type?: string;
            matchId?: string;
            lastSequenceNo?: number;
          };
          this.handleClientMessage(ws, msg);
        } catch {
          ws.send(
            JSON.stringify({
              type: "ERROR",
              code: "INVALID_MESSAGE",
              message: "Invalid JSON payload",
            })
          );
        }
      });

      ws.on("close", () => {
        this.clients.delete(ws);
      });
    });

    return wss;
  }

  private handleClientMessage(
    ws: WebSocket,
    msg: { type?: string; matchId?: string; lastSequenceNo?: number }
  ): void {
    const meta = this.clients.get(ws);
    if (!meta) return;

    if (msg.type === "PING") {
      ws.send(JSON.stringify({ type: "PONG", timestamp: new Date().toISOString() }));
      return;
    }

    if (msg.type === "SUBSCRIBE" && msg.matchId) {
      meta.subscriptions.add(msg.matchId);
      const snapshot = this.snapshots.get(msg.matchId) ?? null;
      const buffer = this.eventBuffers.get(msg.matchId) ?? [];
      const currentSequenceNo = snapshot?.sequenceNo ?? (buffer[buffer.length - 1]?.sequenceNo ?? 0);

      ws.send(
        JSON.stringify({
          type: "SUBSCRIBED",
          matchId: msg.matchId,
          currentSequenceNo,
          snapshot,
          timestamp: new Date().toISOString(),
        })
      );

      if (typeof msg.lastSequenceNo === "number" && msg.lastSequenceNo >= 0) {
        const missed = buffer.filter((e) => e.sequenceNo > msg.lastSequenceNo!);
        for (const ev of missed) {
          ws.send(JSON.stringify({ ...ev, replayed: true }));
        }
        ws.send(
          JSON.stringify({
            type: "REPLAY_COMPLETE",
            matchId: msg.matchId,
            replayedCount: missed.length,
            lastSequenceNo: currentSequenceNo,
          })
        );
      }
      return;
    }

    if (msg.type === "UNSUBSCRIBE" && msg.matchId) {
      meta.subscriptions.delete(msg.matchId);
      ws.send(JSON.stringify({ type: "UNSUBSCRIBED", matchId: msg.matchId }));
    }
  }

  setSnapshot(matchId: string, state: ScoringMatchState): void {
    this.snapshots.set(matchId, state);
  }

  getSnapshot(matchId: string): ScoringMatchState | null {
    return this.snapshots.get(matchId) ?? null;
  }

  getEventsAfter(matchId: string, afterSequenceNo = 0): WsMatchEvent[] {
    const buffer = this.eventBuffers.get(matchId) ?? [];
    return buffer.filter((e) => e.sequenceNo > afterSequenceNo);
  }

  clearMatch(matchId: string): void {
    this.eventBuffers.delete(matchId);
    this.snapshots.delete(matchId);
  }

  publish(matchId: string, event: WsMatchEvent): void {
    let buffer = this.eventBuffers.get(matchId);
    if (!buffer) {
      buffer = [];
      this.eventBuffers.set(matchId, buffer);
    }
    buffer.push(event);
    if (buffer.length > this.maxBufferPerMatch) {
      buffer.shift();
    }

    const serialized = JSON.stringify(event);
    let sent = 0;
    for (const [ws, meta] of this.clients.entries()) {
      if (ws.readyState === WebSocket.OPEN && meta.subscriptions.has(matchId)) {
        ws.send(serialized);
        sent++;
      }
    }
    if (sent > 0) {
      logger.debug({ matchId, sequenceNo: event.sequenceNo, clients: sent }, "Broadcast WS event");
    }
  }

  getConnectedClientCount(): number {
    return this.clients.size;
  }
}

export const realtimeHub = new RealtimeMatchHub();
