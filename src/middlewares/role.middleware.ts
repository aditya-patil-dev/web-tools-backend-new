// src/middlewares/role.middleware.ts
import { RequestHandler } from "express";
import HttpException from "../exceptions/HttpException";

/**
 * Middleware to restrict route access by system-level role(s).
 * Super admin role automatically bypasses all role restrictions.
 *
 * @param allowedRoles Single role string or array of allowed roles
 */
export const requireRole = (allowedRoles: string | string[]): RequestHandler => {
  const rolesArray = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];

  return (req, _res, next) => {
    const user = (req as any).user;

    if (!user) {
      return next(new HttpException(401, "Authentication required."));
    }

    // Super Admin has master authority over all routes
    if (user.role === "super_admin") {
      return next();
    }

    if (!rolesArray.includes(user.role)) {
      return next(
        new HttpException(
          403,
          `Access forbidden: requires ${rolesArray.join(" or ")} role.`
        )
      );
    }

    next();
  };
};

export default requireRole;
