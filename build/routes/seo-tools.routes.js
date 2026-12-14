"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
// src/routes/seo-tools.routes.ts
const express_1 = require("express");
const seo_tools_controllers_1 = __importDefault(require("../controllers/seo-tools.controllers"));
const quota_middleware_1 = __importDefault(require("../middlewares/quota.middleware"));
const serviceAccess_middleware_1 = __importDefault(require("../middlewares/serviceAccess.middleware"));
class SeoToolsRoute {
    constructor() {
        this.path = "/seo-tools";
        this.router = (0, express_1.Router)();
        this.controller = new seo_tools_controllers_1.default();
        this.initializeRoutes();
    }
    initializeRoutes() {
        // ── Domain & Website Intelligence ─────────────────────────────────
        this.router.get("/domain-overview", (0, serviceAccess_middleware_1.default)("SEO_DOMAIN_OVERVIEW"), (0, quota_middleware_1.default)("SEO_DOMAIN_INTELLIGENCE", "domain_intelligence"), this.controller.getDomainOverview);
        // ── Content Intelligence & Real-Time Optimizer ────────────────────
        this.router.post("/content-analyze", (0, serviceAccess_middleware_1.default)("SEO_CONTENT_OPTIMIZER"), (0, quota_middleware_1.default)("SEO_CONTENT_INTELLIGENCE", "content_intelligence"), this.controller.analyzeContent);
    }
}
exports.default = SeoToolsRoute;
//# sourceMappingURL=seo-tools.routes.js.map