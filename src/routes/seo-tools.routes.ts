// src/routes/seo-tools.routes.ts
import { Router } from "express";
import Route from "../interfaces/route.interface";
import SeoToolsController from "../controllers/seo-tools.controllers";
import requireCredits from "../middlewares/quota.middleware";
import requireServiceAccess from "../middlewares/serviceAccess.middleware";

class SeoToolsRoute implements Route {
  public path = "/seo-tools";
  public router = Router();
  public controller = new SeoToolsController();

  constructor() {
    this.initializeRoutes();
  }

  private initializeRoutes() {
    // ── Domain & Website Intelligence ─────────────────────────────────
    this.router.get(
      "/domain-overview",
      requireServiceAccess("SEO_DOMAIN_OVERVIEW"),
      requireCredits("SEO_DOMAIN_INTELLIGENCE", "domain_intelligence"),
      this.controller.getDomainOverview
    );

    // ── Content Intelligence & Real-Time Optimizer ────────────────────
    this.router.post(
      "/content-analyze",
      requireServiceAccess("SEO_CONTENT_OPTIMIZER"),
      requireCredits("SEO_CONTENT_INTELLIGENCE", "content_intelligence"),
      this.controller.analyzeContent
    );
  }
}

export default SeoToolsRoute;
