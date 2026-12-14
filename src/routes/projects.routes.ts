// src/routes/projects.routes.ts
import { Router } from "express";
import Route from "../interfaces/route.interface";
import ProjectsController from "../controllers/projects.controllers";
import requireFeature from "../middlewares/feature.middleware";
import requireCredits from "../middlewares/quota.middleware";
import requireWorkspaceRole from "../middlewares/workspaceRole.middleware";
import requireServiceAccess from "../middlewares/serviceAccess.middleware";
import requireQuotaGuard from "../middlewares/quotaGuard.middleware";

class ProjectsRoute implements Route {
  public path = "/projects";
  public router = Router();
  public controller = new ProjectsController();

  constructor() {
    this.initializeRoutes();
  }

  private initializeRoutes() {
    // ── Global Feature Check ───────────────────────────────────────────
    this.router.use(requireFeature("SEO_PROJECTS"));
    this.router.use(requireServiceAccess("SEO_PROJECTS"));

    // ── Project Management Endpoints ───────────────────────────────────
    this.router.post(
      "/",
      requireWorkspaceRole(["owner", "admin", "member"]),
      requireQuotaGuard("max_projects"),
      this.controller.createProject
    );
    this.router.get(
      "/",
      requireWorkspaceRole(["owner", "admin", "member", "viewer"]),
      this.controller.getProjects
    );
    this.router.get(
      "/:id",
      requireWorkspaceRole(["owner", "admin", "member", "viewer"]),
      this.controller.getProjectById
    );
    this.router.delete(
      "/:id",
      requireWorkspaceRole(["owner", "admin"]),
      this.controller.deleteProject
    );

    // ── Keywords Tracking ──────────────────────────────────────────────
    this.router.post(
      "/:id/keywords",
      requireWorkspaceRole(["owner", "admin", "member"]),
      requireQuotaGuard("max_tracked_keywords", (req) =>
        Array.isArray(req.body.keywords) ? req.body.keywords.length : 1
      ),
      this.controller.addKeywords
    );
    this.router.delete(
      "/:id/keywords/:keywordId",
      requireWorkspaceRole(["owner", "admin", "member"]),
      this.controller.deleteKeyword
    );

    // ── Settings & Customization ───────────────────────────────────────
    this.router.patch(
      "/:id/settings",
      requireWorkspaceRole(["owner", "admin"]),
      this.controller.updateSettings
    );

    // ── Rank Refresh & Automation ──────────────────────────────────────
    this.router.post(
      "/:id/rank-refresh",
      requireWorkspaceRole(["owner", "admin", "member"]),
      requireServiceAccess("SEO_RANK_TRACKER"),
      requireCredits("SEO_RANK_TRACKER", "project_rank_refresh"),
      this.controller.refreshRankings
    );

    // ── Reports & Email Digest ─────────────────────────────────────────
    this.router.get(
      "/:id/report",
      requireWorkspaceRole(["owner", "admin", "member", "viewer"]),
      this.controller.getReportData
    );
    this.router.post(
      "/:id/digest-email",
      requireWorkspaceRole(["owner", "admin"]),
      requireServiceAccess("SCHEDULED_EMAIL_DIGEST"),
      this.controller.sendDigestEmail
    );
  }
}

export default ProjectsRoute;
