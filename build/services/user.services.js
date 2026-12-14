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
const index_schema_1 = __importStar(require("../database/index.schema"));
const HttpException_1 = __importDefault(require("../exceptions/HttpException"));
const bcrypt_1 = __importDefault(require("bcrypt"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const crypto_1 = __importDefault(require("crypto"));
const user_dto_1 = require("../dtos/user.dto");
const email_service_1 = __importDefault(require("./email.service"));
const cache_service_1 = __importDefault(require("./cache.service"));
const permission_service_1 = __importDefault(require("./permission.service"));
class UsersService {
    /**
     * Helper to parse JWT expiration into seconds
     */
    getExpiresInSeconds(expiresIn) {
        const match = expiresIn.match(/^(\d+)(s|m|h|d)$/);
        if (!match)
            return 7 * 24 * 60 * 60; // default 7 days
        const num = parseInt(match[1], 10);
        switch (match[2]) {
            case "s": return num;
            case "m": return num * 60;
            case "h": return num * 60 * 60;
            case "d": return num * 24 * 60 * 60;
            default: return 7 * 24 * 60 * 60;
        }
    }
    /**
     * Register a new user with automatic workspace, billing account, and 50 welcome credits
     */
    async register(input) {
        const { full_name, email, password, phone_number, ip } = input;
        const normalizedEmail = email.toLowerCase().trim();
        // 1) Check existing user
        const existing = await (0, index_schema_1.default)(index_schema_1.T.USERS)
            .where({ email: normalizedEmail })
            .andWhere({ is_deleted: false })
            .first();
        if (existing) {
            throw new HttpException_1.default(409, "An account with this email already exists.");
        }
        // 2) Hash password
        const passwordHash = await bcrypt_1.default.hash(password, 10);
        // 3) Verification token generation
        const rawVerificationToken = crypto_1.default.randomBytes(32).toString("hex");
        const tokenHash = crypto_1.default.createHash("sha256").update(rawVerificationToken).digest("hex");
        const verificationExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours
        // 4) Atomic transaction to provision user, workspace, billing, and welcome credits
        const result = await index_schema_1.default.transaction(async (trx) => {
            // a) Insert user
            const [newUser] = await trx(index_schema_1.T.USERS)
                .insert({
                full_name: full_name.trim(),
                email: normalizedEmail,
                phone_number: (phone_number === null || phone_number === void 0 ? void 0 : phone_number.trim()) || null,
                password_hash: passwordHash,
                role: "customer",
                account_status: "active",
                email_verified: false,
                last_login_at: index_schema_1.default.fn.now(),
                last_login_ip: ip || null,
                created_at: index_schema_1.default.fn.now(),
                updated_at: index_schema_1.default.fn.now(),
            })
                .returning([
                "id",
                "full_name",
                "email",
                "phone_number",
                "role",
                "account_status",
                "email_verified",
                "created_at",
            ]);
            // b) Insert personal workspace
            const [newWorkspace] = await trx(index_schema_1.T.WORKSPACES)
                .insert({
                owner_user_id: newUser.id,
                name: `${full_name.trim()}'s Workspace`,
                type: "personal",
                status: "active",
                created_at: index_schema_1.default.fn.now(),
                updated_at: index_schema_1.default.fn.now(),
            })
                .returning(["id", "name", "type", "status"]);
            // c) Insert workspace membership (owner)
            await trx(index_schema_1.T.WORKSPACE_MEMBERS).insert({
                workspace_id: newWorkspace.id,
                user_id: newUser.id,
                member_role: "owner",
                status: "active",
                joined_at: index_schema_1.default.fn.now(),
                created_at: index_schema_1.default.fn.now(),
                updated_at: index_schema_1.default.fn.now(),
            });
            // d) Insert billing account with 50 initial free credits
            await trx(index_schema_1.T.BILLING_ACCOUNTS).insert({
                workspace_id: newWorkspace.id,
                billing_mode: "credits",
                status: "active",
                currency: "INR",
                credit_balance_cached: 50,
                created_at: index_schema_1.default.fn.now(),
                updated_at: index_schema_1.default.fn.now(),
            });
            // e) Record initial credit grant in credit_ledger
            await trx(index_schema_1.T.CREDIT_LEDGER).insert({
                workspace_id: newWorkspace.id,
                user_id: newUser.id,
                entry_type: "grant",
                amount: 50,
                reference_type: "welcome_bonus",
                reference_id: `welcome-${newUser.id}`,
                description: "Welcome bonus: 50 free credits",
                created_at: index_schema_1.default.fn.now(),
            });
            // f) Save email verification token
            await trx(index_schema_1.T.USER_TOKENS).insert({
                user_id: newUser.id,
                token_type: "otp",
                token_hash: tokenHash,
                expires_at: verificationExpiresAt,
                metadata_json: JSON.stringify({ action: "email_verification" }),
                created_at: index_schema_1.default.fn.now(),
            });
            return {
                user: newUser,
                workspace: newWorkspace,
            };
        });
        // 5) Generate JWT token for instant access
        const expiresIn = process.env.JWT_ACCESS_EXPIRES_IN || "7d";
        const expiresInSeconds = this.getExpiresInSeconds(expiresIn);
        const plan_tier = "free_starter";
        const permissions = await permission_service_1.default.getUserCombinedPermissions(result.user.role, "owner");
        const token = jsonwebtoken_1.default.sign({
            sub: result.user.id,
            email: result.user.email,
            role: result.user.role,
            workspace_id: result.workspace.id,
            member_role: "owner",
            client: "customer",
            plan_tier,
            permissions,
        }, process.env.JWT_ACCESS_SECRET, { expiresIn });
        return {
            user: {
                id: result.user.id,
                full_name: result.user.full_name,
                email: result.user.email,
                phone_number: result.user.phone_number,
                role: result.user.role,
                account_status: result.user.account_status,
                email_verified: result.user.email_verified,
                plan_tier,
                permissions,
            },
            workspace: {
                id: result.workspace.id,
                name: result.workspace.name,
                type: result.workspace.type,
                status: result.workspace.status,
                member_role: "owner",
            },
            token,
            expiresInSeconds,
            credits: 50,
            verificationToken: rawVerificationToken,
        };
    }
    /**
     * User login (admin or customer)
     */
    async login(input) {
        var _a;
        const { email, password, client, ip } = input;
        const normalizedEmail = email.toLowerCase().trim();
        // 1) find user
        const user = await (0, index_schema_1.default)(index_schema_1.T.USERS)
            .where({ email: normalizedEmail })
            .andWhere({ is_deleted: false })
            .first();
        if (!user)
            throw new HttpException_1.default(404, "Email not registered");
        // 2) check account status
        if (["banned", "locked", "inactive", "pending"].includes(user.account_status)) {
            const msg = user.account_status === "banned"
                ? "Your account has been banned."
                : user.account_status === "locked"
                    ? "Your account is locked. Please contact support."
                    : user.account_status === "pending"
                        ? "Your account is pending approval."
                        : "Your account is inactive.";
            throw new HttpException_1.default(403, msg);
        }
        // 3) enforce login type (admin panel vs customer)
        if (client === user_dto_1.LoginClient.ADMIN) {
            if (!["admin", "support", "super_admin"].includes(user.role)) {
                throw new HttpException_1.default(403, "Not allowed to login to admin panel");
            }
        }
        if (client === user_dto_1.LoginClient.CUSTOMER) {
            if (!["customer", "admin", "super_admin", "support"].includes(user.role)) {
                throw new HttpException_1.default(403, "Not allowed to login as customer");
            }
        }
        // 4) validate password
        if (!user.password_hash) {
            throw new HttpException_1.default(400, "This account does not have a password set.");
        }
        const ok = await bcrypt_1.default.compare(password, user.password_hash);
        if (!ok) {
            await (0, index_schema_1.default)(index_schema_1.T.USERS)
                .where({ id: user.id })
                .increment("failed_login_attempts", 1);
            throw new HttpException_1.default(401, "Incorrect password");
        }
        // 5) update last login, reset failed attempts
        await (0, index_schema_1.default)(index_schema_1.T.USERS)
            .where({ id: user.id })
            .update({
            last_login_at: index_schema_1.default.fn.now(),
            last_login_ip: ip || null,
            failed_login_attempts: 0,
        });
        // 6) resolve workspace
        const memberRow = await (0, index_schema_1.default)(index_schema_1.T.WORKSPACE_MEMBERS)
            .where({ user_id: user.id })
            .andWhere({ status: "active" })
            .orderBy("id", "asc")
            .first();
        if (!memberRow) {
            throw new HttpException_1.default(403, "No active workspace found for this user.");
        }
        const workspace = await (0, index_schema_1.default)(index_schema_1.T.WORKSPACES)
            .where({ id: memberRow.workspace_id })
            .andWhere({ status: "active" })
            .first();
        if (!workspace) {
            throw new HttpException_1.default(403, "Workspace is not active.");
        }
        // 7) resolve cached credits
        const billing = await (0, index_schema_1.default)(index_schema_1.T.BILLING_ACCOUNTS)
            .where({ workspace_id: workspace.id })
            .first();
        const credits = (_a = billing === null || billing === void 0 ? void 0 : billing.credit_balance_cached) !== null && _a !== void 0 ? _a : 0;
        const plan_tier = await permission_service_1.default.getWorkspaceTier(workspace.id);
        const permissions = await permission_service_1.default.getUserCombinedPermissions(user.role, memberRow.member_role);
        // 8) create JWT
        const expiresIn = process.env.JWT_ACCESS_EXPIRES_IN || "7d";
        const expiresInSeconds = this.getExpiresInSeconds(expiresIn);
        const token = jsonwebtoken_1.default.sign({
            sub: user.id,
            email: user.email,
            role: user.role,
            workspace_id: workspace.id,
            member_role: memberRow.member_role,
            client: client || "any",
            plan_tier,
            permissions,
        }, process.env.JWT_ACCESS_SECRET, { expiresIn });
        const safeUser = {
            id: user.id,
            full_name: user.full_name,
            email: user.email,
            phone_number: user.phone_number,
            role: user.role,
            account_status: user.account_status,
            email_verified: user.email_verified,
            last_login_at: user.last_login_at,
            plan_tier,
            permissions,
        };
        const safeWorkspace = {
            id: workspace.id,
            name: workspace.name,
            type: workspace.type,
            status: workspace.status,
            member_role: memberRow.member_role,
        };
        return {
            user: safeUser,
            workspace: safeWorkspace,
            token,
            expiresInSeconds,
            credits,
        };
    }
    /**
     * Get current authenticated user details and workspace credits
     */
    async getMe(userId) {
        var _a;
        const user = await (0, index_schema_1.default)(index_schema_1.T.USERS)
            .where({ id: userId, is_deleted: false })
            .first();
        if (!user) {
            throw new HttpException_1.default(404, "User not found");
        }
        const memberRow = await (0, index_schema_1.default)(index_schema_1.T.WORKSPACE_MEMBERS)
            .where({ user_id: user.id, status: "active" })
            .orderBy("id", "asc")
            .first();
        let workspace = null;
        let credits = 0;
        if (memberRow) {
            workspace = await (0, index_schema_1.default)(index_schema_1.T.WORKSPACES)
                .where({ id: memberRow.workspace_id, status: "active" })
                .first();
            if (workspace) {
                workspace.member_role = memberRow.member_role;
                const billing = await (0, index_schema_1.default)(index_schema_1.T.BILLING_ACCOUNTS)
                    .where({ workspace_id: workspace.id })
                    .first();
                credits = (_a = billing === null || billing === void 0 ? void 0 : billing.credit_balance_cached) !== null && _a !== void 0 ? _a : 0;
            }
        }
        const plan_tier = workspace
            ? await permission_service_1.default.getWorkspaceTier(workspace.id)
            : "free_starter";
        const permissions = await permission_service_1.default.getUserCombinedPermissions(user.role, memberRow === null || memberRow === void 0 ? void 0 : memberRow.member_role);
        return {
            user: {
                id: user.id,
                full_name: user.full_name,
                email: user.email,
                phone_number: user.phone_number,
                role: user.role,
                account_status: user.account_status,
                email_verified: user.email_verified,
                last_login_at: user.last_login_at,
                plan_tier,
                permissions,
            },
            workspace,
            credits,
        };
    }
    /**
     * Verify user email via token
     */
    async verifyEmail(rawToken) {
        const tokenHash = crypto_1.default.createHash("sha256").update(rawToken).digest("hex");
        const tokenRow = await (0, index_schema_1.default)(index_schema_1.T.USER_TOKENS)
            .where({
            token_type: "otp",
            token_hash: tokenHash,
        })
            .whereNull("used_at")
            .whereNull("revoked_at")
            .where("expires_at", ">", index_schema_1.default.fn.now())
            .first();
        if (!tokenRow) {
            throw new HttpException_1.default(400, "Invalid or expired verification token.");
        }
        await index_schema_1.default.transaction(async (trx) => {
            await trx(index_schema_1.T.USERS)
                .where({ id: tokenRow.user_id })
                .update({
                email_verified: true,
                email_verified_at: index_schema_1.default.fn.now(),
                updated_at: index_schema_1.default.fn.now(),
            });
            await trx(index_schema_1.T.USER_TOKENS)
                .where({ id: tokenRow.id })
                .update({
                used_at: index_schema_1.default.fn.now(),
            });
        });
        return true;
    }
    /**
     * Request password reset token
     */
    async forgotPassword(email) {
        const normalizedEmail = email.toLowerCase().trim();
        const user = await (0, index_schema_1.default)(index_schema_1.T.USERS)
            .where({ email: normalizedEmail, is_deleted: false })
            .first();
        if (!user) {
            // Don't leak whether email exists
            return { success: true };
        }
        const rawToken = crypto_1.default.randomBytes(32).toString("hex");
        const tokenHash = crypto_1.default.createHash("sha256").update(rawToken).digest("hex");
        const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour
        await (0, index_schema_1.default)(index_schema_1.T.USER_TOKENS).insert({
            user_id: user.id,
            token_type: "password_reset",
            token_hash: tokenHash,
            expires_at: expiresAt,
            created_at: index_schema_1.default.fn.now(),
        });
        return {
            success: true,
            resetToken: rawToken, // Useful for testing / dev logs
        };
    }
    /**
     * Reset password with valid token
     */
    async resetPassword(rawToken, newPassword) {
        const tokenHash = crypto_1.default.createHash("sha256").update(rawToken).digest("hex");
        const tokenRow = await (0, index_schema_1.default)(index_schema_1.T.USER_TOKENS)
            .where({
            token_type: "password_reset",
            token_hash: tokenHash,
        })
            .whereNull("used_at")
            .whereNull("revoked_at")
            .where("expires_at", ">", index_schema_1.default.fn.now())
            .first();
        if (!tokenRow) {
            throw new HttpException_1.default(400, "Invalid or expired reset token.");
        }
        const passwordHash = await bcrypt_1.default.hash(newPassword, 10);
        await index_schema_1.default.transaction(async (trx) => {
            await trx(index_schema_1.T.USERS)
                .where({ id: tokenRow.user_id })
                .update({
                password_hash: passwordHash,
                failed_login_attempts: 0,
                locked_until: null,
                updated_at: index_schema_1.default.fn.now(),
            });
            await trx(index_schema_1.T.USER_TOKENS)
                .where({ id: tokenRow.id })
                .update({
                used_at: index_schema_1.default.fn.now(),
            });
        });
        return true;
    }
    /**
     * Step 1 of Sign-Up: Validate details, generate 6-digit OTP, store in database & cache, and send email
     */
    async sendSignupOtp(input) {
        const { full_name, email, password, phone_number } = input;
        const normalizedEmail = email.toLowerCase().trim();
        // 1) Check existing user
        const existing = await (0, index_schema_1.default)(index_schema_1.T.USERS)
            .where({ email: normalizedEmail })
            .andWhere({ is_deleted: false })
            .first();
        if (existing) {
            throw new HttpException_1.default(409, "An account with this email already exists. Please sign in instead.");
        }
        // 2) Hash password immediately so cleartext password is never cached or stored plainly
        const passwordHash = await bcrypt_1.default.hash(password, 10);
        // 3) Generate cryptographically secure 6-digit numeric OTP
        const otpCode = Math.floor(100000 + crypto_1.default.randomInt(0, 900000)).toString();
        const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes
        // 4) Upsert into pending_signups table in database
        await (0, index_schema_1.default)(index_schema_1.T.PENDING_SIGNUPS).where({ email: normalizedEmail }).delete();
        await (0, index_schema_1.default)(index_schema_1.T.PENDING_SIGNUPS).insert({
            email: normalizedEmail,
            full_name: full_name.trim(),
            password_hash: passwordHash,
            phone_number: (phone_number === null || phone_number === void 0 ? void 0 : phone_number.trim()) || null,
            otp_code: otpCode,
            attempts: 0,
            expires_at: expiresAt,
            created_at: index_schema_1.default.fn.now(),
            updated_at: index_schema_1.default.fn.now(),
        });
        // Also store in fast cache layer
        const cacheKey = `signup_otp:${normalizedEmail}`;
        await cache_service_1.default.getInstance().set(cacheKey, {
            full_name: full_name.trim(),
            email: normalizedEmail,
            passwordHash,
            phone_number: (phone_number === null || phone_number === void 0 ? void 0 : phone_number.trim()) || null,
            otpCode,
            attempts: 0,
            createdAt: Date.now(),
        }, 600);
        // 5) Dispatch Email via Nodemailer
        const emailService = email_service_1.default.getInstance();
        await emailService.sendOtpEmail(normalizedEmail, otpCode, full_name);
        return {
            success: true,
            message: `A 6-digit verification code has been sent to ${normalizedEmail}.`,
        };
    }
    /**
     * Resend 6-digit OTP code to email
     */
    async resendSignupOtp(email) {
        const normalizedEmail = email.toLowerCase().trim();
        const pending = await (0, index_schema_1.default)(index_schema_1.T.PENDING_SIGNUPS).where({ email: normalizedEmail }).first();
        if (!pending) {
            // Check if user already exists
            const existing = await (0, index_schema_1.default)(index_schema_1.T.USERS)
                .where({ email: normalizedEmail, is_deleted: false })
                .first();
            if (existing) {
                throw new HttpException_1.default(409, "Account already exists. Please sign in.");
            }
            throw new HttpException_1.default(400, "Registration session expired. Please re-enter your details.");
        }
        // Generate fresh 6-digit OTP
        const newOtp = Math.floor(100000 + crypto_1.default.randomInt(0, 900000)).toString();
        const newExpiresAt = new Date(Date.now() + 10 * 60 * 1000);
        await (0, index_schema_1.default)(index_schema_1.T.PENDING_SIGNUPS)
            .where({ id: pending.id })
            .update({
            otp_code: newOtp,
            attempts: 0,
            expires_at: newExpiresAt,
            updated_at: index_schema_1.default.fn.now(),
        });
        // Update cache
        const cacheKey = `signup_otp:${normalizedEmail}`;
        await cache_service_1.default.getInstance().set(cacheKey, Object.assign(Object.assign({}, pending), { otpCode: newOtp, attempts: 0, createdAt: Date.now() }), 600);
        // Dispatch fresh email
        const emailService = email_service_1.default.getInstance();
        await emailService.sendOtpEmail(normalizedEmail, newOtp, pending.full_name);
        return {
            success: true,
            message: `A fresh 6-digit verification code has been sent to ${normalizedEmail}.`,
        };
    }
    /**
     * Step 2 of Sign-Up: Verify 6-digit OTP and provision user account, workspace, and credits
     */
    async verifySignupOtp(input) {
        const { email, otp, ip } = input;
        const normalizedEmail = email.toLowerCase().trim();
        const pending = await (0, index_schema_1.default)(index_schema_1.T.PENDING_SIGNUPS).where({ email: normalizedEmail }).first();
        if (!pending) {
            throw new HttpException_1.default(400, "Verification code has expired or is invalid. Please request a new code.");
        }
        if (new Date(pending.expires_at).getTime() < Date.now()) {
            await (0, index_schema_1.default)(index_schema_1.T.PENDING_SIGNUPS).where({ id: pending.id }).delete();
            throw new HttpException_1.default(400, "Verification code has expired. Please request a new code.");
        }
        if (Number(pending.attempts) >= 5) {
            await (0, index_schema_1.default)(index_schema_1.T.PENDING_SIGNUPS).where({ id: pending.id }).delete();
            throw new HttpException_1.default(429, "Too many incorrect attempts. Please request a new verification code.");
        }
        if (String(pending.otp_code).trim() !== String(otp).trim()) {
            await (0, index_schema_1.default)(index_schema_1.T.PENDING_SIGNUPS)
                .where({ id: pending.id })
                .update({
                attempts: Number(pending.attempts) + 1,
                updated_at: index_schema_1.default.fn.now(),
            });
            throw new HttpException_1.default(400, "Invalid verification code. Please check your email and try again.");
        }
        // OTP Verified! Delete pending record and clear cache
        await (0, index_schema_1.default)(index_schema_1.T.PENDING_SIGNUPS).where({ id: pending.id }).delete();
        await cache_service_1.default.getInstance().del(`signup_otp:${normalizedEmail}`);
        // Atomic transaction to provision user, workspace, billing, and welcome credits
        const result = await index_schema_1.default.transaction(async (trx) => {
            // 1. Insert user with email_verified = true
            const [newUser] = await trx(index_schema_1.T.USERS)
                .insert({
                full_name: pending.full_name,
                email: normalizedEmail,
                phone_number: pending.phone_number || null,
                password_hash: pending.password_hash,
                role: "customer",
                account_status: "active",
                email_verified: true,
                email_verified_at: index_schema_1.default.fn.now(),
                last_login_at: index_schema_1.default.fn.now(),
                last_login_ip: ip || null,
                created_at: index_schema_1.default.fn.now(),
                updated_at: index_schema_1.default.fn.now(),
            })
                .returning([
                "id",
                "full_name",
                "email",
                "phone_number",
                "role",
                "account_status",
                "email_verified",
                "created_at",
            ]);
            // 2. Insert personal workspace
            const [newWorkspace] = await trx(index_schema_1.T.WORKSPACES)
                .insert({
                owner_user_id: newUser.id,
                name: `${pending.full_name}'s Workspace`,
                type: "personal",
                status: "active",
                created_at: index_schema_1.default.fn.now(),
                updated_at: index_schema_1.default.fn.now(),
            })
                .returning(["id", "name", "type", "status"]);
            // 3. Insert workspace membership (owner)
            await trx(index_schema_1.T.WORKSPACE_MEMBERS).insert({
                workspace_id: newWorkspace.id,
                user_id: newUser.id,
                member_role: "owner",
                status: "active",
                joined_at: index_schema_1.default.fn.now(),
                created_at: index_schema_1.default.fn.now(),
                updated_at: index_schema_1.default.fn.now(),
            });
            // 4. Insert billing account with 50 initial free credits
            await trx(index_schema_1.T.BILLING_ACCOUNTS).insert({
                workspace_id: newWorkspace.id,
                billing_mode: "credits",
                status: "active",
                currency: "INR",
                credit_balance_cached: 50,
                created_at: index_schema_1.default.fn.now(),
                updated_at: index_schema_1.default.fn.now(),
            });
            // 5. Record initial credit grant in credit_ledger
            await trx(index_schema_1.T.CREDIT_LEDGER).insert({
                workspace_id: newWorkspace.id,
                user_id: newUser.id,
                entry_type: "grant",
                amount: 50,
                reference_type: "welcome_bonus",
                reference_id: `welcome-${newUser.id}`,
                description: "Welcome bonus: 50 free credits",
                created_at: index_schema_1.default.fn.now(),
            });
            // 6. Record user activity
            try {
                await trx(index_schema_1.T.USER_ACTIVITY_LOGS).insert({
                    user_id: newUser.id,
                    workspace_id: newWorkspace.id,
                    activity_type: "USER_SIGNUP",
                    description: "Completed registration with email OTP verification",
                    credits_used: 0,
                    status: "success",
                    created_at: index_schema_1.default.fn.now(),
                });
            }
            catch (_a) {
                // Non-blocking
            }
            return {
                user: newUser,
                workspace: newWorkspace,
            };
        });
        // Generate JWT token for instant access
        const expiresIn = process.env.JWT_ACCESS_EXPIRES_IN || "7d";
        const expiresInSeconds = this.getExpiresInSeconds(expiresIn);
        const plan_tier = "free_starter";
        const permissions = await permission_service_1.default.getUserCombinedPermissions(result.user.role, "owner");
        const token = jsonwebtoken_1.default.sign({
            sub: result.user.id,
            email: result.user.email,
            role: result.user.role,
            workspace_id: result.workspace.id,
            member_role: "owner",
            client: "customer",
            plan_tier,
            permissions,
        }, process.env.JWT_ACCESS_SECRET, { expiresIn });
        return {
            user: {
                id: result.user.id,
                full_name: result.user.full_name,
                email: result.user.email,
                phone_number: result.user.phone_number,
                role: result.user.role,
                account_status: result.user.account_status,
                email_verified: true,
                plan_tier,
                permissions,
            },
            workspace: {
                id: result.workspace.id,
                name: result.workspace.name,
                type: result.workspace.type,
                status: result.workspace.status,
                member_role: "owner",
            },
            token,
            expiresInSeconds,
            credits: 50,
        };
    }
}
exports.default = UsersService;
//# sourceMappingURL=user.services.js.map