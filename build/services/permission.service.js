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
exports.PermissionService = exports.WORKSPACE_ROLE_PERMISSIONS = exports.TIER_ORDER = void 0;
// src/services/permission.service.ts
const index_schema_1 = __importStar(require("../database/index.schema"));
const cache_service_1 = __importDefault(require("./cache.service"));
exports.TIER_ORDER = {
    anonymous: 0,
    free_starter: 1,
    pro_monthly: 2,
    agency_monthly: 3,
};
exports.WORKSPACE_ROLE_PERMISSIONS = {
    owner: [
        "workspace:billing_manage",
        "workspace:members_manage",
        "workspace:projects_create",
        "workspace:projects_delete",
        "workspace:audits_run",
        "projects:view",
        "projects:edit",
        "projects:delete",
    ],
    admin: [
        "workspace:members_manage",
        "workspace:projects_create",
        "workspace:projects_delete",
        "workspace:audits_run",
        "projects:view",
        "projects:edit",
    ],
    member: [
        "workspace:projects_create",
        "workspace:audits_run",
        "projects:view",
        "projects:edit",
    ],
    viewer: [
        "projects:view",
    ],
};
class PermissionService {
    constructor() {
        this.cache = cache_service_1.default.getInstance();
    }
    /**
     * Fetch all permissions assigned to a given system role
     */
    async getRolePermissions(roleCode) {
        if (roleCode === "super_admin") {
            const all = await (0, index_schema_1.default)(index_schema_1.T.PERMISSIONS).select("code");
            return all.map((p) => p.code);
        }
        const cacheKey = `rbac:role_perms:${roleCode}`;
        const cached = await this.cache.get(cacheKey);
        if (cached)
            return cached;
        const rows = await (0, index_schema_1.default)(index_schema_1.T.ROLE_PERMISSIONS)
            .join(index_schema_1.T.ROLES, `${index_schema_1.T.ROLE_PERMISSIONS}.role_id`, `${index_schema_1.T.ROLES}.id`)
            .join(index_schema_1.T.PERMISSIONS, `${index_schema_1.T.ROLE_PERMISSIONS}.permission_id`, `${index_schema_1.T.PERMISSIONS}.id`)
            .where(`${index_schema_1.T.ROLES}.code`, roleCode)
            .select(`${index_schema_1.T.PERMISSIONS}.code`);
        const perms = rows.map((r) => r.code);
        await this.cache.set(cacheKey, perms, 3600); // 1 hour cache
        return perms;
    }
    /**
     * Resolve active subscription plan tier for a workspace
     */
    async getWorkspaceTier(workspaceId) {
        if (!workspaceId)
            return "free_starter";
        const cacheKey = `rbac:ws_tier:${workspaceId}`;
        const cached = await this.cache.get(cacheKey);
        if (cached)
            return cached;
        const sub = await (0, index_schema_1.default)(index_schema_1.T.SUBSCRIPTIONS)
            .where({ workspace_id: workspaceId })
            .whereIn("status", ["active", "trialing"])
            .orderBy("id", "desc")
            .first();
        const tier = (sub === null || sub === void 0 ? void 0 : sub.plan_code) || "free_starter";
        await this.cache.set(cacheKey, tier, 300); // 5 min TTL
        return tier;
    }
    /**
     * Get full combined permissions for a user given their system role and workspace role
     */
    async getUserCombinedPermissions(role, memberRole) {
        const rolePerms = await this.getRolePermissions(role);
        const wsPerms = memberRole ? exports.WORKSPACE_ROLE_PERMISSIONS[memberRole] || [] : [];
        return Array.from(new Set([...rolePerms, ...wsPerms]));
    }
    /**
     * Check if current tier meets or exceeds required minimum tier
     */
    hasTierAccess(currentTier, minTier) {
        var _a, _b;
        const currentLevel = (_a = exports.TIER_ORDER[currentTier]) !== null && _a !== void 0 ? _a : 1;
        const requiredLevel = (_b = exports.TIER_ORDER[minTier]) !== null && _b !== void 0 ? _b : 1;
        return currentLevel >= requiredLevel;
    }
    /**
     * Invalidate permissions cache (e.g. after role or permission updates)
     */
    async invalidateRoleCache(roleCode) {
        await this.cache.del(`rbac:role_perms:${roleCode}`);
    }
    /**
     * Invalidate workspace tier cache (e.g. after plan upgrade/downgrade)
     */
    async invalidateWorkspaceTierCache(workspaceId) {
        await this.cache.del(`rbac:ws_tier:${workspaceId}`);
    }
}
exports.PermissionService = PermissionService;
exports.default = new PermissionService();
//# sourceMappingURL=permission.service.js.map