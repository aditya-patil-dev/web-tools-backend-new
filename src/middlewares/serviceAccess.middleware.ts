// src/middlewares/serviceAccess.middleware.ts
import { RequestHandler, Request, Response, NextFunction } from "express";
import planEntitlementService from "../services/plan-entitlement.service";

/**
 * Middleware to restrict core SEO platform capabilities (e.g. SEO_RANK_TRACKER, WHITE_LABEL, PDF_EXPORT).
 * Super Admin bypasses all service gates.
 *
 * @param serviceCode Identifier matching plan_services table
 */
export const requireServiceAccess = (serviceCode: string): RequestHandler => {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = (req as any).user;

      if (user?.role === "super_admin") {
        return next();
      }

      const planCode = user?.plan_tier || "free_starter";

      const isEnabled = await planEntitlementService.isServiceEnabled(planCode, serviceCode);

      if (!isEnabled) {
        res.status(402).json({
          success: false,
          error: "SERVICE_NOT_IN_PLAN",
          message: `The '${serviceCode.replace(/_/g, " ")}' capability is not included in your current subscription plan.`,
          service: serviceCode,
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

export default requireServiceAccess;
