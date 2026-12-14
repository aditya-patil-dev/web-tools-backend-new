// src/queues/queue.manager.ts
import { Queue, Worker, Job } from "bullmq";
import { getRedisClient, isRedisAvailable } from "../config/redis.config";
import AuditWorker, { AuditJobData, FullAuditReport } from "../workers/audit.worker";
import RankWorker, { RankCheckJobData } from "../workers/rank.worker";
import { logger } from "../utils/logger";
import crypto from "crypto";

export interface JobStatusResponse {
  jobId: string;
  type: "site_audit" | "rank_check";
  status: "queued" | "active" | "completed" | "failed";
  progress?: number;
  result?: any;
  error?: string;
  createdAt: string;
}

class QueueManager {
  private static instance: QueueManager | null = null;
  private auditQueue: Queue | null = null;
  private rankQueue: Queue | null = null;

  // In-memory job store for fallback or fast lookups
  private inMemoryJobs = new Map<string, JobStatusResponse>();

  private constructor() {
    this.initializeQueues();
  }

  public static getInstance(): QueueManager {
    if (!QueueManager.instance) {
      QueueManager.instance = new QueueManager();
    }
    return QueueManager.instance;
  }

  private initializeQueues() {
    const redis = getRedisClient();

    if (isRedisAvailable() && redis) {
      try {
        const connection = redis;

        this.auditQueue = new Queue("site-audit-queue", { connection });
        this.rankQueue = new Queue("rank-tracker-queue", { connection });

        // Workers
        new Worker(
          "site-audit-queue",
          async (job: Job) => {
            return await AuditWorker.executeAudit(job.data as AuditJobData);
          },
          { connection, concurrency: 3 }
        );

        new Worker(
          "rank-tracker-queue",
          async (job: Job) => {
            return await RankWorker.executeRankCheck(job.data as RankCheckJobData);
          },
          { connection, concurrency: 5 }
        );

        logger.info("🚀 BullMQ Queue Workers initialized with Redis.");
      } catch (err: any) {
        logger.warn(`BullMQ initialization skipped: ${err.message}. Running in event-driven mode.`);
      }
    } else {
      logger.info("ℹ️ Running Asynchronous Job Engine in Event-Driven In-Memory Mode.");
    }
  }

  /**
   * Dispatch a Site Audit Job
   */
  public async addAuditJob(data: Omit<AuditJobData, "jobId">): Promise<{ jobId: string; status: string }> {
    const jobId = `audit_${crypto.randomBytes(8).toString("hex")}`;
    const jobData: AuditJobData = { ...data, jobId };

    const initialStatus: JobStatusResponse = {
      jobId,
      type: "site_audit",
      status: "queued",
      createdAt: new Date().toISOString(),
    };
    this.inMemoryJobs.set(jobId, initialStatus);

    if (this.auditQueue && isRedisAvailable()) {
      await this.auditQueue.add("site_audit", jobData, { jobId });
    } else {
      // Execute asynchronously in background event loop
      setImmediate(async () => {
        initialStatus.status = "active";
        try {
          const report = await AuditWorker.executeAudit(jobData);
          initialStatus.status = "completed";
          initialStatus.result = report;
        } catch (err: any) {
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
  public async addRankCheckJob(data: Omit<RankCheckJobData, "jobId">): Promise<{ jobId: string; status: string }> {
    const jobId = `rank_${crypto.randomBytes(8).toString("hex")}`;
    const jobData: RankCheckJobData = { ...data, jobId };

    const initialStatus: JobStatusResponse = {
      jobId,
      type: "rank_check",
      status: "queued",
      createdAt: new Date().toISOString(),
    };
    this.inMemoryJobs.set(jobId, initialStatus);

    if (this.rankQueue && isRedisAvailable()) {
      await this.rankQueue.add("rank_check", jobData, { jobId });
    } else {
      setImmediate(async () => {
        initialStatus.status = "active";
        try {
          const result = await RankWorker.executeRankCheck(jobData);
          initialStatus.status = "completed";
          initialStatus.result = result;
        } catch (err: any) {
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
  public async getJobStatus(jobId: string): Promise<JobStatusResponse | null> {
    // 1. Check in-memory store
    const memJob = this.inMemoryJobs.get(jobId);
    if (memJob && memJob.status === "completed") {
      return memJob;
    }

    // 2. Check BullMQ if active
    if (this.auditQueue && isRedisAvailable()) {
      const job = (await this.auditQueue.getJob(jobId)) || (await this.rankQueue?.getJob(jobId));
      if (job) {
        const state = await job.getState();
        return {
          jobId: String(job.id),
          type: jobId.startsWith("audit_") ? "site_audit" : "rank_check",
          status: state as any,
          result: job.returnvalue,
          createdAt: new Date(job.timestamp).toISOString(),
        };
      }
    }

    return memJob || null;
  }
}

export default QueueManager;
