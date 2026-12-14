"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
// src/routes/jobs.routes.ts
const express_1 = require("express");
const jobs_controllers_1 = __importDefault(require("../controllers/jobs.controllers"));
const quota_middleware_1 = __importDefault(require("../middlewares/quota.middleware"));
class JobsRoute {
    constructor() {
        this.path = "/jobs";
        this.router = (0, express_1.Router)();
        this.jobsController = new jobs_controllers_1.default();
        this.initializeRoutes();
    }
    initializeRoutes() {
        // ── Technical SEO Site Audit Queue ────────────────────────────────
        this.router.post("/site-audit", (0, quota_middleware_1.default)("SEO_TECHNICAL_AUDIT", "site_audit"), this.jobsController.enqueueSiteAudit);
        this.router.get("/site-audit/:jobId", this.jobsController.getSiteAuditStatus);
        // ── SERP & Rank Tracking Queue ────────────────────────────────────
        this.router.post("/rank-check", (0, quota_middleware_1.default)("SEO_RANK_TRACKER", "rank_tracker"), this.jobsController.enqueueRankCheck);
        this.router.get("/rank-check/:jobId", this.jobsController.getRankCheckStatus);
    }
}
exports.default = JobsRoute;
//# sourceMappingURL=jobs.routes.js.map