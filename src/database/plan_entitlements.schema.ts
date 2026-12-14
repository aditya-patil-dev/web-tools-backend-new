// src/database/plan_entitlements.schema.ts
import DB, { T } from "./index.schema";

export const DEFAULT_SERVICES = [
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
] as const;

export const DEFAULT_QUOTAS = [
  "max_projects",
  "max_tracked_keywords",
  "max_crawl_pages",
  "daily_searches",
  "team_seats",
] as const;

export const seed = async (dropFirst = false) => {
  try {
    if (dropFirst) {
      console.log("Dropping Plan Entitlement Tables...");
      await DB.schema.dropTableIfExists(T.PLAN_QUOTAS);
      await DB.schema.dropTableIfExists(T.PLAN_SERVICES);
      await DB.schema.dropTableIfExists(T.PLAN_TOOLS);
      console.log("Dropped Plan Entitlement Tables.");
    }

    // 1. Table: plan_tools
    const planToolsExist = await DB.schema.hasTable(T.PLAN_TOOLS);
    if (!planToolsExist) {
      console.log("Creating Table:", T.PLAN_TOOLS);
      await DB.schema.createTable(T.PLAN_TOOLS, (table) => {
        table.bigIncrements("id").primary();
        table
          .bigInteger("plan_id")
          .unsigned()
          .notNullable()
          .references("id")
          .inTable(T.PLANS)
          .onDelete("CASCADE");
        table
          .bigInteger("tool_id")
          .unsigned()
          .notNullable()
          .references("id")
          .inTable(T.TOOLS)
          .onDelete("CASCADE");
        table.integer("daily_limit").nullable();
        table.boolean("is_active").defaultTo(true);
        table.timestamp("created_at").defaultTo(DB.fn.now());
        table.timestamp("updated_at").defaultTo(DB.fn.now());

        table.unique(["plan_id", "tool_id"]);
        table.index(["plan_id"]);
        table.index(["tool_id"]);
      });
      console.log("Created Table:", T.PLAN_TOOLS);
    }

    // 2. Table: plan_services
    const planServicesExist = await DB.schema.hasTable(T.PLAN_SERVICES);
    if (!planServicesExist) {
      console.log("Creating Table:", T.PLAN_SERVICES);
      await DB.schema.createTable(T.PLAN_SERVICES, (table) => {
        table.bigIncrements("id").primary();
        table
          .bigInteger("plan_id")
          .unsigned()
          .notNullable()
          .references("id")
          .inTable(T.PLANS)
          .onDelete("CASCADE");
        table.string("service_code", 80).notNullable();
        table.boolean("is_enabled").defaultTo(true);
        table.timestamp("created_at").defaultTo(DB.fn.now());
        table.timestamp("updated_at").defaultTo(DB.fn.now());

        table.unique(["plan_id", "service_code"]);
        table.index(["plan_id"]);
      });
      console.log("Created Table:", T.PLAN_SERVICES);
    }

    // 3. Table: plan_quotas
    const planQuotasExist = await DB.schema.hasTable(T.PLAN_QUOTAS);
    if (!planQuotasExist) {
      console.log("Creating Table:", T.PLAN_QUOTAS);
      await DB.schema.createTable(T.PLAN_QUOTAS, (table) => {
        table.bigIncrements("id").primary();
        table
          .bigInteger("plan_id")
          .unsigned()
          .notNullable()
          .references("id")
          .inTable(T.PLANS)
          .onDelete("CASCADE");
        table.string("quota_key", 80).notNullable();
        table.integer("quota_value").notNullable();
        table.timestamp("created_at").defaultTo(DB.fn.now());
        table.timestamp("updated_at").defaultTo(DB.fn.now());

        table.unique(["plan_id", "quota_key"]);
        table.index(["plan_id"]);
      });
      console.log("Created Table:", T.PLAN_QUOTAS);
    }

    // 4. Initial Seed for Plans
    const plans = await DB(T.PLANS).select("id", "code");
    if (plans.length === 0) {
      console.log("No plans found in database. Skipping plan_tools seeding.");
      return;
    }

    const allTools = await DB(T.TOOLS).select("id", "slug", "access_level").orderBy("id", "asc");

    for (const plan of plans) {
      // ── Tool assignments ──
      let toolsForPlan: typeof allTools = [];
      if (plan.code === "free_starter") {
        // First 20 tools for starter
        toolsForPlan = allTools.slice(0, 20);
      } else if (plan.code === "pro_monthly") {
        // First 35 tools for pro
        toolsForPlan = allTools.slice(0, 35);
      } else {
        // All tools for agency/super pro
        toolsForPlan = allTools;
      }

      for (const t of toolsForPlan) {
        await DB(T.PLAN_TOOLS)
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

      const servicesConfig: Record<string, boolean> = {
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
        await DB(T.PLAN_SERVICES)
          .insert({
            plan_id: plan.id,
            service_code: serviceCode,
            is_enabled: isEnabled,
          })
          .onConflict(["plan_id", "service_code"])
          .ignore();
      }

      // ── Plan Quotas ──
      const quotasConfig: Record<string, number> = isAgency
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
        await DB(T.PLAN_QUOTAS)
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
  } catch (err) {
    console.error("plan_entitlements.schema error:", err);
  }
};
