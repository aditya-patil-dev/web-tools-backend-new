"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireRole = void 0;
const HttpException_1 = __importDefault(require("../exceptions/HttpException"));
/**
 * Middleware to restrict route access by system-level role(s).
 * Super admin role automatically bypasses all role restrictions.
 *
 * @param allowedRoles Single role string or array of allowed roles
 */
const requireRole = (allowedRoles) => {
    const rolesArray = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];
    return (req, _res, next) => {
        const user = req.user;
        if (!user) {
            return next(new HttpException_1.default(401, "Authentication required."));
        }
        // Super Admin has master authority over all routes
        if (user.role === "super_admin") {
            return next();
        }
        if (!rolesArray.includes(user.role)) {
            return next(new HttpException_1.default(403, `Access forbidden: requires ${rolesArray.join(" or ")} role.`));
        }
        next();
    };
};
exports.requireRole = requireRole;
exports.default = exports.requireRole;
//# sourceMappingURL=role.middleware.js.map