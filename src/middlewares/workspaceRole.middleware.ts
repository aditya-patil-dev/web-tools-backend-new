// src/middlewares/workspaceRole.middleware.ts
import { RequestHandler } from "express";
import HttpException from "../exceptions/HttpException";

export type WorkspaceRole = "owner" | "admin" | "member" | "viewer";

/**
 * Middleware to restrict workspace-scoped actions by member role.
 * Workspace 'owner' and platform 'super_admin' always have full rights.
 *
 * @param allowedRoles Allowed workspace role(s)
 */
export const requireWorkspaceRole = (
  allowedRoles: WorkspaceRole | WorkspaceRole[]
): RequestHandler => {
  const rolesArray = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];

  return (req, _res, next) => {
    const user = (req as any).user;

    if (!user || !user.workspace_id) {
      return next(
        new HttpException(401, "Authentication and active workspace context required.")
      );
    }

    // Platform Super Admin and Workspace Owner always pass
    if (user.role === "super_admin" || user.member_role === "owner") {
      return next();
    }

    if (!rolesArray.includes(user.member_role as WorkspaceRole)) {
      return next(
        new HttpException(
          403,
          `Action restricted: requires '${rolesArray.join(" or ")}' workspace privileges. Current role: '${user.member_role || "none"}'.`
        )
      );
    }

    next();
  };
};

export default requireWorkspaceRole;
