"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireFeatureEntitlement = exports.requireTier = void 0;
const permission_service_1 = __importDefault(require("../services/permission.service"));
/**
 * Middleware to restrict access based on workspace subscription tier.
 * Super Admin bypasses tier restrictions.
 *
 * Responds with HTTP 402 and UPGRADE_REQUIRED payload when tier is insufficient.
 */
const requireTier = (minTier) => {
    return (req, res, next) => {
        const user = req.user;
        // Platform Super Admin bypasses tier gates
        if ((user === null || user === void 0 ? void 0 : user.role) === "super_admin") {
            return next();
        }
        const currentTier = (user === null || user === void 0 ? void 0 : user.plan_tier) || "free_starter";
        if (!permission_service_1.default.hasTierAccess(currentTier, minTier)) {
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
exports.requireTier = requireTier;
/**
 * Middleware to verify that the user's tier has a specific feature permission.
 */
const requireFeatureEntitlement = (featureCode) => {
    return (req, res, next) => {
        const user = req.user;
        if ((user === null || user === void 0 ? void 0 : user.role) === "super_admin") {
            return next();
        }
        const permissions = (user === null || user === void 0 ? void 0 : user.permissions) || [];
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
exports.requireFeatureEntitlement = requireFeatureEntitlement;
exports.default = exports.requireTier;
//# sourceMappingURL=tier.middleware.js.map