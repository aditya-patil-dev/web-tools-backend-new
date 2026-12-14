"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const bcrypt_1 = __importDefault(require("bcrypt"));
const index_schema_1 = __importStar(require("../database/index.schema"));
const HttpException_1 = __importDefault(require("../exceptions/HttpException"));
const activity_service_1 = __importDefault(require("../services/activity.service"));
const credit_service_1 = __importDefault(require("../services/credit.service"));
class AccountController {
    constructor() {
        this.activityService = new activity_service_1.default();
        this.creditService = new credit_service_1.default();
        /**
         * GET /api/v1/account/profile
         * Return full account profile, subscription, credit balance, and billing details
         */
        this.getProfile = async (req, res, next) => {
            try {
                const { userId, workspaceId } = this.getAuthContext(req);
                // 1. User info
                const user = await (0, index_schema_1.default)(index_schema_1.T.USERS)
                    .where({ id: userId, is_deleted: false })
                    .select("id", "full_name", "email", "phone_number", "role", "account_status", "email_verified", "created_at", "last_login_at")
                    .first();
                if (!user) {
                    throw new HttpException_1.default(404, "User profile not found");
                }
                // 2. Billing Profile (Company, GSTIN, Address)
                const billingProfile = await (0, index_schema_1.default)(index_schema_1.T.USER_BILLING_PROFILES)
                    .where({ user_id: userId })
                    .first();
                // 3. Workspace & Credits
                let workspace = null;
                let creditBalance = 0;
                let effectiveWorkspaceId = workspaceId;
                if (!effectiveWorkspaceId) {
                    const member = await (0, index_schema_1.default)(index_schema_1.T.WORKSPACE_MEMBERS)
                        .where({ user_id: userId, status: "active" })
                        .orderBy("id", "asc")
                        .first();
                    if (member)
                        effectiveWorkspaceId = member.workspace_id;
                }
                if (effectiveWorkspaceId) {
                    workspace = await (0, index_schema_1.default)(index_schema_1.T.WORKSPACES)
                        .where({ id: effectiveWorkspaceId, status: "active" })
                        .first();
                    creditBalance = await this.creditService.getBalance(effectiveWorkspaceId);
                }
                // 4. Current Subscription
                let subscription = null;
                let planDetails = null;
                if (effectiveWorkspaceId) {
                    subscription = await (0, index_schema_1.default)(index_schema_1.T.SUBSCRIPTIONS)
                        .where({ workspace_id: effectiveWorkspaceId })
                        .orderBy("id", "desc")
                        .first();
                    if (subscription === null || subscription === void 0 ? void 0 : subscription.plan_code) {
                        planDetails = await (0, index_schema_1.default)(index_schema_1.T.PLANS)
                            .where({ code: subscription.plan_code })
                            .first();
                    }
                }
                // Default plan if no subscription
                if (!planDetails) {
                    planDetails = {
                        code: "free_starter",
                        name: "Free Starter",
                        included_credits: 50,
                        price_amount: 0,
                        price_currency: "INR",
                        billing_interval: "monthly",
                    };
                }
                res.status(200).json({
                    success: true,
                    data: {
                        user,
                        billingProfile: billingProfile || {
                            company_name: "",
                            gstin: "",
                            billing_email: user.email,
                            billing_phone: user.phone_number || "",
                            address_line1: "",
                            address_line2: "",
                            city: "",
                            state: "",
                            postal_code: "",
                            country: "India",
                        },
                        workspace: workspace || {
                            id: effectiveWorkspaceId,
                            name: "Default Workspace",
                        },
                        subscription: subscription
                            ? Object.assign(Object.assign({}, subscription), { plan: planDetails }) : {
                            status: "active",
                            plan_code: "free_starter",
                            plan: planDetails,
                        },
                        creditBalance,
                    },
                });
            }
            catch (error) {
                next(error);
            }
        };
        /**
         * PUT /api/v1/account/profile
         * Update name, phone, company, GSTIN, and business address
         */
        this.updateProfile = async (req, res, next) => {
            try {
                const { userId, workspaceId } = this.getAuthContext(req);
                const { full_name, phone_number, company_name, gstin, billing_email, billing_phone, address_line1, address_line2, city, state, postal_code, country, } = req.body;
                // 1. Update basic user details
                const userUpdate = { updated_at: index_schema_1.default.fn.now() };
                if (full_name !== undefined)
                    userUpdate.full_name = String(full_name).trim();
                if (phone_number !== undefined)
                    userUpdate.phone_number = String(phone_number).trim();
                await (0, index_schema_1.default)(index_schema_1.T.USERS).where({ id: userId }).update(userUpdate);
                // 2. Upsert billing profile
                const existingProfile = await (0, index_schema_1.default)(index_schema_1.T.USER_BILLING_PROFILES)
                    .where({ user_id: userId })
                    .first();
                const profilePayload = {
                    company_name: company_name || null,
                    gstin: gstin ? String(gstin).trim().toUpperCase() : null,
                    billing_email: billing_email || null,
                    billing_phone: billing_phone || null,
                    address_line1: address_line1 || null,
                    address_line2: address_line2 || null,
                    city: city || null,
                    state: state || null,
                    postal_code: postal_code || null,
                    country: country || "India",
                    updated_at: index_schema_1.default.fn.now(),
                };
                let effectiveWorkspaceId = workspaceId;
                const validWs = effectiveWorkspaceId
                    ? await (0, index_schema_1.default)(index_schema_1.T.WORKSPACES).where({ id: effectiveWorkspaceId }).first()
                    : null;
                if (!validWs) {
                    const member = await (0, index_schema_1.default)(index_schema_1.T.WORKSPACE_MEMBERS)
                        .where({ user_id: userId, status: "active" })
                        .orderBy("id", "asc")
                        .first();
                    if (member)
                        effectiveWorkspaceId = Number(member.workspace_id);
                }
                if (existingProfile) {
                    await (0, index_schema_1.default)(index_schema_1.T.USER_BILLING_PROFILES)
                        .where({ user_id: userId })
                        .update(profilePayload);
                }
                else {
                    await (0, index_schema_1.default)(index_schema_1.T.USER_BILLING_PROFILES).insert(Object.assign(Object.assign({ user_id: userId, workspace_id: effectiveWorkspaceId }, profilePayload), { created_at: index_schema_1.default.fn.now() }));
                }
                // Log activity
                await this.activityService.logActivity({
                    userId,
                    workspaceId: effectiveWorkspaceId || workspaceId,
                    activityType: "PROFILE_UPDATE",
                    description: "Updated account and business billing details",
                    creditsUsed: 0,
                });
                res.status(200).json({
                    success: true,
                    message: "Profile and billing details updated successfully",
                });
            }
            catch (error) {
                next(error);
            }
        };
        /**
         * POST /api/v1/account/change-password
         */
        this.changePassword = async (req, res, next) => {
            try {
                const { userId, workspaceId } = this.getAuthContext(req);
                const { currentPassword, newPassword } = req.body;
                if (!currentPassword || !newPassword) {
                    throw new HttpException_1.default(400, "Current and new password are required");
                }
                if (String(newPassword).length < 6) {
                    throw new HttpException_1.default(400, "New password must be at least 6 characters long");
                }
                const user = await (0, index_schema_1.default)(index_schema_1.T.USERS).where({ id: userId }).first();
                if (!user || !user.password_hash) {
                    throw new HttpException_1.default(404, "User account not found");
                }
                const isMatch = await bcrypt_1.default.compare(currentPassword, user.password_hash);
                if (!isMatch) {
                    throw new HttpException_1.default(400, "Incorrect current password");
                }
                const salt = await bcrypt_1.default.genSalt(10);
                const newHash = await bcrypt_1.default.hash(newPassword, salt);
                await (0, index_schema_1.default)(index_schema_1.T.USERS).where({ id: userId }).update({
                    password_hash: newHash,
                    updated_at: index_schema_1.default.fn.now(),
                });
                // Log activity
                await this.activityService.logActivity({
                    userId,
                    workspaceId,
                    activityType: "SECURITY_UPDATE",
                    description: "Changed account password",
                    creditsUsed: 0,
                });
                res.status(200).json({
                    success: true,
                    message: "Password changed successfully",
                });
            }
            catch (error) {
                next(error);
            }
        };
        /**
         * GET /api/v1/account/invoices
         * List all invoices for the workspace/user
         */
        this.getInvoices = async (req, res, next) => {
            try {
                const { userId, workspaceId } = this.getAuthContext(req);
                let query = (0, index_schema_1.default)(index_schema_1.T.INVOICES);
                if (workspaceId) {
                    query = query.where({ workspace_id: workspaceId });
                }
                else {
                    query = query.where({ user_id: userId });
                }
                const invoices = await query.orderBy("created_at", "desc");
                res.status(200).json({
                    success: true,
                    data: invoices.map((inv) => (Object.assign(Object.assign({}, inv), { amount_paid: Number(inv.amount_paid), subtotal: Number(inv.subtotal), tax_amount: Number(inv.tax_amount), billing_address: typeof inv.billing_address === "string"
                            ? JSON.parse(inv.billing_address)
                            : inv.billing_address }))),
                });
            }
            catch (error) {
                next(error);
            }
        };
        /**
         * GET /api/v1/account/invoices/:id
         * Get single invoice receipt details
         */
        this.getInvoiceById = async (req, res, next) => {
            try {
                const { userId, workspaceId } = this.getAuthContext(req);
                const invoiceId = req.params.id;
                const invoice = await (0, index_schema_1.default)(index_schema_1.T.INVOICES)
                    .where({ id: invoiceId })
                    .andWhere((builder) => {
                    if (workspaceId) {
                        builder.where({ workspace_id: workspaceId }).orWhere({ user_id: userId });
                    }
                    else {
                        builder.where({ user_id: userId });
                    }
                })
                    .first();
                if (!invoice) {
                    throw new HttpException_1.default(404, "Invoice not found or access denied");
                }
                res.status(200).json({
                    success: true,
                    data: Object.assign(Object.assign({}, invoice), { amount_paid: Number(invoice.amount_paid), subtotal: Number(invoice.subtotal), tax_amount: Number(invoice.tax_amount), billing_address: typeof invoice.billing_address === "string"
                            ? JSON.parse(invoice.billing_address)
                            : invoice.billing_address }),
                });
            }
            catch (error) {
                next(error);
            }
        };
        /**
         * GET /api/v1/account/activity
         * User activity log with pagination
         */
        this.getActivityLogs = async (req, res, next) => {
            try {
                const { userId, workspaceId } = this.getAuthContext(req);
                const page = Number(req.query.page || 1);
                const limit = Number(req.query.limit || 20);
                const activityType = req.query.type;
                const result = await this.activityService.getActivities(workspaceId, {
                    userId,
                    page,
                    limit,
                    activityType,
                });
                const stats = await this.activityService.getActivityStats(workspaceId);
                res.status(200).json({
                    success: true,
                    data: result.items,
                    pagination: result.pagination,
                    stats,
                });
            }
            catch (error) {
                next(error);
            }
        };
        /**
         * GET /api/v1/account/credit-ledger
         * Credit balance transactions history
         */
        this.getCreditLedger = async (req, res, next) => {
            try {
                const { workspaceId } = this.getAuthContext(req);
                const limit = Number(req.query.limit || 50);
                const records = await (0, index_schema_1.default)(index_schema_1.T.CREDIT_LEDGER)
                    .where({ workspace_id: workspaceId })
                    .orderBy("created_at", "desc")
                    .limit(limit);
                res.status(200).json({
                    success: true,
                    data: records.map((r) => (Object.assign(Object.assign({}, r), { amount: Number(r.amount), balance_after: r.balance_after ? Number(r.balance_after) : null, metadata: typeof r.metadata === "string"
                            ? JSON.parse(r.metadata)
                            : r.metadata }))),
                });
            }
            catch (error) {
                next(error);
            }
        };
    }
    /**
     * Helper to extract user & workspace id from request
     */
    getAuthContext(req) {
        const user = req.user;
        if (!(user === null || user === void 0 ? void 0 : user.id)) {
            throw new HttpException_1.default(401, "Authentication required");
        }
        const userId = Number(user.id);
        const workspaceId = Number(user.workspace_id || 0);
        return { userId, workspaceId };
    }
}
exports.default = AccountController;
//# sourceMappingURL=account.controllers.js.map