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
            console.log("Dropping Table:", index_schema_1.T.USER_BILLING_PROFILES);
            await index_schema_1.default.schema.dropTableIfExists(index_schema_1.T.USER_BILLING_PROFILES);
        }
        const exists = await index_schema_1.default.schema.hasTable(index_schema_1.T.USER_BILLING_PROFILES);
        if (!exists) {
            await index_schema_1.default.schema.createTable(index_schema_1.T.USER_BILLING_PROFILES, (table) => {
                table.bigIncrements("id").primary();
                table
                    .bigInteger("user_id")
                    .unsigned()
                    .notNullable()
                    .unique()
                    .references("id")
                    .inTable(index_schema_1.T.USERS)
                    .onDelete("CASCADE");
                table
                    .bigInteger("workspace_id")
                    .unsigned()
                    .notNullable()
                    .references("id")
                    .inTable(index_schema_1.T.WORKSPACES)
                    .onDelete("CASCADE");
                table.string("company_name", 150).nullable();
                table.string("gstin", 50).nullable().comment("GST identification number");
                table.string("billing_email", 190).nullable();
                table.string("billing_phone", 30).nullable();
                table.string("address_line1", 200).nullable();
                table.string("address_line2", 200).nullable();
                table.string("city", 100).nullable();
                table.string("state", 100).nullable();
                table.string("postal_code", 30).nullable();
                table.string("country", 100).defaultTo("India");
                table.timestamp("created_at").defaultTo(index_schema_1.default.fn.now());
                table.timestamp("updated_at").defaultTo(index_schema_1.default.fn.now());
                table.index(["user_id"]);
                table.index(["workspace_id"]);
            });
            console.log("Created Table:", index_schema_1.T.USER_BILLING_PROFILES);
        }
    }
    catch (err) {
        console.error("user_billing_profiles.schema error", err);
    }
};
exports.seed = seed;
//# sourceMappingURL=user_billing_profiles.schema.js.map