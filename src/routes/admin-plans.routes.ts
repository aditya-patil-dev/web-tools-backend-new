// src/routes/admin-plans.routes.ts
import { Router } from "express";
import Route from "../interfaces/route.interface";
import AdminPlansController from "../controllers/admin-plans.controllers";
import authMiddleware from "../middlewares/auth.middleware";
import requireRole from "../middlewares/role.middleware";

class AdminPlansRoute implements Route {
  public path = "/admin/plans";
  public router = Router();
  public controller = new AdminPlansController();

  constructor() {
    this.initializeRoutes();
  }

  private initializeRoutes() {
    // Only administrators and super administrators can manage plan entitlements
    this.router.use(authMiddleware);
    this.router.use(requireRole(["admin", "super_admin"]));

    // GET /api/v1/admin/plans - List all plans
    this.router.get(`/`, this.controller.getPlans);

    // POST /api/v1/admin/plans - Create a new plan (Super Admin only)
    this.router.post(`/`, requireRole(["super_admin"]), this.controller.createPlan);

    // GET /api/v1/admin/plans/tool/:toolId - Get plan assignments for a specific tool
    this.router.get(`/tool/:toolId`, this.controller.getToolPlans);

    // GET /api/v1/admin/plans/:id/matrix - Get full tool checklist, services & quotas
    this.router.get(`/:id/matrix`, this.controller.getPlanMatrix);

    // PUT /api/v1/admin/plans/:id/tools - Bulk update tools for plan (Super Admin)
    this.router.put(`/:id/tools`, requireRole(["super_admin"]), this.controller.updatePlanTools);

    // PUT /api/v1/admin/plans/:id/services - Update core SEO services for plan (Super Admin)
    this.router.put(`/:id/services`, requireRole(["super_admin"]), this.controller.updatePlanServices);

    // PUT /api/v1/admin/plans/:id/quotas - Update capacity quotas for plan (Super Admin)
    this.router.put(`/:id/quotas`, requireRole(["super_admin"]), this.controller.updatePlanQuotas);
  }
}

export default AdminPlansRoute;
