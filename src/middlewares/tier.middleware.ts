// src/middlewares/tier.middleware.ts
import { RequestHandler } from "express";
import permissionService from "../services/permission.service";

export type PlanTier = "free_starter" | "pro_monthly" | "agency_monthly";

/**
 * Middleware to restrict access based on workspace subscription tier.
 * Super Admin bypasses tier restrictions.
 *
 * Responds with HTTP 402 and UPGRADE_REQUIRED payload when tier is insufficient.
 */
export const requireTier = (minTier: PlanTier): RequestHandler => {
  return (req, res, next) => {
    const user = (req as any).user;

    // Platform Super Admin bypasses tier gates
    if (user?.role === "super_admin") {
      return next();
    }

    const currentTier = user?.plan_tier || "free_starter";

    if (!permissionService.hasTierAccess(currentTier, minTier)) {
      res.status(402).json({
        success: false,
        error: "UPGRADE_REQUIRED",
        message: `This feature requires a ${minTier.replace("_", " ").toUpperCase()} subscription.`,
        current_plan: currentTier,
        required_plan: minTier,
        upgrade_url: "/pricing",
      });
      return;
    }

    next();
  };
};

/**
 * Middleware to verify that the user's tier has a specific feature permission.
 */
export const requireFeatureEntitlement = (featureCode: string): RequestHandler => {
  return (req, res, next) => {
    const user = (req as any).user;

    if (user?.role === "super_admin") {
      return next();
    }

    const permissions: string[] = user?.permissions || [];

    if (!permissions.includes(featureCode)) {
      res.status(402).json({
        success: false,
        error: "FEATURE_LOCKED",
        message: `Your current plan does not include access to '${featureCode}'.`,
        feature: featureCode,
        upgrade_url: "/pricing",
      });
      return;
    }

    next();
  };
};

export default requireTier;
