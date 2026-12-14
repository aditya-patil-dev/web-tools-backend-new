import DB, { T } from "./index.schema";

export const seed = async (dropFirst = false) => {
  try {
    if (dropFirst) {
      console.log("Dropping Table:", T.USER_ACTIVITY_LOGS);
      await DB.schema.dropTableIfExists(T.USER_ACTIVITY_LOGS);
    }

    const exists = await DB.schema.hasTable(T.USER_ACTIVITY_LOGS);
    if (!exists) {
      await DB.schema.createTable(T.USER_ACTIVITY_LOGS, (table) => {
        table.bigIncrements("id").primary();

        table
          .bigInteger("user_id")
          .unsigned()
          .nullable()
          .references("id")
          .inTable(T.USERS)
          .onDelete("CASCADE");

        table
          .bigInteger("workspace_id")
          .unsigned()
          .nullable()
          .references("id")
          .inTable(T.WORKSPACES)
          .onDelete("CASCADE");

        table
          .string("activity_type", 60)
          .notNullable()
          .comment("KEYWORD_SEARCH, DOMAIN_AUDIT, SITE_CRAWL, RANK_CHECK, CONTENT_SCORE, PDF_EXPORT, LOGIN, PLAN_UPGRADE, etc.");

        table.string("target_query", 255).nullable().comment("Domain or keyword searched");
        table.string("description", 300).notNullable();
        table.integer("credits_used").defaultTo(0);

        table.string("ip_address", 45).nullable();
        table.string("user_agent", 300).nullable();
        table.integer("execution_time_ms").nullable();
        table.string("status", 30).defaultTo("success");

        table.jsonb("metadata_json").nullable();
        table.timestamp("created_at").defaultTo(DB.fn.now());

        table.index(["user_id"]);
        table.index(["workspace_id"]);
        table.index(["activity_type"]);
        table.index(["created_at"]);
      });

      console.log("Created Table:", T.USER_ACTIVITY_LOGS);
    }
  } catch (err) {
    console.error("user_activity_logs.schema error", err);
  }
};
