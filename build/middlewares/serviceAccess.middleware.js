"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireServiceAccess = void 0;
const plan_entitlement_service_1 = __importDefault(require("../services/plan-entitlement.service"));
/**
 * Middleware to restrict core SEO platform capabilities (e.g. SEO_RANK_TRACKER, WHITE_LABEL, PDF_EXPORT).
 * Super Admin bypasses all service gates.
 *
 * @param serviceCode Identifier matching plan_services table
 */
const requireServiceAccess = (serviceCode) => {
    return async (req, res, next) => {
        try {
            const user = req.user;
            if ((user === null || user === void 0 ? void 0 : user.role) === "super_admin") {
                return next();
            }
            const planCode = (user === null || user === void 0 ? void 0 : user.plan_tier) || "free_starter";
            const isEnabled = await plan_entitlement_service_1.default.isServiceEnabled(planCode, serviceCode);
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
        }
        catch (err) {
            next(err);
        }
    };
};
exports.requireServiceAccess = requireServiceAccess;
exports.default = exports.requireServiceAccess;
//# sourceMappingURL=serviceAccess.middleware.js.map