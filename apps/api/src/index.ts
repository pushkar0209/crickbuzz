import http from "node:http";
import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import { initRedis } from "./config/redis.js";
import { realtimeHub } from "./ws/hub.js";
import { demoSimulator } from "./modules/simulator/DemoSimulator.js";

async function bootstrap() {
  await initRedis();
  const app = createApp();
  const server = http.createServer(app);

  realtimeHub.attach(server);

  await demoSimulator.initialize();
  demoSimulator.start();

  server.listen(env.PORT, () => {
    logger.info({ port: env.PORT }, "Krikbuzz Live API listening with /ws and DemoSimulator");
  });
}

bootstrap().catch((err) => {
  logger.fatal({ err }, "Failed to start Krikbuzz Live API");
  process.exit(1);
});
