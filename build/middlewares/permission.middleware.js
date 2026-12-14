"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireAnyPermission = exports.requirePermission = void 0;
const HttpException_1 = __importDefault(require("../exceptions/HttpException"));
/**
 * Middleware to require a specific permission code.
 * Super Admin role automatically bypasses permission checks.
 */
const requirePermission = (permissionCode) => {
    return (req, _res, next) => {
        const user = req.user;
        if (!user) {
            return next(new HttpException_1.default(401, "Authentication required."));
        }
        if (user.role === "super_admin") {
            return next();
        }
        const permissions = user.permissions || [];
        if (!permissions.includes(permissionCode)) {
            return next(new HttpException_1.default(403, `Access forbidden: missing required permission '${permissionCode}'.`));
        }
        next();
    };
};
exports.requirePermission = requirePermission;
/**
 * Middleware to require at least one permission from a list.
 */
const requireAnyPermission = (permissionCodes) => {
    return (req, _res, next) => {
        const user = req.user;
        if (!user) {
            return next(new HttpException_1.default(401, "Authentication required."));
        }
        if (user.role === "super_admin") {
            return next();
        }
        const permissions = user.permissions || [];
        const hasAny = permissionCodes.some((code) => permissions.includes(code));
        if (!hasAny) {
            return next(new HttpException_1.default(403, `Access forbidden: requires at least one of [${permissionCodes.join(", ")}].`));
        }
        next();
    };
};
exports.requireAnyPermission = requireAnyPermission;
exports.default = exports.requirePermission;
//# sourceMappingURL=permission.middleware.js.map