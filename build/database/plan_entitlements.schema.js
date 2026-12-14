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
exports.seed = exports.DEFAULT_QUOTAS = exports.DEFAULT_SERVICES = void 0;
// src/database/plan_entitlements.schema.ts
const index_schema_1 = __importStar(require("./index.schema"));
exports.DEFAULT_SERVICES = [
    "SEO_PROJECTS",
    "SEO_KEYWORD_RESEARCH",
    "SEO_SITE_AUDIT",
    "SEO_RANK_TRACKER",
    "SEO_DOMAIN_OVERVIEW",
    "SEO_CONTENT_OPTIMIZER",
    "PDF_EXPORT",
    "WHITE_LABEL",
    "COMPETITOR_AUDIT",
    "SCHEDULED_EMAIL_DIGEST",
    "API_ACCESS",
];
exports.DEFAULT_QUOTAS = [
    "max_projects",
    "max_tracked_keywords",
    "max_crawl_pages",
    "daily_searches",
    "team_seats",
];
const seed = async (dropFirst = false) => {
    try {
        if (dropFirst) {
            console.log("Dropping Plan Entitlement Tables...");
            await index_schema_1.default.schema.dropTableIfExists(index_schema_1.T.PLAN_QUOTAS);
            await index_schema_1.default.schema.dropTableIfExists(index_schema_1.T.PLAN_SERVICES);
            await index_schema_1.default.schema.dropTableIfExists(index_schema_1.T.PLAN_TOOLS);
            console.log("Dropped Plan Entitlement Tables.");
        }
        // 1. Table: plan_tools
        const planToolsExist = await index_schema_1.default.schema.hasTable(index_schema_1.T.PLAN_TOOLS);
        if (!planToolsExist) {
            console.log("Creating Table:", index_schema_1.T.PLAN_TOOLS);
            await index_schema_1.default.schema.createTable(index_schema_1.T.PLAN_TOOLS, (table) => {
                table.bigIncrements("id").primary();
                table
                    .bigInteger("plan_id")
                    .unsigned()
                    .notNullable()
                    .references("id")
                    .inTable(index_schema_1.T.PLANS)
                    .onDelete("CASCADE");
                table
                    .bigInteger("tool_id")
                    .unsigned()
                    .notNullable()
                    .references("id")
                    .inTable(index_schema_1.T.TOOLS)
                    .onDelete("CASCADE");
                table.integer("daily_limit").nullable();
                table.boolean("is_active").defaultTo(true);
                table.timestamp("created_at").defaultTo(index_schema_1.default.fn.now());
                table.timestamp("updated_at").defaultTo(index_schema_1.default.fn.now());
                table.unique(["plan_id", "tool_id"]);
                table.index(["plan_id"]);
                table.index(["tool_id"]);
            });
            console.log("Created Table:", index_schema_1.T.PLAN_TOOLS);
        }
        // 2. Table: plan_services
        const planServicesExist = await index_schema_1.default.schema.hasTable(index_schema_1.T.PLAN_SERVICES);
        if (!planServicesExist) {
            console.log("Creating Table:", index_schema_1.T.PLAN_SERVICES);
            await index_schema_1.default.schema.createTable(index_schema_1.T.PLAN_SERVICES, (table) => {
                table.bigIncrements("id").primary();
                table
                    .bigInteger("plan_id")
                    .unsigned()
                    .notNullable()
                    .references("id")
                    .inTable(index_schema_1.T.PLANS)
                    .onDelete("CASCADE");
                table.string("service_code", 80).notNullable();
                table.boolean("is_enabled").defaultTo(true);
                table.timestamp("created_at").defaultTo(index_schema_1.default.fn.now());
                table.timestamp("updated_at").defaultTo(index_schema_1.default.fn.now());
                table.unique(["plan_id", "service_code"]);
                table.index(["plan_id"]);
            });
            console.log("Created Table:", index_schema_1.T.PLAN_SERVICES);
        }
        // 3. Table: plan_quotas
        const planQuotasExist = await index_schema_1.default.schema.hasTable(index_schema_1.T.PLAN_QUOTAS);
        if (!planQuotasExist) {
            console.log("Creating Table:", index_schema_1.T.PLAN_QUOTAS);
            await index_schema_1.default.schema.createTable(index_schema_1.T.PLAN_QUOTAS, (table) => {
                table.bigIncrements("id").primary();
                table
                    .bigInteger("plan_id")
                    .unsigned()
                    .notNullable()
                    .references("id")
                    .inTable(index_schema_1.T.PLANS)
                    .onDelete("CASCADE");
                table.string("quota_key", 80).notNullable();
                table.integer("quota_value").notNullable();
                table.timestamp("created_at").defaultTo(index_schema_1.default.fn.now());
                table.timestamp("updated_at").defaultTo(index_schema_1.default.fn.now());
                table.unique(["plan_id", "quota_key"]);
                table.index(["plan_id"]);
            });
            console.log("Created Table:", index_schema_1.T.PLAN_QUOTAS);
        }
        // 4. Initial Seed for Plans
        const plans = await (0, index_schema_1.default)(index_schema_1.T.PLANS).select("id", "code");
        if (plans.length === 0) {
            console.log("No plans found in database. Skipping plan_tools seeding.");
            return;
        }
        const allTools = await (0, index_schema_1.default)(index_schema_1.T.TOOLS).select("id", "slug", "access_level").orderBy("id", "asc");
        for (const plan of plans) {
            // ── Tool assignments ──
            let toolsForPlan = [];
            if (plan.code === "free_starter") {
                // First 20 tools for starter
                toolsForPlan = allTools.slice(0, 20);
            }
            else if (plan.code === "pro_monthly") {
                // First 35 tools for pro
                toolsForPlan = allTools.slice(0, 35);
            }
            else {
                // All tools for agency/super pro
                toolsForPlan = allTools;
            }
            for (const t of toolsForPlan) {
                await (0, index_schema_1.default)(index_schema_1.T.PLAN_TOOLS)
                    .insert({
                    plan_id: plan.id,
                    tool_id: t.id,
                    is_active: true,
                })
                    .onConflict(["plan_id", "tool_id"])
                    .ignore();
            }
            // ── Core SEO Services assignments ──
            const isProOrAbove = plan.code === "pro_monthly" || plan.code === "agency_monthly";
            const isAgency = plan.code === "agency_monthly";
            const servicesConfig = {
                SEO_PROJECTS: true,
                SEO_KEYWORD_RESEARCH: true,
                SEO_SITE_AUDIT: true,
                SEO_DOMAIN_OVERVIEW: isProOrAbove,
                SEO_CONTENT_OPTIMIZER: isProOrAbove,
                SEO_RANK_TRACKER: isProOrAbove,
                COMPETITOR_AUDIT: isProOrAbove,
                PDF_EXPORT: isProOrAbove,
                WHITE_LABEL: isAgency,
                SCHEDULED_EMAIL_DIGEST: isAgency,
                API_ACCESS: isAgency,
            };
            for (const [serviceCode, isEnabled] of Object.entries(servicesConfig)) {
                await (0, index_schema_1.default)(index_schema_1.T.PLAN_SERVICES)
                    .insert({
                    plan_id: plan.id,
                    service_code: serviceCode,
                    is_enabled: isEnabled,
                })
                    .onConflict(["plan_id", "service_code"])
                    .ignore();
            }
            // ── Plan Quotas ──
            const quotasConfig = isAgency
                ? {
                    max_projects: 25,
                    max_tracked_keywords: 2000,
                    max_crawl_pages: 25000,
                    daily_searches: 1000,
                    team_seats: 10,
                }
                : isProOrAbove
                    ? {
                        max_projects: 5,
                        max_tracked_keywords: 250,
                        max_crawl_pages: 1000,
                        daily_searches: 150,
                        team_seats: 3,
                    }
                    : {
                        max_projects: 1,
                        max_tracked_keywords: 10,
                        max_crawl_pages: 50,
                        daily_searches: 5,
                        team_seats: 1,
                    };
            for (const [quotaKey, quotaValue] of Object.entries(quotasConfig)) {
                await (0, index_schema_1.default)(index_schema_1.T.PLAN_QUOTAS)
                    .insert({
                    plan_id: plan.id,
                    quota_key: quotaKey,
                    quota_value: quotaValue,
                })
                    .onConflict(["plan_id", "quota_key"])
                    .ignore();
            }
        }
        console.log("Plan Entitlements, Tools, Services & Quotas seeded successfully!");
    }
    catch (err) {
        console.error("plan_entitlements.schema error:", err);
    }
};
exports.seed = seed;
//# sourceMappingURL=plan_entitlements.schema.js.map