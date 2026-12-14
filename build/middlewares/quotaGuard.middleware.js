"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireQuotaGuard = void 0;
const plan_entitlement_service_1 = __importDefault(require("../services/plan-entitlement.service"));
const index_schema_1 = __importStar(require("../database/index.schema"));
/**
 * Middleware to ensure workspace does not exceed plan numerical capacity limits.
 *
 * @param quotaKey Key in plan_quotas (e.g. 'max_projects', 'max_tracked_keywords')
 * @param getAdditionalUnits Optional function to calculate units requested in this call (e.g. adding 10 keywords)
 */
const requireQuotaGuard = (quotaKey, getAdditionalUnits) => {
    return async (req, res, next) => {
        try {
            const user = req.user;
            if ((user === null || user === void 0 ? void 0 : user.role) === "super_admin") {
                return next();
            }
            const workspaceId = user === null || user === void 0 ? void 0 : user.workspace_id;
            if (!workspaceId) {
                return next();
            }
            const planCode = (user === null || user === void 0 ? void 0 : user.plan_tier) || "free_starter";
            const planLimit = await plan_entitlement_service_1.default.getPlanQuota(planCode, quotaKey, 1);
            // Resolve current usage based on quotaKey
            let currentUsage = 0;
            if (quotaKey === "max_projects") {
                const count = await (0, index_schema_1.default)(index_schema_1.T.SEO_PROJECTS)
                    .where({ workspace_id: workspaceId })
                    .count("id as count")
                    .first();
                currentUsage = Number((count === null || count === void 0 ? void 0 : count.count) || 0);
            }
            else if (quotaKey === "max_tracked_keywords") {
                const count = await (0, index_schema_1.default)(index_schema_1.T.SEO_TRACKED_KEYWORDS)
                    .join(index_schema_1.T.SEO_PROJECTS, `${index_schema_1.T.SEO_TRACKED_KEYWORDS}.project_id`, `${index_schema_1.T.SEO_PROJECTS}.id`)
                    .where(`${index_schema_1.T.SEO_PROJECTS}.workspace_id`, workspaceId)
                    .count(`${index_schema_1.T.SEO_TRACKED_KEYWORDS}.id as count`)
                    .first();
                currentUsage = Number((count === null || count === void 0 ? void 0 : count.count) || 0);
            }
            else if (quotaKey === "team_seats") {
                const count = await (0, index_schema_1.default)(index_schema_1.T.WORKSPACE_MEMBERS)
                    .where({ workspace_id: workspaceId, status: "active" })
                    .count("id as count")
                    .first();
                currentUsage = Number((count === null || count === void 0 ? void 0 : count.count) || 0);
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
        }
        catch (err) {
            next(err);
        }
    };
};
exports.requireQuotaGuard = requireQuotaGuard;
exports.default = exports.requireQuotaGuard;
//# sourceMappingURL=quotaGuard.middleware.js.map