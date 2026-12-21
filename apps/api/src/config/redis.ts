import { Redis } from "ioredis";
import { env } from "./env.js";
import { logger } from "./logger.js";

let redisClient: Redis | null = null;
let redisAvailable = false;

export async function initRedis(): Promise<void> {
  if (!env.REDIS_URL || env.NODE_ENV === "test") {
    return;
  }
  try {
    const client = new Redis(env.REDIS_URL, {
      maxRetriesPerRequest: 1,
      retryStrategy: () => null,
      lazyConnect: true,
    });
    client.on("error", () => {
      redisAvailable = false;
    });
    await client.connect();
    await client.ping();
    redisClient = client;
    redisAvailable = true;
    logger.info("Connected to Redis");
  } catch {
    redisAvailable = false;
    logger.warn("Redis unavailable; using in-memory fallback");
  }
}

export function isRedisHealthy(): boolean {
  return redisAvailable && redisClient !== null;
}

export function getRedisClient(): Redis | null {
  return redisAvailable ? redisClient : null;
}
