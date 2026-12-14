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
Object.defineProperty(exports, "__esModule", { value: true });
exports.ActivityService = void 0;
// src/services/activity.service.ts
const index_schema_1 = __importStar(require("../database/index.schema"));
class ActivityService {
    /**
     * Record a user or tool activity event asynchronously without blocking caller
     */
    async logActivity(params) {
        var _a, _b;
        try {
            await (0, index_schema_1.default)(index_schema_1.T.USER_ACTIVITY_LOGS).insert({
                user_id: params.userId || null,
                workspace_id: params.workspaceId || null,
                activity_type: params.activityType,
                target_query: params.targetQuery || null,
                description: params.description,
                credits_used: (_a = params.creditsUsed) !== null && _a !== void 0 ? _a : 0,
                ip_address: params.ipAddress || null,
                user_agent: params.userAgent ? params.userAgent.substring(0, 300) : null,
                execution_time_ms: (_b = params.executionTimeMs) !== null && _b !== void 0 ? _b : null,
                status: params.status || "success",
                metadata_json: params.metadataJson ? JSON.stringify(params.metadataJson) : null,
                created_at: index_schema_1.default.fn.now(),
            });
        }
        catch (err) {
            console.error("Failed to log activity event:", err);
            // Non-blocking catch so business logic never fails due to logging
        }
    }
    /**
     * Get paginated activity history for a workspace / user
     */
    async getActivities(workspaceId, options = {}) {
        const page = Math.max(1, Number(options.page || 1));
        const limit = Math.min(100, Math.max(1, Number(options.limit || 20)));
        const offset = (page - 1) * limit;
        let query = (0, index_schema_1.default)(index_schema_1.T.USER_ACTIVITY_LOGS).where({ workspace_id: workspaceId });
        if (options.userId) {
            query = query.andWhere({ user_id: options.userId });
        }
        if (options.activityType && options.activityType !== "ALL") {
            query = query.andWhere({ activity_type: options.activityType });
        }
        const countRes = await query.clone().count("id as total").first();
        const total = Number((countRes === null || countRes === void 0 ? void 0 : countRes.total) || 0);
        const items = await query
            .clone()
            .orderBy("created_at", "desc")
            .limit(limit)
            .offset(offset);
        return {
            items: items.map((item) => (Object.assign(Object.assign({}, item), { metadata_json: typeof item.metadata_json === "string"
                    ? JSON.parse(item.metadata_json)
                    : item.metadata_json }))),
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit),
            },
        };
    }
    /**
     * Get summary statistics of user activities
     */
    async getActivityStats(workspaceId) {
        const totalRes = await (0, index_schema_1.default)(index_schema_1.T.USER_ACTIVITY_LOGS)
            .where({ workspace_id: workspaceId })
            .count("id as total")
            .sum("credits_used as total_credits")
            .first();
        const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
        const recentRes = await (0, index_schema_1.default)(index_schema_1.T.USER_ACTIVITY_LOGS)
            .where({ workspace_id: workspaceId })
            .where("created_at", ">=", thirtyDaysAgo)
            .count("id as total")
            .first();
        return {
            totalActivities: Number((totalRes === null || totalRes === void 0 ? void 0 : totalRes.total) || 0),
            totalCreditsConsumed: Number((totalRes === null || totalRes === void 0 ? void 0 : totalRes.total_credits) || 0),
            recentActionCount: Number((recentRes === null || recentRes === void 0 ? void 0 : recentRes.total) || 0),
        };
    }
}
exports.ActivityService = ActivityService;
exports.default = ActivityService;
//# sourceMappingURL=activity.service.js.map