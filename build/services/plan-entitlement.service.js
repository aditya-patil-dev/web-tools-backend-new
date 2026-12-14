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
exports.PlanEntitlementService = void 0;
// src/services/plan-entitlement.service.ts
const index_schema_1 = __importStar(require("../database/index.schema"));
const cache_service_1 = __importDefault(require("./cache.service"));
class PlanEntitlementService {
    constructor() {
        this.cache = cache_service_1.default.getInstance();
    }
    /**
     * Resolve a plan's database ID and Code safely
     */
    async resolvePlan(planIdentifier) {
        const query = (0, index_schema_1.default)(index_schema_1.T.PLANS);
        if (typeof planIdentifier === "number" || !isNaN(Number(planIdentifier))) {
            query.where({ id: Number(planIdentifier) });
        }
        else {
            query.where({ code: String(planIdentifier) });
        }
        const plan = await query.select("id", "code").first();
        return plan ? { id: Number(plan.id), code: plan.code } : null;
    }
    // ──────────────────────────────────────────────────────────────────────────
    // 1. TOOL ACCESS & ENTITLEMENTS (RUNTIME CHECKS)
    // ──────────────────────────────────────────────────────────────────────────
    /**
     * Fetch all allowed tool slugs for a given plan code with caching
     */
    async getAllowedToolsForPlan(planCode) {
        const cacheKey = `plan_entitlements:tools:${planCode}`;
        const cached = await this.cache.get(cacheKey);
        if (cached)
            return cached;
        const rows = await (0, index_schema_1.default)(index_schema_1.T.PLAN_TOOLS)
            .join(index_schema_1.T.PLANS, `${index_schema_1.T.PLAN_TOOLS}.plan_id`, `${index_schema_1.T.PLANS}.id`)
            .join(index_schema_1.T.TOOLS, `${index_schema_1.T.PLAN_TOOLS}.tool_id`, `${index_schema_1.T.TOOLS}.id`)
            .where(`${index_schema_1.T.PLANS}.code`, planCode)
            .andWhere(`${index_schema_1.T.PLAN_TOOLS}.is_active`, true)
            .select(`${index_schema_1.T.TOOLS}.slug`);
        const slugs = rows.map((r) => r.slug);
        await this.cache.set(cacheKey, slugs, 3600); // 1 hour TTL
        return slugs;
    }
    /**
     * Check if a specific tool slug is allowed for a plan
     */
    async isToolAllowedForPlan(planCode, toolSlug) {
        const allowedSlugs = await this.getAllowedToolsForPlan(planCode);
        return allowedSlugs.includes(toolSlug);
    }
    // ──────────────────────────────────────────────────────────────────────────
    // 2. CORE SEO PLATFORM SERVICES GATING
    // ──────────────────────────────────────────────────────────────────────────
    /**
     * Fetch all enabled service flags for a plan code with caching
     */
    async getPlanServices(planCode) {
        const cacheKey = `plan_entitlements:services:${planCode}`;
        const cached = await this.cache.get(cacheKey);
        if (cached)
            return cached;
        const rows = await (0, index_schema_1.default)(index_schema_1.T.PLAN_SERVICES)
            .join(index_schema_1.T.PLANS, `${index_schema_1.T.PLAN_SERVICES}.plan_id`, `${index_schema_1.T.PLANS}.id`)
            .where(`${index_schema_1.T.PLANS}.code`, planCode)
            .select(`${index_schema_1.T.PLAN_SERVICES}.service_code`, `${index_schema_1.T.PLAN_SERVICES}.is_enabled`);
        const servicesMap = {};
        for (const r of rows) {
            servicesMap[r.service_code] = Boolean(r.is_enabled);
        }
        await this.cache.set(cacheKey, servicesMap, 3600);
        return servicesMap;
    }
    /**
     * Check if a specific core SEO service is enabled for a plan
     */
    async isServiceEnabled(planCode, serviceCode) {
        const services = await this.getPlanServices(planCode);
        return Boolean(services[serviceCode]);
    }
    // ──────────────────────────────────────────────────────────────────────────
    // 3. PLAN QUOTAS & CAPACITY LIMITS
    // ──────────────────────────────────────────────────────────────────────────
    /**
     * Fetch all quotas for a plan code with caching
     */
    async getPlanQuotas(planCode) {
        const cacheKey = `plan_entitlements:quotas:${planCode}`;
        const cached = await this.cache.get(cacheKey);
        if (cached)
            return cached;
        const rows = await (0, index_schema_1.default)(index_schema_1.T.PLAN_QUOTAS)
            .join(index_schema_1.T.PLANS, `${index_schema_1.T.PLAN_QUOTAS}.plan_id`, `${index_schema_1.T.PLANS}.id`)
            .where(`${index_schema_1.T.PLANS}.code`, planCode)
            .select(`${index_schema_1.T.PLAN_QUOTAS}.quota_key`, `${index_schema_1.T.PLAN_QUOTAS}.quota_value`);
        const quotasMap = {};
        for (const r of rows) {
            quotasMap[r.quota_key] = Number(r.quota_value);
        }
        await this.cache.set(cacheKey, quotasMap, 3600);
        return quotasMap;
    }
    /**
     * Get a specific quota value (e.g. 'max_projects', 'max_tracked_keywords')
     */
    async getPlanQuota(planCode, quotaKey, defaultValue = 0) {
        var _a;
        const quotas = await this.getPlanQuotas(planCode);
        return (_a = quotas[quotaKey]) !== null && _a !== void 0 ? _a : defaultValue;
    }
    // ──────────────────────────────────────────────────────────────────────────
    // 4. SUPER ADMIN PLAN MATRIX MANAGEMENT
    // ──────────────────────────────────────────────────────────────────────────
    /**
     * Full matrix view of all tools, services, and quotas for a plan
     */
    async getPlanMatrix(planIdentifier) {
        const plan = await this.resolvePlan(planIdentifier);
        if (!plan)
            throw new Error("Plan not found");
        const planRow = await (0, index_schema_1.default)(index_schema_1.T.PLANS).where({ id: plan.id }).first();
        const allTools = await (0, index_schema_1.default)(index_schema_1.T.TOOLS)
            .select("id", "title", "slug", "category_slug")
            .orderBy("sort_order", "asc")
            .orderBy("id", "asc");
        const assignedTools = await (0, index_schema_1.default)(index_schema_1.T.PLAN_TOOLS)
            .where({ plan_id: plan.id, is_active: true })
            .select("tool_id");
        const assignedSet = new Set(assignedTools.map((r) => Number(r.tool_id)));
        const toolsList = allTools.map((t) => ({
            id: Number(t.id),
            title: t.title,
            slug: t.slug,
            category_slug: t.category_slug,
            is_assigned: assignedSet.has(Number(t.id)),
        }));
        const services = await this.getPlanServices(plan.code);
        const quotas = await this.getPlanQuotas(plan.code);
        return {
            plan: {
                id: Number(planRow.id),
                code: planRow.code,
                name: planRow.name,
                price_amount: Number(planRow.price_amount),
                price_currency: planRow.price_currency,
                included_credits: Number(planRow.included_credits || 0),
                is_active: Boolean(planRow.is_active),
            },
            tools: toolsList,
            services,
            quotas,
        };
    }
    /**
     * Bulk update tool assignments for a plan
     */
    async updatePlanTools(planIdentifier, toolIds) {
        const plan = await this.resolvePlan(planIdentifier);
        if (!plan)
            throw new Error("Plan not found");
        await index_schema_1.default.transaction(async (trx) => {
            // 1. Remove current assignments
            await trx(index_schema_1.T.PLAN_TOOLS).where({ plan_id: plan.id }).delete();
            // 2. Insert new assignments
            if (toolIds.length > 0) {
                const rows = toolIds.map((toolId) => ({
                    plan_id: plan.id,
                    tool_id: toolId,
                    is_active: true,
                    created_at: index_schema_1.default.fn.now(),
                    updated_at: index_schema_1.default.fn.now(),
                }));
                await trx(index_schema_1.T.PLAN_TOOLS).insert(rows);
            }
        });
        await this.invalidatePlanCache(plan.code);
    }
    /**
     * Update core SEO services configuration for a plan
     */
    async updatePlanServices(planIdentifier, services) {
        const plan = await this.resolvePlan(planIdentifier);
        if (!plan)
            throw new Error("Plan not found");
        await index_schema_1.default.transaction(async (trx) => {
            for (const [serviceCode, isEnabled] of Object.entries(services)) {
                await trx(index_schema_1.T.PLAN_SERVICES)
                    .insert({
                    plan_id: plan.id,
                    service_code: serviceCode,
                    is_enabled: isEnabled,
                    updated_at: index_schema_1.default.fn.now(),
                })
                    .onConflict(["plan_id", "service_code"])
                    .merge(["is_enabled", "updated_at"]);
            }
        });
        await this.invalidatePlanCache(plan.code);
    }
    /**
     * Update numerical quotas for a plan
     */
    async updatePlanQuotas(planIdentifier, quotas) {
        const plan = await this.resolvePlan(planIdentifier);
        if (!plan)
            throw new Error("Plan not found");
        await index_schema_1.default.transaction(async (trx) => {
            for (const [quotaKey, quotaValue] of Object.entries(quotas)) {
                await trx(index_schema_1.T.PLAN_QUOTAS)
                    .insert({
                    plan_id: plan.id,
                    quota_key: quotaKey,
                    quota_value: quotaValue,
                    updated_at: index_schema_1.default.fn.now(),
                })
                    .onConflict(["plan_id", "quota_key"])
                    .merge(["quota_value", "updated_at"]);
            }
        });
        await this.invalidatePlanCache(plan.code);
    }
    /**
     * Check which plans have access to a specific tool ID
     */
    async getToolPlans(toolId) {
        const allPlans = await (0, index_schema_1.default)(index_schema_1.T.PLANS).select("id", "code", "name").where({ is_active: true });
        const assignedRows = await (0, index_schema_1.default)(index_schema_1.T.PLAN_TOOLS).where({ tool_id: toolId, is_active: true }).select("plan_id");
        const assignedSet = new Set(assignedRows.map((r) => Number(r.plan_id)));
        return allPlans.map((p) => ({
            plan_id: Number(p.id),
            plan_code: p.code,
            plan_name: p.name,
            is_assigned: assignedSet.has(Number(p.id)),
        }));
    }
    /**
     * Invalidate all cached data for a plan code
     */
    async invalidatePlanCache(planCode) {
        await this.cache.del(`plan_entitlements:tools:${planCode}`);
        await this.cache.del(`plan_entitlements:services:${planCode}`);
        await this.cache.del(`plan_entitlements:quotas:${planCode}`);
    }
}
exports.PlanEntitlementService = PlanEntitlementService;
exports.default = new PlanEntitlementService();
//# sourceMappingURL=plan-entitlement.service.js.map