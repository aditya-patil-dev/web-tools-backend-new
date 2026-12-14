"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireWorkspaceRole = void 0;
const HttpException_1 = __importDefault(require("../exceptions/HttpException"));
/**
 * Middleware to restrict workspace-scoped actions by member role.
 * Workspace 'owner' and platform 'super_admin' always have full rights.
 *
 * @param allowedRoles Allowed workspace role(s)
 */
const requireWorkspaceRole = (allowedRoles) => {
    const rolesArray = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];
    return (req, _res, next) => {
        const user = req.user;
        if (!user || !user.workspace_id) {
            return next(new HttpException_1.default(401, "Authentication and active workspace context required."));
        }
        // Platform Super Admin and Workspace Owner always pass
        if (user.role === "super_admin" || user.member_role === "owner") {
            return next();
        }
        if (!rolesArray.includes(user.member_role)) {
            return next(new HttpException_1.default(403, `Action restricted: requires '${rolesArray.join(" or ")}' workspace privileges. Current role: '${user.member_role || "none"}'.`));
        }
        next();
    };
};
exports.requireWorkspaceRole = requireWorkspaceRole;
exports.default = exports.requireWorkspaceRole;
//# sourceMappingURL=workspaceRole.middleware.js.map