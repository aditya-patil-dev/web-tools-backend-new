import DB, { T } from "./index.schema";

export const seed = async (dropFirst = false) => {
  try {
    if (dropFirst) {
      console.log("Dropping Table:", T.INVOICES);
      await DB.schema.dropTableIfExists(T.INVOICES);
    }

    const exists = await DB.schema.hasTable(T.INVOICES);
    if (!exists) {
      await DB.schema.createTable(T.INVOICES, (table) => {
        table.bigIncrements("id").primary();

        table
          .string("invoice_number", 60)
          .notNullable()
          .unique()
          .comment("Sequential human-friendly number, e.g. FT-2026-0001");

        table
          .bigInteger("user_id")
          .unsigned()
          .notNullable()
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

        table.string("plan_code", 60).notNullable();
        table.string("plan_name", 120).notNullable();

        // Monetary amounts (in INR)
        table.decimal("amount_paid", 10, 2).notNullable();
        table.decimal("subtotal", 10, 2).notNullable();
        table.decimal("tax_amount", 10, 2).defaultTo(0);
        table.string("currency", 10).defaultTo("INR");

        // Razorpay references
        table.string("razorpay_order_id", 100).nullable();
        table.string("razorpay_payment_id", 100).nullable();
        table.string("payment_method", 50).defaultTo("online");

        table
          .enu("status", ["paid", "pending", "refunded", "failed"])
          .defaultTo("paid");

        // Customer & Tax Details on Invoice
        table.string("billing_name", 150).nullable();
        table.string("billing_email", 190).nullable();
        table.string("billing_phone", 30).nullable();
        table.string("company_name", 150).nullable();
        table.string("gstin", 50).nullable();
        table.jsonb("billing_address").nullable();

        table.timestamp("created_at").defaultTo(DB.fn.now());
        table.timestamp("updated_at").defaultTo(DB.fn.now());

        table.index(["user_id"]);
        table.index(["workspace_id"]);
        table.index(["invoice_number"]);
        table.index(["status"]);
        table.index(["created_at"]);
      });

      console.log("Created Table:", T.INVOICES);
    }
  } catch (err) {
    console.error("invoices.schema error", err);
  }
};
