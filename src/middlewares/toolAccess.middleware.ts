// src/middlewares/toolAccess.middleware.ts
import { RequestHandler, Request, Response, NextFunction } from "express";
import planEntitlementService from "../services/plan-entitlement.service";

/**
 * Middleware to restrict standalone utility tool usage based on the workspace's plan entitlements.
 * Super Admin bypasses all tool plan checks.
 *
 * @param explicitSlug Optional explicit tool slug; if omitted, automatically parsed from req.params.slug or URL.
 */
export const requireToolAccess = (explicitSlug?: string): RequestHandler => {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = (req as any).user;

      // Platform Super Admin has master access to all tools
      if (user?.role === "super_admin") {
        return next();
      }

      // Determine tool slug
      let slug = explicitSlug;
      if (!slug) {
        if (req.params?.slug) {
          slug = Array.isArray(req.params.slug) ? req.params.slug[0] : req.params.slug;
        } else {
          // Extract last path segment (e.g. /tools/speed-test -> speed-test)
          const segments = req.path.split("/").filter(Boolean);
          slug = segments[segments.length - 1];
        }
      }

      if (!slug) {
        return next();
      }

      const planCode = user?.plan_tier || "free_starter";

      const isAllowed = await planEntitlementService.isToolAllowedForPlan(planCode, slug);

      if (!isAllowed) {
        res.status(402).json({
          success: false,
          error: "TOOL_NOT_IN_PLAN",
          message: `The '${slug}' tool is not included in your current plan (${planCode}).`,
          tool: slug,
          current_plan: planCode,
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

export default requireToolAccess;
