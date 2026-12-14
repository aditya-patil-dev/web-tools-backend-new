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
const plan_entitlement_service_1 = __importDefault(require("../services/plan-entitlement.service"));
const index_schema_1 = __importStar(require("../database/index.schema"));
const HttpException_1 = __importDefault(require("../exceptions/HttpException"));
class AdminPlansController {
    constructor() {
        /**
         * GET /admin/plans - List all plans with overview of assigned tools & services
         */
        this.getPlans = async (req, res, next) => {
            try {
                const plans = await (0, index_schema_1.default)(index_schema_1.T.PLANS).select("*").orderBy("price_amount", "asc");
                const enriched = await Promise.all(plans.map(async (plan) => {
                    const toolsCount = await (0, index_schema_1.default)(index_schema_1.T.PLAN_TOOLS)
                        .where({ plan_id: plan.id, is_active: true })
                        .count("id as count")
                        .first();
                    const services = await plan_entitlement_service_1.default.getPlanServices(plan.code);
                    const quotas = await plan_entitlement_service_1.default.getPlanQuotas(plan.code);
                    return {
                        id: Number(plan.id),
                        code: plan.code,
                        name: plan.name,
                        description: plan.description,
                        price_amount: Number(plan.price_amount),
                        price_currency: plan.price_currency,
                        billing_interval: plan.billing_interval,
                        included_credits: Number(plan.included_credits || 0),
                        is_active: Boolean(plan.is_active),
                        assigned_tools_count: Number((toolsCount === null || toolsCount === void 0 ? void 0 : toolsCount.count) || 0),
                        services,
                        quotas,
                    };
                }));
                res.status(200).json({
                    success: true,
                    data: enriched,
                });
            }
            catch (err) {
                next(err);
            }
        };
        /**
         * GET /admin/plans/:id/matrix - Get detailed plan tool checklist, services, and quotas
         */
        this.getPlanMatrix = async (req, res, next) => {
            try {
                const rawId = req.params.id;
                const planId = Array.isArray(rawId) ? rawId[0] : String(rawId);
                const matrix = await plan_entitlement_service_1.default.getPlanMatrix(planId);
                res.status(200).json({
                    success: true,
                    data: matrix,
                });
            }
            catch (err) {
                next(err);
            }
        };
        /**
         * PUT /admin/plans/:id/tools - Bulk update tools assigned to plan
         */
        this.updatePlanTools = async (req, res, next) => {
            try {
                const planId = Number(req.params.id);
                const { tool_ids } = req.body;
                if (!Array.isArray(tool_ids)) {
                    throw new HttpException_1.default(400, "tool_ids must be an array of tool IDs.");
                }
                await plan_entitlement_service_1.default.updatePlanTools(planId, tool_ids.map(Number));
                res.status(200).json({
                    success: true,
                    message: `Successfully updated tool assignments. Assigned ${tool_ids.length} tools.`,
                    assigned_count: tool_ids.length,
                });
            }
            catch (err) {
                next(err);
            }
        };
        /**
         * PUT /admin/plans/:id/services - Update core SEO services for a plan
         */
        this.updatePlanServices = async (req, res, next) => {
            try {
                const planId = Number(req.params.id);
                const { services } = req.body;
                if (!services || typeof services !== "object") {
                    throw new HttpException_1.default(400, "services must be an object with service_code keys.");
                }
                await plan_entitlement_service_1.default.updatePlanServices(planId, services);
                res.status(200).json({
                    success: true,
                    message: "Successfully updated plan services configuration.",
                    services,
                });
            }
            catch (err) {
                next(err);
            }
        };
        /**
         * PUT /admin/plans/:id/quotas - Update capacity limits and quotas for a plan
         */
        this.updatePlanQuotas = async (req, res, next) => {
            try {
                const planId = Number(req.params.id);
                const { quotas } = req.body;
                if (!quotas || typeof quotas !== "object") {
                    throw new HttpException_1.default(400, "quotas must be an object with numeric quota values.");
                }
                await plan_entitlement_service_1.default.updatePlanQuotas(planId, quotas);
                res.status(200).json({
                    success: true,
                    message: "Successfully updated plan capacity quotas.",
                    quotas,
                });
            }
            catch (err) {
                next(err);
            }
        };
        /**
         * GET /admin/tools/:toolId/plans - Check which plans include a specific tool
         */
        this.getToolPlans = async (req, res, next) => {
            try {
                const toolId = Number(req.params.toolId);
                const plans = await plan_entitlement_service_1.default.getToolPlans(toolId);
                res.status(200).json({
                    success: true,
                    data: plans,
                });
            }
            catch (err) {
                next(err);
            }
        };
        /**
         * POST /admin/plans - Create a new plan from the admin panel
         */
        this.createPlan = async (req, res, next) => {
            try {
                const { code, name, description, price_amount, price_currency = "INR", billing_interval = "monthly", included_credits = 0, } = req.body;
                if (!code || !name) {
                    throw new HttpException_1.default(400, "Plan code and name are required.");
                }
                const normalizedCode = String(code).toLowerCase().trim().replace(/\s+/g, "_");
                const existing = await (0, index_schema_1.default)(index_schema_1.T.PLANS).where({ code: normalizedCode }).first();
                if (existing) {
                    throw new HttpException_1.default(409, `A plan with code '${normalizedCode}' already exists.`);
                }
                const [newPlan] = await (0, index_schema_1.default)(index_schema_1.T.PLANS)
                    .insert({
                    code: normalizedCode,
                    plan_type: "subscription",
                    name: name.trim(),
                    description: (description === null || description === void 0 ? void 0 : description.trim()) || null,
                    price_amount: Number(price_amount || 0),
                    price_currency: price_currency.toUpperCase(),
                    billing_interval,
                    included_credits: Number(included_credits || 0),
                    is_active: true,
                    created_at: index_schema_1.default.fn.now(),
                    updated_at: index_schema_1.default.fn.now(),
                })
                    .returning("*");
                // Initialize default core services and quotas
                const defaultServices = [
                    "SEO_PROJECTS",
                    "SEO_KEYWORD_RESEARCH",
                    "SEO_SITE_AUDIT",
                    "SEO_DOMAIN_OVERVIEW",
                    "SEO_CONTENT_OPTIMIZER",
                    "SEO_RANK_TRACKER",
                    "PDF_EXPORT",
                ];
                for (const service of defaultServices) {
                    await (0, index_schema_1.default)(index_schema_1.T.PLAN_SERVICES)
                        .insert({
                        plan_id: newPlan.id,
                        service_code: service,
                        is_enabled: true,
                    })
                        .onConflict(["plan_id", "service_code"])
                        .ignore();
                }
                const defaultQuotas = {
                    max_projects: 3,
                    max_tracked_keywords: 100,
                    max_crawl_pages: 500,
                    daily_searches: 50,
                    team_seats: 2,
                };
                for (const [k, v] of Object.entries(defaultQuotas)) {
                    await (0, index_schema_1.default)(index_schema_1.T.PLAN_QUOTAS)
                        .insert({
                        plan_id: newPlan.id,
                        quota_key: k,
                        quota_value: v,
                    })
                        .onConflict(["plan_id", "quota_key"])
                        .ignore();
                }
                res.status(201).json({
                    success: true,
                    message: "Plan created successfully.",
                    data: newPlan,
                });
            }
            catch (err) {
                next(err);
            }
        };
    }
}
exports.default = AdminPlansController;
//# sourceMappingURL=admin-plans.controllers.js.map