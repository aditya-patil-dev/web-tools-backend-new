// src/database/seo_projects.schema.ts
import DB from "./index.schema";

export const seedSeoProjectsTables = async () => {
  try {
    const projectsExists = await DB.schema.hasTable("seo_projects");
    if (!projectsExists) {
      console.log("Creating Table: seo_projects");
      await DB.schema.createTable("seo_projects", (table) => {
        table.bigIncrements("id").primary();
        table.bigInteger("workspace_id").unsigned().notNullable();
        table.string("domain_name", 255).notNullable();
        table.string("project_name", 255).notNullable();
        table.string("target_country", 10).defaultTo("us");
        table.integer("health_score").defaultTo(0);
        table.decimal("average_rank", 5, 2).nullable();
        table.integer("tracked_keywords_count").defaultTo(0);
        table.jsonb("settings_json").nullable();
        table.timestamp("last_crawled_at").nullable();
        table.timestamp("last_rank_checked_at").nullable();
        table.timestamp("created_at").defaultTo(DB.fn.now());
        table.timestamp("updated_at").defaultTo(DB.fn.now());

        table.index(["workspace_id"]);
        table.index(["domain_name"]);
      });
      console.log("Created Table: seo_projects");
    }

    const keywordsExists = await DB.schema.hasTable("seo_tracked_keywords");
    if (!keywordsExists) {
      console.log("Creating Table: seo_tracked_keywords");
      await DB.schema.createTable("seo_tracked_keywords", (table) => {
        table.bigIncrements("id").primary();
        table
          .bigInteger("project_id")
          .unsigned()
          .notNullable()
          .references("id")
          .inTable("seo_projects")
          .onDelete("CASCADE");
        table.string("keyword", 255).notNullable();
        table.string("target_url", 500).nullable();
        table.integer("latest_rank").nullable();
        table.integer("previous_rank").nullable();
        table.integer("change").defaultTo(0);
        table.jsonb("serp_features_json").nullable();
        table.timestamp("last_checked_at").nullable();
        table.timestamp("created_at").defaultTo(DB.fn.now());
        table.timestamp("updated_at").defaultTo(DB.fn.now());

        table.index(["project_id"]);
        table.index(["keyword"]);
      });
      console.log("Created Table: seo_tracked_keywords");
    }
  } catch (err) {
    console.error("Error creating SEO projects tables:", err);
  }
};
