"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
// src/routes/admin-plans.routes.ts
const express_1 = require("express");
const admin_plans_controllers_1 = __importDefault(require("../controllers/admin-plans.controllers"));
const auth_middleware_1 = __importDefault(require("../middlewares/auth.middleware"));
const role_middleware_1 = __importDefault(require("../middlewares/role.middleware"));
class AdminPlansRoute {
    constructor() {
        this.path = "/admin/plans";
        this.router = (0, express_1.Router)();
        this.controller = new admin_plans_controllers_1.default();
        this.initializeRoutes();
    }
    initializeRoutes() {
        // Only administrators and super administrators can manage plan entitlements
        this.router.use(auth_middleware_1.default);
        this.router.use((0, role_middleware_1.default)(["admin", "super_admin"]));
        // GET /api/v1/admin/plans - List all plans
        this.router.get(`/`, this.controller.getPlans);
        // POST /api/v1/admin/plans - Create a new plan (Super Admin only)
        this.router.post(`/`, (0, role_middleware_1.default)(["super_admin"]), this.controller.createPlan);
        // GET /api/v1/admin/plans/tool/:toolId - Get plan assignments for a specific tool
        this.router.get(`/tool/:toolId`, this.controller.getToolPlans);
        // GET /api/v1/admin/plans/:id/matrix - Get full tool checklist, services & quotas
        this.router.get(`/:id/matrix`, this.controller.getPlanMatrix);
        // PUT /api/v1/admin/plans/:id/tools - Bulk update tools for plan (Super Admin)
        this.router.put(`/:id/tools`, (0, role_middleware_1.default)(["super_admin"]), this.controller.updatePlanTools);
        // PUT /api/v1/admin/plans/:id/services - Update core SEO services for plan (Super Admin)
        this.router.put(`/:id/services`, (0, role_middleware_1.default)(["super_admin"]), this.controller.updatePlanServices);
        // PUT /api/v1/admin/plans/:id/quotas - Update capacity quotas for plan (Super Admin)
        this.router.put(`/:id/quotas`, (0, role_middleware_1.default)(["super_admin"]), this.controller.updatePlanQuotas);
    }
}
exports.default = AdminPlansRoute;
//# sourceMappingURL=admin-plans.routes.js.map