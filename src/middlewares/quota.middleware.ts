// src/middlewares/quota.middleware.ts
import { RequestHandler, Request, Response, NextFunction } from "express";
import HttpException from "../exceptions/HttpException";
import CreditService from "../services/credit.service";
import { FeatureKey, FEATURES, isFeatureEnabled } from "../config/features.config";

const creditService = new CreditService();

/**
 * QuotaGuard Middleware:
 * Gating based on feature flag and workspace credit balance.
 */
export const requireCredits = (
  costOrFeature: number | FeatureKey,
  referenceType?: string
): RequestHandler => {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      let cost = 1;
      let featureName = "";

      if (typeof costOrFeature === "string") {
        featureName = costOrFeature;
        if (!isFeatureEnabled(costOrFeature)) {
          return next(
            new HttpException(
              503,
              `Feature '${costOrFeature}' is currently disabled.`
            )
          );
        }
        cost = FEATURES[costOrFeature]?.creditCost ?? 1;
      } else {
        cost = costOrFeature;
      }

      // If cost is 0, allow instantly
      if (cost <= 0) {
        return next();
      }

      const user = (req as any).user;
      const workspaceId = user?.workspace_id;
      const userId = user?.id || (user?.sub ? Number(user.sub) : undefined);

      if (!workspaceId) {
        return next(
          new HttpException(
            401,
            "Authentication and workspace context required to use this tool."
          )
        );
      }

      const currentBalance = await creditService.getBalance(workspaceId);

      if (currentBalance < cost) {
        res.status(402).json({
          success: false,
          error: "INSUFFICIENT_CREDITS",
          message: `Insufficient credits. This operation requires ${cost} credits, but your current balance is ${currentBalance}.`,
          required_credits: cost,
          current_credits: currentBalance,
          upgrade_url: "/pricing",
        });
        return;
      }

      // Inject helper on request object so the controller can execute deduction upon completion
      req.deductCredits = async (
        description: string,
        metadata?: Record<string, any>
      ) => {
        return await creditService.deductCredits({
          workspaceId,
          userId,
          amount: cost,
          referenceType: referenceType || featureName || "tool_usage",
          referenceId: req.path,
          description: description || `Used ${cost} credits for ${featureName || req.path}`,
          metadata,
        });
      };

      next();
    } catch (err) {
      next(err);
    }
  };
};

export default requireCredits;
