// src/controllers/admin-plans.controllers.ts
import { Request, Response, NextFunction } from "express";
import planEntitlementService from "../services/plan-entitlement.service";
import DB, { T } from "../database/index.schema";
import HttpException from "../exceptions/HttpException";

class AdminPlansController {
  /**
   * GET /admin/plans - List all plans with overview of assigned tools & services
   */
  public getPlans = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const plans = await DB(T.PLANS).select("*").orderBy("price_amount", "asc");

      const enriched = await Promise.all(
        plans.map(async (plan) => {
          const toolsCount = await DB(T.PLAN_TOOLS)
            .where({ plan_id: plan.id, is_active: true })
            .count("id as count")
            .first();

          const services = await planEntitlementService.getPlanServices(plan.code);
          const quotas = await planEntitlementService.getPlanQuotas(plan.code);

          return {
            id: Number(plan.id),
            code: plan.code,
            name: plan.name,
            description: plan.description,
            price_amount: Number(plan.price_amount),
            price_currency: plan.price_currency,
            billing_interval: plan.billing_interval,
            included_credits: Number(plan.included_credits || 0),
            is_active: Boolean(plan.is_active),
            assigned_tools_count: Number(toolsCount?.count || 0),
            services,
            quotas,
          };
        })
      );

      res.status(200).json({
        success: true,
        data: enriched,
      });
    } catch (err) {
      next(err);
    }
  };

  /**
   * GET /admin/plans/:id/matrix - Get detailed plan tool checklist, services, and quotas
   */
  public getPlanMatrix = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const rawId = req.params.id;
      const planId = Array.isArray(rawId) ? rawId[0] : String(rawId);
      const matrix = await planEntitlementService.getPlanMatrix(planId);
      res.status(200).json({
        success: true,
        data: matrix,
      });
    } catch (err) {
      next(err);
    }
  };

  /**
   * PUT /admin/plans/:id/tools - Bulk update tools assigned to plan
   */
  public updatePlanTools = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const planId = Number(req.params.id);
      const { tool_ids } = req.body;

      if (!Array.isArray(tool_ids)) {
        throw new HttpException(400, "tool_ids must be an array of tool IDs.");
      }

      await planEntitlementService.updatePlanTools(planId, tool_ids.map(Number));

      res.status(200).json({
        success: true,
        message: `Successfully updated tool assignments. Assigned ${tool_ids.length} tools.`,
        assigned_count: tool_ids.length,
      });
    } catch (err) {
      next(err);
    }
  };

  /**
   * PUT /admin/plans/:id/services - Update core SEO services for a plan
   */
  public updatePlanServices = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const planId = Number(req.params.id);
      const { services } = req.body;

      if (!services || typeof services !== "object") {
        throw new HttpException(400, "services must be an object with service_code keys.");
      }

      await planEntitlementService.updatePlanServices(planId, services);

      res.status(200).json({
        success: true,
        message: "Successfully updated plan services configuration.",
        services,
      });
    } catch (err) {
      next(err);
    }
  };

  /**
   * PUT /admin/plans/:id/quotas - Update capacity limits and quotas for a plan
   */
  public updatePlanQuotas = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const planId = Number(req.params.id);
      const { quotas } = req.body;

      if (!quotas || typeof quotas !== "object") {
        throw new HttpException(400, "quotas must be an object with numeric quota values.");
      }

      await planEntitlementService.updatePlanQuotas(planId, quotas);

      res.status(200).json({
        success: true,
        message: "Successfully updated plan capacity quotas.",
        quotas,
      });
    } catch (err) {
      next(err);
    }
  };

  /**
   * GET /admin/tools/:toolId/plans - Check which plans include a specific tool
   */
  public getToolPlans = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const toolId = Number(req.params.toolId);
      const plans = await planEntitlementService.getToolPlans(toolId);
      res.status(200).json({
        success: true,
        data: plans,
      });
    } catch (err) {
      next(err);
    }
  };

  /**
   * POST /admin/plans - Create a new plan from the admin panel
   */
  public createPlan = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const {
        code,
        name,
        description,
        price_amount,
        price_currency = "INR",
        billing_interval = "monthly",
        included_credits = 0,
      } = req.body;

      if (!code || !name) {
        throw new HttpException(400, "Plan code and name are required.");
      }

      const normalizedCode = String(code).toLowerCase().trim().replace(/\s+/g, "_");

      const existing = await DB(T.PLANS).where({ code: normalizedCode }).first();
      if (existing) {
        throw new HttpException(409, `A plan with code '${normalizedCode}' already exists.`);
      }

      const [newPlan] = await DB(T.PLANS)
        .insert({
          code: normalizedCode,
          plan_type: "subscription",
          name: name.trim(),
          description: description?.trim() || null,
          price_amount: Number(price_amount || 0),
          price_currency: price_currency.toUpperCase(),
          billing_interval,
          included_credits: Number(included_credits || 0),
          is_active: true,
          created_at: DB.fn.now(),
          updated_at: DB.fn.now(),
        })
        .returning("*");

      // Initialize default core services and quotas
      const defaultServices = [
        "SEO_PROJECTS",
        "SEO_KEYWORD_RESEARCH",
        "SEO_SITE_AUDIT",
        "SEO_DOMAIN_OVERVIEW",
        "SEO_CONTENT_OPTIMIZER",
        "SEO_RANK_TRACKER",
        "PDF_EXPORT",
      ];

      for (const service of defaultServices) {
        await DB(T.PLAN_SERVICES)
          .insert({
            plan_id: newPlan.id,
            service_code: service,
            is_enabled: true,
          })
          .onConflict(["plan_id", "service_code"])
          .ignore();
      }

      const defaultQuotas: Record<string, number> = {
        max_projects: 3,
        max_tracked_keywords: 100,
        max_crawl_pages: 500,
        daily_searches: 50,
        team_seats: 2,
      };

      for (const [k, v] of Object.entries(defaultQuotas)) {
        await DB(T.PLAN_QUOTAS)
          .insert({
            plan_id: newPlan.id,
            quota_key: k,
            quota_value: v,
          })
          .onConflict(["plan_id", "quota_key"])
          .ignore();
      }

      res.status(201).json({
        success: true,
        message: "Plan created successfully.",
        data: newPlan,
      });
    } catch (err) {
      next(err);
    }
  };
}

export default AdminPlansController;
