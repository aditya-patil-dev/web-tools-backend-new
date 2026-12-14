"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireCredits = void 0;
const HttpException_1 = __importDefault(require("../exceptions/HttpException"));
const credit_service_1 = __importDefault(require("../services/credit.service"));
const features_config_1 = require("../config/features.config");
const creditService = new credit_service_1.default();
/**
 * QuotaGuard Middleware:
 * Gating based on feature flag and workspace credit balance.
 */
const requireCredits = (costOrFeature, referenceType) => {
    return async (req, res, next) => {
        var _a, _b;
        try {
            let cost = 1;
            let featureName = "";
            if (typeof costOrFeature === "string") {
                featureName = costOrFeature;
                if (!(0, features_config_1.isFeatureEnabled)(costOrFeature)) {
                    return next(new HttpException_1.default(503, `Feature '${costOrFeature}' is currently disabled.`));
                }
                cost = (_b = (_a = features_config_1.FEATURES[costOrFeature]) === null || _a === void 0 ? void 0 : _a.creditCost) !== null && _b !== void 0 ? _b : 1;
            }
            else {
                cost = costOrFeature;
            }
            // If cost is 0, allow instantly
            if (cost <= 0) {
                return next();
            }
            const user = req.user;
            const workspaceId = user === null || user === void 0 ? void 0 : user.workspace_id;
            const userId = (user === null || user === void 0 ? void 0 : user.id) || ((user === null || user === void 0 ? void 0 : user.sub) ? Number(user.sub) : undefined);
            if (!workspaceId) {
                return next(new HttpException_1.default(401, "Authentication and workspace context required to use this tool."));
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
            req.deductCredits = async (description, metadata) => {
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
        }
        catch (err) {
            next(err);
        }
    };
};
exports.requireCredits = requireCredits;
exports.default = exports.requireCredits;
//# sourceMappingURL=quota.middleware.js.map