"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.seedSeoCacheTable = void 0;
// src/database/seo_cache.schema.ts
const index_schema_1 = __importDefault(require("./index.schema"));
const seedSeoCacheTable = async () => {
    try {
        const exists = await index_schema_1.default.schema.hasTable("seo_keyword_cache");
        if (!exists) {
            console.log("Creating Table: seo_keyword_cache");
            await index_schema_1.default.schema.createTable("seo_keyword_cache", (table) => {
                table.bigIncrements("id").primary();
                table.string("keyword", 255).notNullable();
                table.string("country", 10).defaultTo("us");
                table.integer("search_volume").nullable();
                table.decimal("cpc", 8, 2).nullable();
                table.integer("difficulty").nullable();
                table.decimal("competition", 5, 2).nullable();
                table.string("competition_level", 20).nullable();
                table.jsonb("monthly_searches_json").nullable();
                table.timestamp("created_at").defaultTo(index_schema_1.default.fn.now());
                table.timestamp("expires_at").notNullable();
                table.unique(["keyword", "country"]);
                table.index(["keyword"]);
                table.index(["expires_at"]);
            });
            console.log("Created Table: seo_keyword_cache");
        }
        const auditsExists = await index_schema_1.default.schema.hasTable("seo_audit_reports");
        if (!auditsExists) {
            console.log("Creating Table: seo_audit_reports");
            await index_schema_1.default.schema.createTable("seo_audit_reports", (table) => {
                table.bigIncrements("id").primary();
                table.string("job_id", 100).notNullable().unique();
                table.bigInteger("workspace_id").unsigned().nullable();
                table.string("target_url", 500).notNullable();
                table.string("status", 30).defaultTo("queued"); // queued, crawling, completed, failed
                table.integer("health_score").defaultTo(0);
                table.integer("pages_crawled").defaultTo(0);
                table.integer("total_issues").defaultTo(0);
                table.jsonb("issues_breakdown_json").nullable();
                table.jsonb("pages_data_json").nullable();
                table.timestamp("created_at").defaultTo(index_schema_1.default.fn.now());
                table.timestamp("updated_at").defaultTo(index_schema_1.default.fn.now());
                table.index(["workspace_id"]);
                table.index(["job_id"]);
            });
            console.log("Created Table: seo_audit_reports");
        }
    }
    catch (err) {
        console.error("Error creating SEO cache/audit tables:", err);
    }
};
exports.seedSeoCacheTable = seedSeoCacheTable;
//# sourceMappingURL=seo_cache.schema.js.map