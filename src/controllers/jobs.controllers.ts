// src/controllers/jobs.controllers.ts
import { NextFunction, Request, Response } from "express";
import QueueManager from "../queues/queue.manager";
import HttpException from "../exceptions/HttpException";

class JobsController {
  private queueManager = QueueManager.getInstance();

  /**
   * POST /api/v1/jobs/site-audit
   */
  public enqueueSiteAudit = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const workspaceId = (req as any).user?.workspace_id;
      const userId = (req as any).user?.id;
      const { target_url, max_pages = 25 } = req.body;

      if (!target_url) {
        throw new HttpException(400, "target_url is required");
      }

      // Enqueue background job
      const result = await this.queueManager.addAuditJob({
        workspaceId,
        userId,
        targetUrl: target_url,
        maxPages: Math.min(Number(max_pages), 200),
      });

      // Deduct credits via QuotaGuard helper
      if ((req as any).deductCredits) {
        await (req as any).deductCredits(`Started technical audit for ${target_url}`, {
          targetUrl: target_url,
          jobId: result.jobId,
        });
      }

      res.status(202).json({
        success: true,
        message: "Website audit job queued successfully. Crawling in progress.",
        data: {
          jobId: result.jobId,
          targetUrl: target_url,
          status: result.status,
          websocket_event: "audit:progress",
        },
      });
    } catch (error) {
      next(error);
    }
  };

  /**
   * GET /api/v1/jobs/site-audit/:jobId
   */
  public getSiteAuditStatus = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const jobId = String(req.params.jobId);
      const job = await this.queueManager.getJobStatus(jobId);

      if (!job) {
        throw new HttpException(404, "Audit job not found.");
      }

      res.status(200).json({
        success: true,
        data: job,
      });
    } catch (error) {
      next(error);
    }
  };

  /**
   * POST /api/v1/jobs/rank-check
   */
  public enqueueRankCheck = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const workspaceId = (req as any).user?.workspace_id;
      const { domain, keywords, country = "us" } = req.body;

      if (!domain || !keywords || !Array.isArray(keywords) || keywords.length === 0) {
        throw new HttpException(400, "domain and an array of keywords are required");
      }

      const result = await this.queueManager.addRankCheckJob({
        workspaceId,
        domain,
        keywords: keywords.slice(0, 50),
        country,
      });

      if ((req as any).deductCredits) {
        await (req as any).deductCredits(`Tracked rankings for ${domain}`, {
          domain,
          keywordCount: keywords.length,
          jobId: result.jobId,
        });
      }

      res.status(202).json({
        success: true,
        message: "Rank tracking job queued successfully.",
        data: {
          jobId: result.jobId,
          domain,
          status: result.status,
          websocket_event: "rank:progress",
        },
      });
    } catch (error) {
      next(error);
    }
  };

  /**
   * GET /api/v1/jobs/rank-check/:jobId
   */
  public getRankCheckStatus = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const jobId = String(req.params.jobId);
      const job = await this.queueManager.getJobStatus(jobId);

      if (!job) {
        throw new HttpException(404, "Rank tracking job not found.");
      }

      res.status(200).json({
        success: true,
        data: job,
      });
    } catch (error) {
      next(error);
    }
  };
}

export default JobsController;
