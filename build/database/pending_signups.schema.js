"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.seed = void 0;
// src/database/pending_signups.schema.ts
const index_schema_1 = __importDefault(require("./index.schema"));
const seed = async (dropFirst = false) => {
    try {
        if (dropFirst) {
            console.log("Dropping Table: pending_signups");
            await index_schema_1.default.schema.dropTableIfExists("pending_signups");
        }
        const exists = await index_schema_1.default.schema.hasTable("pending_signups");
        if (!exists) {
            await index_schema_1.default.schema.createTable("pending_signups", (table) => {
                table.bigIncrements("id").primary();
                table.string("email", 190).notNullable().unique();
                table.string("full_name", 150).notNullable();
                table.string("password_hash", 255).notNullable();
                table.string("phone_number", 30).nullable();
                table.string("otp_code", 10).notNullable();
                table.integer("attempts").defaultTo(0);
                table.timestamp("expires_at").notNullable();
                table.timestamp("created_at").defaultTo(index_schema_1.default.fn.now());
                table.timestamp("updated_at").defaultTo(index_schema_1.default.fn.now());
                table.index(["email"]);
                table.index(["expires_at"]);
            });
            console.log("Created Table: pending_signups");
        }
    }
    catch (err) {
        console.error("pending_signups.schema error:", err);
    }
};
exports.seed = seed;
//# sourceMappingURL=pending_signups.schema.js.map