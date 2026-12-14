// src/middlewares/permission.middleware.ts
import { RequestHandler } from "express";
import HttpException from "../exceptions/HttpException";

/**
 * Middleware to require a specific permission code.
 * Super Admin role automatically bypasses permission checks.
 */
export const requirePermission = (permissionCode: string): RequestHandler => {
  return (req, _res, next) => {
    const user = (req as any).user;

    if (!user) {
      return next(new HttpException(401, "Authentication required."));
    }

    if (user.role === "super_admin") {
      return next();
    }

    const permissions: string[] = user.permissions || [];

    if (!permissions.includes(permissionCode)) {
      return next(
        new HttpException(
          403,
          `Access forbidden: missing required permission '${permissionCode}'.`
        )
      );
    }

    next();
  };
};

/**
 * Middleware to require at least one permission from a list.
 */
export const requireAnyPermission = (permissionCodes: string[]): RequestHandler => {
  return (req, _res, next) => {
    const user = (req as any).user;

    if (!user) {
      return next(new HttpException(401, "Authentication required."));
    }

    if (user.role === "super_admin") {
      return next();
    }

    const permissions: string[] = user.permissions || [];
    const hasAny = permissionCodes.some((code) => permissions.includes(code));

    if (!hasAny) {
      return next(
        new HttpException(
          403,
          `Access forbidden: requires at least one of [${permissionCodes.join(", ")}].`
        )
      );
    }

    next();
  };
};

export default requirePermission;
