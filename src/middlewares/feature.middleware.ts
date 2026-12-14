// src/middlewares/feature.middleware.ts
import { RequestHandler } from "express";
import HttpException from "../exceptions/HttpException";
import { FeatureKey, isFeatureEnabled } from "../config/features.config";

/**
 * Middleware to protect routes that belong to a specific feature flag.
 * If the feature is disabled in features.config.ts, responds with 503 Service Unavailable.
 */
export const requireFeature = (featureKey: FeatureKey): RequestHandler => {
  return (_req, _res, next) => {
    if (!isFeatureEnabled(featureKey)) {
      return next(
        new HttpException(
          503,
          `The '${featureKey}' feature is currently unavailable or disabled by administrator.`
        )
      );
    }
    next();
  };
};

export default requireFeature;
