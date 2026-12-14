import DB, { T } from "./index.schema";

export const seed = async (dropFirst = false) => {
  try {
    if (dropFirst) {
      console.log("Dropping Table:", T.USER_BILLING_PROFILES);
      await DB.schema.dropTableIfExists(T.USER_BILLING_PROFILES);
    }

    const exists = await DB.schema.hasTable(T.USER_BILLING_PROFILES);
    if (!exists) {
      await DB.schema.createTable(T.USER_BILLING_PROFILES, (table) => {
        table.bigIncrements("id").primary();

        table
          .bigInteger("user_id")
          .unsigned()
          .notNullable()
          .unique()
          .references("id")
          .inTable(T.USERS)
          .onDelete("CASCADE");

        table
          .bigInteger("workspace_id")
          .unsigned()
          .notNullable()
          .references("id")
          .inTable(T.WORKSPACES)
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

        table.timestamp("created_at").defaultTo(DB.fn.now());
        table.timestamp("updated_at").defaultTo(DB.fn.now());

        table.index(["user_id"]);
        table.index(["workspace_id"]);
      });

      console.log("Created Table:", T.USER_BILLING_PROFILES);
    }
  } catch (err) {
    console.error("user_billing_profiles.schema error", err);
  }
};
