// src/config/redis.config.ts
import Redis, { RedisOptions } from "ioredis";
import { logger } from "../utils/logger";

let redisClient: Redis | null = null;
let isConnected = false;

export function getRedisClient(): Redis | null {
  if (redisClient) return redisClient;

  const redisUrl = process.env.REDIS_URL;
  const redisHost = process.env.REDIS_HOST || "127.0.0.1";
  const redisPort = Number(process.env.REDIS_PORT || 6379);
  const redisPassword = process.env.REDIS_PASSWORD || undefined;

  const options: RedisOptions = {
    host: redisHost,
    port: redisPort,
    password: redisPassword,
    maxRetriesPerRequest: 1, // Fail fast if offline
    connectTimeout: 3000,
    retryStrategy(times) {
      if (times > 3) {
        return null; // Stop reconnecting after 3 attempts in local dev
      }
      return Math.min(times * 1000, 3000);
    },
    lazyConnect: true,
  };

  try {
    redisClient = redisUrl ? new Redis(redisUrl, { maxRetriesPerRequest: 1, lazyConnect: true }) : new Redis(options);

    redisClient.on("connect", () => {
      isConnected = true;
      logger.info("⚡ Connected to Redis successfully.");
    });

    redisClient.on("error", (err) => {
      isConnected = false;
      // Log as debug so development is not cluttered when local Redis is not installed
      logger.warn(`Redis connection notice: ${err.message}. Operating with in-memory caching fallback.`);
    });

    redisClient.connect().catch(() => {
      isConnected = false;
    });
  } catch (err: any) {
    logger.warn(`Failed to initialize Redis: ${err.message}. Using in-memory fallback.`);
    redisClient = null;
    isConnected = false;
  }

  return redisClient;
}

export function isRedisAvailable(): boolean {
  return isConnected;
}

export default getRedisClient;
