// src/database/permissions.schema.ts
import DB, { T } from "./index.schema";

export interface PermissionDefinition {
  code: string;
  name: string;
  module: string;
  description: string;
}

export interface RoleDefinition {
  code: string;
  name: string;
  scope: "system" | "workspace";
  description: string;
}

export const SYSTEM_ROLES: RoleDefinition[] = [
  {
    code: "super_admin",
    name: "Super Administrator",
    scope: "system",
    description: "Unrestricted platform-wide administrative authority.",
  },
  {
    code: "admin",
    name: "Administrator",
    scope: "system",
    description: "Operational management of tools, users, and content.",
  },
  {
    code: "support",
    name: "Customer Support",
    scope: "system",
    description: "Read-only access for user troubleshooting and feedback review.",
  },
  {
    code: "customer",
    name: "Customer",
    scope: "system",
    description: "Standard registered platform customer.",
  },
];

export const SYSTEM_PERMISSIONS: PermissionDefinition[] = [
  // ── Admin Panel Module ──
  {
    code: "admin:access",
    name: "Access Admin Panel",
    module: "admin",
    description: "Permission to access the /admin dashboard and navigation.",
  },
  {
    code: "admin:analytics_view",
    name: "View Admin Analytics",
    module: "admin",
    description: "View aggregate usage, revenue, and performance analytics.",
  },
  {
    code: "admin:settings_manage",
    name: "Manage Site Settings",
    module: "admin",
    description: "Modify site settings, robots rules, and global configurations.",
  },

  // ── User Management Module ──
  {
    code: "users:view",
    name: "View Users",
    module: "users",
    description: "View registered users, profiles, and billing histories.",
  },
  {
    code: "users:manage",
    name: "Manage Users",
    module: "users",
    description: "Update user status, change roles, or lock accounts.",
  },
  {
    code: "users:delete",
    name: "Delete Users",
    module: "users",
    description: "Soft or permanently delete user accounts.",
  },

  // ── Tools Management Module ──
  {
    code: "tools:view",
    name: "View Tools",
    module: "tools",
    description: "View all tools and internal configuration.",
  },
  {
    code: "tools:create",
    name: "Create Tools",
    module: "tools",
    description: "Register and deploy new tools on the platform.",
  },
  {
    code: "tools:update",
    name: "Update Tools",
    module: "tools",
    description: "Update existing tool parameters, routes, and limits.",
  },
  {
    code: "tools:delete",
    name: "Delete Tools",
    module: "tools",
    description: "Soft delete tools from public display.",
  },
  {
    code: "tools:purge",
    name: "Permanently Purge Tools",
    module: "tools",
    description: "Hard delete tools from the database.",
  },
  {
    code: "tools:categories_manage",
    name: "Manage Tool Categories",
    module: "tools",
    description: "Create, edit, and organize tool categories and slugs.",
  },
  {
    code: "tools:feedback_manage",
    name: "Manage Tool Feedback",
    module: "tools",
    description: "Review, moderate, and remove user ratings and feedback.",
  },

  // ── Content Management Module ──
  {
    code: "content:pages_manage",
    name: "Manage Content Pages",
    module: "content",
    description: "Create, edit, and publish legal and SEO static pages.",
  },
  {
    code: "content:components_manage",
    name: "Manage Page Components",
    module: "content",
    description: "Manage reusable UI components and landing page copy.",
  },

  // ── Workspace Module ──
  {
    code: "workspace:billing_manage",
    name: "Manage Workspace Billing",
    module: "workspace",
    description: "Subscribe, cancel plans, and purchase credit packs.",
  },
  {
    code: "workspace:members_manage",
    name: "Manage Workspace Members",
    module: "workspace",
    description: "Invite new team members, remove members, or alter roles.",
  },
  {
    code: "workspace:projects_create",
    name: "Create Projects",
    module: "workspace",
    description: "Create new SEO tracking and auditing projects.",
  },
  {
    code: "workspace:projects_delete",
    name: "Delete Projects",
    module: "workspace",
    description: "Remove SEO projects and all associated history.",
  },
  {
    code: "workspace:audits_run",
    name: "Run Website Audits",
    module: "workspace",
    description: "Trigger real-time crawling and technical audits.",
  },

  // ── Feature Entitlements ──
  {
    code: "feature:export_pdf",
    name: "PDF Report Export",
    module: "features",
    description: "Generate and download branded or white-label PDF audit reports.",
  },
  {
    code: "feature:competitor_audit",
    name: "Competitor Intelligence",
    module: "features",
    description: "Conduct domain-level competitor comparison audits.",
  },
  {
    code: "feature:white_label",
    name: "White Label Branding",
    module: "features",
    description: "Customize report logos, company headers, and footer details.",
  },
];

export const seed = async (dropFirst = false) => {
  try {
    if (dropFirst) {
      console.log("Dropping RBAC Tables...");
      await DB.schema.dropTableIfExists(T.ROLE_PERMISSIONS);
      await DB.schema.dropTableIfExists(T.PERMISSIONS);
      await DB.schema.dropTableIfExists(T.ROLES);
      console.log("Dropped RBAC Tables.");
    }

    // 1. Roles table
    const rolesExist = await DB.schema.hasTable(T.ROLES);
    if (!rolesExist) {
      console.log("Creating Table:", T.ROLES);
      await DB.schema.createTable(T.ROLES, (table) => {
        table.bigIncrements("id").primary();
        table.string("code", 60).notNullable().unique();
        table.string("name", 120).notNullable();
        table.enu("scope", ["system", "workspace"]).defaultTo("system");
        table.text("description").nullable();
        table.boolean("is_system").defaultTo(true);
        table.timestamp("created_at").defaultTo(DB.fn.now());
        table.timestamp("updated_at").defaultTo(DB.fn.now());
      });
      console.log("Created Table:", T.ROLES);
    }

    // 2. Permissions table
    const permsExist = await DB.schema.hasTable(T.PERMISSIONS);
    if (!permsExist) {
      console.log("Creating Table:", T.PERMISSIONS);
      await DB.schema.createTable(T.PERMISSIONS, (table) => {
        table.bigIncrements("id").primary();
        table.string("code", 100).notNullable().unique();
        table.string("name", 150).notNullable();
        table.string("module", 60).notNullable();
        table.text("description").nullable();
        table.timestamp("created_at").defaultTo(DB.fn.now());
        table.timestamp("updated_at").defaultTo(DB.fn.now());
        table.index(["module"]);
      });
      console.log("Created Table:", T.PERMISSIONS);
    }

    // 3. Role-Permissions junction table
    const rolePermsExist = await DB.schema.hasTable(T.ROLE_PERMISSIONS);
    if (!rolePermsExist) {
      console.log("Creating Table:", T.ROLE_PERMISSIONS);
      await DB.schema.createTable(T.ROLE_PERMISSIONS, (table) => {
        table.bigIncrements("id").primary();
        table
          .bigInteger("role_id")
          .unsigned()
          .notNullable()
          .references("id")
          .inTable(T.ROLES)
          .onDelete("CASCADE");
        table
          .bigInteger("permission_id")
          .unsigned()
          .notNullable()
          .references("id")
          .inTable(T.PERMISSIONS)
          .onDelete("CASCADE");
        table.timestamp("created_at").defaultTo(DB.fn.now());
        table.unique(["role_id", "permission_id"]);
        table.index(["role_id"]);
        table.index(["permission_id"]);
      });
      console.log("Created Table:", T.ROLE_PERMISSIONS);
    }

    // 4. Seed / Upsert Roles
    for (const r of SYSTEM_ROLES) {
      const existing = await DB(T.ROLES).where({ code: r.code }).first();
      if (!existing) {
        await DB(T.ROLES).insert({
          code: r.code,
          name: r.name,
          scope: r.scope,
          description: r.description,
          is_system: true,
          created_at: DB.fn.now(),
          updated_at: DB.fn.now(),
        });
      }
    }

    // 5. Seed / Upsert Permissions
    for (const p of SYSTEM_PERMISSIONS) {
      const existing = await DB(T.PERMISSIONS).where({ code: p.code }).first();
      if (!existing) {
        await DB(T.PERMISSIONS).insert({
          code: p.code,
          name: p.name,
          module: p.module,
          description: p.description,
          created_at: DB.fn.now(),
          updated_at: DB.fn.now(),
        });
      }
    }

    // 6. Map Permissions to Roles
    const allRoles = await DB(T.ROLES).select("id", "code");
    const allPerms = await DB(T.PERMISSIONS).select("id", "code");

    const roleMap = new Map(allRoles.map((r) => [r.code, r.id]));
    const permMap = new Map(allPerms.map((p) => [p.code, p.id]));

    const superAdminId = roleMap.get("super_admin");
    const adminId = roleMap.get("admin");
    const supportId = roleMap.get("support");
    const customerId = roleMap.get("customer");

    // Super Admin gets EVERYTHING
    if (superAdminId) {
      for (const p of allPerms) {
        await DB(T.ROLE_PERMISSIONS)
          .insert({ role_id: superAdminId, permission_id: p.id })
          .onConflict(["role_id", "permission_id"])
          .ignore();
      }
    }

    // Admin gets everything except tools:purge
    if (adminId) {
      for (const p of allPerms) {
        if (p.code !== "tools:purge") {
          await DB(T.ROLE_PERMISSIONS)
            .insert({ role_id: adminId, permission_id: p.id })
            .onConflict(["role_id", "permission_id"])
            .ignore();
        }
      }
    }

    // Support gets view & troubleshooting permissions
    if (supportId) {
      const supportPerms = [
        "admin:access",
        "admin:analytics_view",
        "users:view",
        "tools:view",
        "tools:feedback_manage",
      ];
      for (const code of supportPerms) {
        const pId = permMap.get(code);
        if (pId) {
          await DB(T.ROLE_PERMISSIONS)
            .insert({ role_id: supportId, permission_id: pId })
            .onConflict(["role_id", "permission_id"])
            .ignore();
        }
      }
    }

    // Customer gets workspace permissions
    if (customerId) {
      const customerPerms = [
        "workspace:billing_manage",
        "workspace:members_manage",
        "workspace:projects_create",
        "workspace:projects_delete",
        "workspace:audits_run",
      ];
      for (const code of customerPerms) {
        const pId = permMap.get(code);
        if (pId) {
          await DB(T.ROLE_PERMISSIONS)
            .insert({ role_id: customerId, permission_id: pId })
            .onConflict(["role_id", "permission_id"])
            .ignore();
        }
      }
    }

    console.log("RBAC Schema and Permissions seeded successfully!");
  } catch (error) {
    console.error("permissions.schema seed error:", error);
  }
};
