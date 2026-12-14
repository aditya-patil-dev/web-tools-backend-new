// src/middlewares/quotaGuard.middleware.ts
import { RequestHandler, Request, Response, NextFunction } from "express";
import planEntitlementService from "../services/plan-entitlement.service";
import DB, { T } from "../database/index.schema";

export type QuotaType = "max_projects" | "max_tracked_keywords" | "team_seats";

/**
 * Middleware to ensure workspace does not exceed plan numerical capacity limits.
 *
 * @param quotaKey Key in plan_quotas (e.g. 'max_projects', 'max_tracked_keywords')
 * @param getAdditionalUnits Optional function to calculate units requested in this call (e.g. adding 10 keywords)
 */
export const requireQuotaGuard = (
  quotaKey: QuotaType,
  getAdditionalUnits?: (req: Request) => number
): RequestHandler => {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = (req as any).user;

      if (user?.role === "super_admin") {
        return next();
      }

      const workspaceId = user?.workspace_id;
      if (!workspaceId) {
        return next();
      }

      const planCode = user?.plan_tier || "free_starter";
      const planLimit = await planEntitlementService.getPlanQuota(planCode, quotaKey, 1);

      // Resolve current usage based on quotaKey
      let currentUsage = 0;
      if (quotaKey === "max_projects") {
        const count = await DB(T.SEO_PROJECTS)
          .where({ workspace_id: workspaceId })
          .count("id as count")
          .first();
        currentUsage = Number(count?.count || 0);
      } else if (quotaKey === "max_tracked_keywords") {
        const count = await DB(T.SEO_TRACKED_KEYWORDS)
          .join(T.SEO_PROJECTS, `${T.SEO_TRACKED_KEYWORDS}.project_id`, `${T.SEO_PROJECTS}.id`)
          .where(`${T.SEO_PROJECTS}.workspace_id`, workspaceId)
          .count(`${T.SEO_TRACKED_KEYWORDS}.id as count`)
          .first();
        currentUsage = Number(count?.count || 0);
      } else if (quotaKey === "team_seats") {
        const count = await DB(T.WORKSPACE_MEMBERS)
          .where({ workspace_id: workspaceId, status: "active" })
          .count("id as count")
          .first();
        currentUsage = Number(count?.count || 0);
      }

      const additional = getAdditionalUnits ? getAdditionalUnits(req) : 1;

      if (currentUsage + additional > planLimit) {
        res.status(403).json({
          success: false,
          error: "QUOTA_EXCEEDED",
          message: `Your workspace has reached the limit of ${planLimit} for ${quotaKey.replace(/_/g, " ")}. Current usage: ${currentUsage}.`,
          quota_key: quotaKey,
          current_usage: currentUsage,
          limit: planLimit,
          upgrade_url: "/pricing",
        });
        return;
      }

      next();
    } catch (err) {
      next(err);
    }
  };
};

export default requireQuotaGuard;
