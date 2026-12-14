// src/database/pending_signups.schema.ts
import DB from "./index.schema";

export const seed = async (dropFirst = false) => {
  try {
    if (dropFirst) {
      console.log("Dropping Table: pending_signups");
      await DB.schema.dropTableIfExists("pending_signups");
    }

    const exists = await DB.schema.hasTable("pending_signups");
    if (!exists) {
      await DB.schema.createTable("pending_signups", (table) => {
        table.bigIncrements("id").primary();
        table.string("email", 190).notNullable().unique();
        table.string("full_name", 150).notNullable();
        table.string("password_hash", 255).notNullable();
        table.string("phone_number", 30).nullable();
        table.string("otp_code", 10).notNullable();
        table.integer("attempts").defaultTo(0);
        table.timestamp("expires_at").notNullable();
        table.timestamp("created_at").defaultTo(DB.fn.now());
        table.timestamp("updated_at").defaultTo(DB.fn.now());

        table.index(["email"]);
        table.index(["expires_at"]);
      });

      console.log("Created Table: pending_signups");
    }
  } catch (err) {
    console.error("pending_signups.schema error:", err);
  }
};
