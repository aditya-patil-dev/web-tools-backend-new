"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getRedisClient = getRedisClient;
exports.isRedisAvailable = isRedisAvailable;
// src/config/redis.config.ts
const ioredis_1 = __importDefault(require("ioredis"));
const logger_1 = require("../utils/logger");
let redisClient = null;
let isConnected = false;
function getRedisClient() {
    if (redisClient)
        return redisClient;
    const redisUrl = process.env.REDIS_URL;
    const redisHost = process.env.REDIS_HOST || "127.0.0.1";
    const redisPort = Number(process.env.REDIS_PORT || 6379);
    const redisPassword = process.env.REDIS_PASSWORD || undefined;
    const options = {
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
        redisClient = redisUrl ? new ioredis_1.default(redisUrl, { maxRetriesPerRequest: 1, lazyConnect: true }) : new ioredis_1.default(options);
        redisClient.on("connect", () => {
            isConnected = true;
            logger_1.logger.info("⚡ Connected to Redis successfully.");
        });
        redisClient.on("error", (err) => {
            isConnected = false;
            // Log as debug so development is not cluttered when local Redis is not installed
            logger_1.logger.warn(`Redis connection notice: ${err.message}. Operating with in-memory caching fallback.`);
        });
        redisClient.connect().catch(() => {
            isConnected = false;
        });
    }
    catch (err) {
        logger_1.logger.warn(`Failed to initialize Redis: ${err.message}. Using in-memory fallback.`);
        redisClient = null;
        isConnected = false;
    }
    return redisClient;
}
function isRedisAvailable() {
    return isConnected;
}
exports.default = getRedisClient;
//# sourceMappingURL=redis.config.js.map