// src/routes/jobs.routes.ts
import { Router } from "express";
import Route from "../interfaces/route.interface";
import JobsController from "../controllers/jobs.controllers";
import requireCredits from "../middlewares/quota.middleware";

class JobsRoute implements Route {
  public path = "/jobs";
  public router = Router();
  public jobsController = new JobsController();

  constructor() {
    this.initializeRoutes();
  }

  private initializeRoutes() {
    // ── Technical SEO Site Audit Queue ────────────────────────────────
    this.router.post(
      "/site-audit",
      requireCredits("SEO_TECHNICAL_AUDIT", "site_audit"),
      this.jobsController.enqueueSiteAudit
    );

    this.router.get(
      "/site-audit/:jobId",
      this.jobsController.getSiteAuditStatus
    );

    // ── SERP & Rank Tracking Queue ────────────────────────────────────
    this.router.post(
      "/rank-check",
      requireCredits("SEO_RANK_TRACKER", "rank_tracker"),
      this.jobsController.enqueueRankCheck
    );

    this.router.get(
      "/rank-check/:jobId",
      this.jobsController.getRankCheckStatus
    );
  }
}

export default JobsRoute;
