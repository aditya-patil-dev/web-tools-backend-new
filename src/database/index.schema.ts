import knex from "knex";
import dotenv from "dotenv";

dotenv.config();

/**
 * NOTE:
 * - Keeping your style (single DB instance + schema files with seed()).
 * - Ensure your .env contains: DB_HOST, DB_USER, DB_PASSWORD, DB_NAME (or DB_DATABASE)
 */

const awsConf = {
  client: "pg",
  connection: process.env.DATABASE_URL
    ? {
        connectionString: process.env.DATABASE_URL,
        ssl: { rejectUnauthorized: false },
      }
    : {
        host: process.env.DB_HOST,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        database: process.env.DB_NAME || process.env.DB_DATABASE,
        port: Number(process.env.DB_PORT || 5432),
        ssl: process.env.DB_SSL === "true" ? { rejectUnauthorized: false } : false,
      },
  searchPath: ["public"],
};

const DB = knex(awsConf);
export default DB;

/**
 * Table Names (single source of truth)
 */
export const T = {
  USERS: "users",
  USER_TOKENS: "user_tokens",
  WORKSPACES: "workspaces",
  WORKSPACE_MEMBERS: "workspace_members",
  BILLING_ACCOUNTS: "billing_accounts",
  PLANS: "plans",
  SUBSCRIPTIONS: "subscriptions",
  CREDIT_LEDGER: "credit_ledger",
  USAGE_EVENTS: "usage_events",
  FILES: "files",
  TOOLS: "tools",
  TOOL_PAGES: "tool_pages",
  TOOLs_CATEGORY_PAGES: "tools_category_pages",
  SEO_STATIC_PAGES: "seo_static_pages",
  SEO_ROBOTS_RULES: "seo_robots_rules",
  PAGE_COMPONENTS: "page_components",
  TOOL_EVENTS: "tool_events",
  LEGAL_PAGES: "legal_pages",
  CONTACT_MESSAGES: "contact_messages",
  SITE_SETTINGS: "site_settings",
  TOOL_FEEDBACK: "tool_feedback",
  INVOICES: "invoices",
  USER_ACTIVITY_LOGS: "user_activity_logs",
  USER_BILLING_PROFILES: "user_billing_profiles",
  SEO_PROJECTS: "seo_projects",
  SEO_TRACKED_KEYWORDS: "seo_tracked_keywords",
  SEO_CACHE: "seo_cache",
  PENDING_SIGNUPS: "pending_signups",
  ROLES: "roles",
  PERMISSIONS: "permissions",
  ROLE_PERMISSIONS: "role_permissions",
  PLAN_TOOLS: "plan_tools",
  PLAN_SERVICES: "plan_services",
  PLAN_QUOTAS: "plan_quotas",
} as const;

/**
 * Creates the procedure that is then added as a trigger to every table.
 * Only needs to be run once on each postgres schema.
 */
export const createProcedure = async () => {
  await DB.raw(`
    CREATE OR REPLACE FUNCTION update_timestamp() RETURNS TRIGGER
    LANGUAGE plpgsql
    AS
    $$
    BEGIN
      NEW.updated_at = CURRENT_TIMESTAMP;
      RETURN NEW;
    END;
    $$;
  `);
};
