"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
// src/queues/queue.manager.ts
const bullmq_1 = require("bullmq");
const redis_config_1 = require("../config/redis.config");
const audit_worker_1 = __importDefault(require("../workers/audit.worker"));
const rank_worker_1 = __importDefault(require("../workers/rank.worker"));
const logger_1 = require("../utils/logger");
const crypto_1 = __importDefault(require("crypto"));
class QueueManager {
    constructor() {
        this.auditQueue = null;
        this.rankQueue = null;
        // In-memory job store for fallback or fast lookups
        this.inMemoryJobs = new Map();
        this.initializeQueues();
    }
    static getInstance() {
        if (!QueueManager.instance) {
            QueueManager.instance = new QueueManager();
        }
        return QueueManager.instance;
    }
    initializeQueues() {
        const redis = (0, redis_config_1.getRedisClient)();
        if ((0, redis_config_1.isRedisAvailable)() && redis) {
            try {
                const connection = redis;
                this.auditQueue = new bullmq_1.Queue("site-audit-queue", { connection });
                this.rankQueue = new bullmq_1.Queue("rank-tracker-queue", { connection });
                // Workers
                new bullmq_1.Worker("site-audit-queue", async (job) => {
                    return await audit_worker_1.default.executeAudit(job.data);
                }, { connection, concurrency: 3 });
                new bullmq_1.Worker("rank-tracker-queue", async (job) => {
                    return await rank_worker_1.default.executeRankCheck(job.data);
                }, { connection, concurrency: 5 });
                logger_1.logger.info("🚀 BullMQ Queue Workers initialized with Redis.");
            }
            catch (err) {
                logger_1.logger.warn(`BullMQ initialization skipped: ${err.message}. Running in event-driven mode.`);
            }
        }
        else {
            logger_1.logger.info("ℹ️ Running Asynchronous Job Engine in Event-Driven In-Memory Mode.");
        }
    }
    /**
     * Dispatch a Site Audit Job
     */
    async addAuditJob(data) {
        const jobId = `audit_${crypto_1.default.randomBytes(8).toString("hex")}`;
        const jobData = Object.assign(Object.assign({}, data), { jobId });
        const initialStatus = {
            jobId,
            type: "site_audit",
            status: "queued",
            createdAt: new Date().toISOString(),
        };
        this.inMemoryJobs.set(jobId, initialStatus);
        if (this.auditQueue && (0, redis_config_1.isRedisAvailable)()) {
            await this.auditQueue.add("site_audit", jobData, { jobId });
        }
        else {
            // Execute asynchronously in background event loop
            setImmediate(async () => {
                initialStatus.status = "active";
                try {
                    const report = await audit_worker_1.default.executeAudit(jobData);
                    initialStatus.status = "completed";
                    initialStatus.result = report;
                }
                catch (err) {
                    initialStatus.status = "failed";
                    initialStatus.error = err.message;
                }
            });
        }
        return { jobId, status: "queued" };
    }
    /**
     * Dispatch a Rank Check Job
     */
    async addRankCheckJob(data) {
        const jobId = `rank_${crypto_1.default.randomBytes(8).toString("hex")}`;
        const jobData = Object.assign(Object.assign({}, data), { jobId });
        const initialStatus = {
            jobId,
            type: "rank_check",
            status: "queued",
            createdAt: new Date().toISOString(),
        };
        this.inMemoryJobs.set(jobId, initialStatus);
        if (this.rankQueue && (0, redis_config_1.isRedisAvailable)()) {
            await this.rankQueue.add("rank_check", jobData, { jobId });
        }
        else {
            setImmediate(async () => {
                initialStatus.status = "active";
                try {
                    const result = await rank_worker_1.default.executeRankCheck(jobData);
                    initialStatus.status = "completed";
                    initialStatus.result = result;
                }
                catch (err) {
                    initialStatus.status = "failed";
                    initialStatus.error = err.message;
                }
            });
        }
        return { jobId, status: "queued" };
    }
    /**
     * Get Current Job Status & Output
     */
    async getJobStatus(jobId) {
        var _a;
        // 1. Check in-memory store
        const memJob = this.inMemoryJobs.get(jobId);
        if (memJob && memJob.status === "completed") {
            return memJob;
        }
        // 2. Check BullMQ if active
        if (this.auditQueue && (0, redis_config_1.isRedisAvailable)()) {
            const job = (await this.auditQueue.getJob(jobId)) || (await ((_a = this.rankQueue) === null || _a === void 0 ? void 0 : _a.getJob(jobId)));
            if (job) {
                const state = await job.getState();
                return {
                    jobId: String(job.id),
                    type: jobId.startsWith("audit_") ? "site_audit" : "rank_check",
                    status: state,
                    result: job.returnvalue,
                    createdAt: new Date(job.timestamp).toISOString(),
                };
            }
        }
        return memJob || null;
    }
}
QueueManager.instance = null;
exports.default = QueueManager;
//# sourceMappingURL=queue.manager.js.map