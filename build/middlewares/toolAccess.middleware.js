"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireToolAccess = void 0;
const plan_entitlement_service_1 = __importDefault(require("../services/plan-entitlement.service"));
/**
 * Middleware to restrict standalone utility tool usage based on the workspace's plan entitlements.
 * Super Admin bypasses all tool plan checks.
 *
 * @param explicitSlug Optional explicit tool slug; if omitted, automatically parsed from req.params.slug or URL.
 */
const requireToolAccess = (explicitSlug) => {
    return async (req, res, next) => {
        var _a;
        try {
            const user = req.user;
            // Platform Super Admin has master access to all tools
            if ((user === null || user === void 0 ? void 0 : user.role) === "super_admin") {
                return next();
            }
            // Determine tool slug
            let slug = explicitSlug;
            if (!slug) {
                if ((_a = req.params) === null || _a === void 0 ? void 0 : _a.slug) {
                    slug = Array.isArray(req.params.slug) ? req.params.slug[0] : req.params.slug;
                }
                else {
                    // Extract last path segment (e.g. /tools/speed-test -> speed-test)
                    const segments = req.path.split("/").filter(Boolean);
                    slug = segments[segments.length - 1];
                }
            }
            if (!slug) {
                return next();
            }
            const planCode = (user === null || user === void 0 ? void 0 : user.plan_tier) || "free_starter";
            const isAllowed = await plan_entitlement_service_1.default.isToolAllowedForPlan(planCode, slug);
            if (!isAllowed) {
                res.status(402).json({
                    success: false,
                    error: "TOOL_NOT_IN_PLAN",
                    message: `The '${slug}' tool is not included in your current plan (${planCode}).`,
                    tool: slug,
                    current_plan: planCode,
                    upgrade_url: "/pricing",
                });
                return;
            }
            next();
        }
        catch (err) {
            next(err);
        }
    };
};
exports.requireToolAccess = requireToolAccess;
exports.default = exports.requireToolAccess;
//# sourceMappingURL=toolAccess.middleware.js.map