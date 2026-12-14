"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
// src/routes/projects.routes.ts
const express_1 = require("express");
const projects_controllers_1 = __importDefault(require("../controllers/projects.controllers"));
const feature_middleware_1 = __importDefault(require("../middlewares/feature.middleware"));
const quota_middleware_1 = __importDefault(require("../middlewares/quota.middleware"));
const workspaceRole_middleware_1 = __importDefault(require("../middlewares/workspaceRole.middleware"));
const serviceAccess_middleware_1 = __importDefault(require("../middlewares/serviceAccess.middleware"));
const quotaGuard_middleware_1 = __importDefault(require("../middlewares/quotaGuard.middleware"));
class ProjectsRoute {
    constructor() {
        this.path = "/projects";
        this.router = (0, express_1.Router)();
        this.controller = new projects_controllers_1.default();
        this.initializeRoutes();
    }
    initializeRoutes() {
        // ── Global Feature Check ───────────────────────────────────────────
        this.router.use((0, feature_middleware_1.default)("SEO_PROJECTS"));
        this.router.use((0, serviceAccess_middleware_1.default)("SEO_PROJECTS"));
        // ── Project Management Endpoints ───────────────────────────────────
        this.router.post("/", (0, workspaceRole_middleware_1.default)(["owner", "admin", "member"]), (0, quotaGuard_middleware_1.default)("max_projects"), this.controller.createProject);
        this.router.get("/", (0, workspaceRole_middleware_1.default)(["owner", "admin", "member", "viewer"]), this.controller.getProjects);
        this.router.get("/:id", (0, workspaceRole_middleware_1.default)(["owner", "admin", "member", "viewer"]), this.controller.getProjectById);
        this.router.delete("/:id", (0, workspaceRole_middleware_1.default)(["owner", "admin"]), this.controller.deleteProject);
        // ── Keywords Tracking ──────────────────────────────────────────────
        this.router.post("/:id/keywords", (0, workspaceRole_middleware_1.default)(["owner", "admin", "member"]), (0, quotaGuard_middleware_1.default)("max_tracked_keywords", (req) => Array.isArray(req.body.keywords) ? req.body.keywords.length : 1), this.controller.addKeywords);
        this.router.delete("/:id/keywords/:keywordId", (0, workspaceRole_middleware_1.default)(["owner", "admin", "member"]), this.controller.deleteKeyword);
        // ── Settings & Customization ───────────────────────────────────────
        this.router.patch("/:id/settings", (0, workspaceRole_middleware_1.default)(["owner", "admin"]), this.controller.updateSettings);
        // ── Rank Refresh & Automation ──────────────────────────────────────
        this.router.post("/:id/rank-refresh", (0, workspaceRole_middleware_1.default)(["owner", "admin", "member"]), (0, serviceAccess_middleware_1.default)("SEO_RANK_TRACKER"), (0, quota_middleware_1.default)("SEO_RANK_TRACKER", "project_rank_refresh"), this.controller.refreshRankings);
        // ── Reports & Email Digest ─────────────────────────────────────────
        this.router.get("/:id/report", (0, workspaceRole_middleware_1.default)(["owner", "admin", "member", "viewer"]), this.controller.getReportData);
        this.router.post("/:id/digest-email", (0, workspaceRole_middleware_1.default)(["owner", "admin"]), (0, serviceAccess_middleware_1.default)("SCHEDULED_EMAIL_DIGEST"), this.controller.sendDigestEmail);
    }
}
exports.default = ProjectsRoute;
//# sourceMappingURL=projects.routes.js.map