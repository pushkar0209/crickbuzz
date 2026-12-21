import http from "node:http";
import { WebSocketServer } from "ws";
import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import { initRedis } from "./config/redis.js";

async function bootstrap() {
  await initRedis();
  const app = createApp();
  const server = http.createServer(app);

  // Initialize mandatory /ws endpoint for realtime match events
  const wss = new WebSocketServer({ server, path: "/ws" });
  wss.on("connection", (ws) => {
    ws.send(
      JSON.stringify({
        type: "CONNECTED",
        service: "krikbuzz-live-ws",
        timestamp: new Date().toISOString(),
      })
    );
  });

  server.listen(env.PORT, () => {
    logger.info({ port: env.PORT }, "Krikbuzz Live API listening");
  });
}

bootstrap().catch((err) => {
  logger.fatal({ err }, "Failed to start Krikbuzz Live API");
  process.exit(1);
});
