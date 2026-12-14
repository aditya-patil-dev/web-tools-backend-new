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
exports.seed = void 0;
const index_schema_1 = __importStar(require("./index.schema"));
const seed = async (dropFirst = false) => {
    try {
        if (dropFirst) {
            console.log("Dropping Table:", index_schema_1.T.USER_ACTIVITY_LOGS);
            await index_schema_1.default.schema.dropTableIfExists(index_schema_1.T.USER_ACTIVITY_LOGS);
        }
        const exists = await index_schema_1.default.schema.hasTable(index_schema_1.T.USER_ACTIVITY_LOGS);
        if (!exists) {
            await index_schema_1.default.schema.createTable(index_schema_1.T.USER_ACTIVITY_LOGS, (table) => {
                table.bigIncrements("id").primary();
                table
                    .bigInteger("user_id")
                    .unsigned()
                    .nullable()
                    .references("id")
                    .inTable(index_schema_1.T.USERS)
                    .onDelete("CASCADE");
                table
                    .bigInteger("workspace_id")
                    .unsigned()
                    .nullable()
                    .references("id")
                    .inTable(index_schema_1.T.WORKSPACES)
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
                table.timestamp("created_at").defaultTo(index_schema_1.default.fn.now());
                table.index(["user_id"]);
                table.index(["workspace_id"]);
                table.index(["activity_type"]);
                table.index(["created_at"]);
            });
            console.log("Created Table:", index_schema_1.T.USER_ACTIVITY_LOGS);
        }
    }
    catch (err) {
        console.error("user_activity_logs.schema error", err);
    }
};
exports.seed = seed;
//# sourceMappingURL=user_activity_logs.schema.js.map