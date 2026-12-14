import DB, { T } from "../database/index.schema";
import HttpException from "../exceptions/HttpException";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import { LoginClient } from "../dtos/user.dto";
import EmailService from "./email.service";
import CacheService from "./cache.service";
import permissionService from "./permission.service";

type LoginInput = {
  email: string;
  password: string;
  client?: LoginClient;
  ip?: string | null;
  userAgent?: string | null;
};

type RegisterInput = {
  full_name: string;
  email: string;
  password: string;
  phone_number?: string;
  ip?: string | null;
};

class UsersService {
  /**
   * Helper to parse JWT expiration into seconds
   */
  private getExpiresInSeconds(expiresIn: string): number {
    const match = expiresIn.match(/^(\d+)(s|m|h|d)$/);
    if (!match) return 7 * 24 * 60 * 60; // default 7 days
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
  public async register(input: RegisterInput): Promise<{
    user: any;
    workspace: any;
    token: string;
    expiresInSeconds: number;
    credits: number;
    verificationToken?: string;
  }> {
    const { full_name, email, password, phone_number, ip } = input;
    const normalizedEmail = email.toLowerCase().trim();

    // 1) Check existing user
    const existing = await DB(T.USERS)
      .where({ email: normalizedEmail })
      .andWhere({ is_deleted: false })
      .first();

    if (existing) {
      throw new HttpException(409, "An account with this email already exists.");
    }

    // 2) Hash password
    const passwordHash = await bcrypt.hash(password, 10);

    // 3) Verification token generation
    const rawVerificationToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(rawVerificationToken).digest("hex");
    const verificationExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

    // 4) Atomic transaction to provision user, workspace, billing, and welcome credits
    const result = await DB.transaction(async (trx) => {
      // a) Insert user
      const [newUser] = await trx(T.USERS)
        .insert({
          full_name: full_name.trim(),
          email: normalizedEmail,
          phone_number: phone_number?.trim() || null,
          password_hash: passwordHash,
          role: "customer",
          account_status: "active",
          email_verified: false,
          last_login_at: DB.fn.now(),
          last_login_ip: ip || null,
          created_at: DB.fn.now(),
          updated_at: DB.fn.now(),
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
      const [newWorkspace] = await trx(T.WORKSPACES)
        .insert({
          owner_user_id: newUser.id,
          name: `${full_name.trim()}'s Workspace`,
          type: "personal",
          status: "active",
          created_at: DB.fn.now(),
          updated_at: DB.fn.now(),
        })
        .returning(["id", "name", "type", "status"]);

      // c) Insert workspace membership (owner)
      await trx(T.WORKSPACE_MEMBERS).insert({
        workspace_id: newWorkspace.id,
        user_id: newUser.id,
        member_role: "owner",
        status: "active",
        joined_at: DB.fn.now(),
        created_at: DB.fn.now(),
        updated_at: DB.fn.now(),
      });

      // d) Insert billing account with 50 initial free credits
      await trx(T.BILLING_ACCOUNTS).insert({
        workspace_id: newWorkspace.id,
        billing_mode: "credits",
        status: "active",
        currency: "INR",
        credit_balance_cached: 50,
        created_at: DB.fn.now(),
        updated_at: DB.fn.now(),
      });

      // e) Record initial credit grant in credit_ledger
      await trx(T.CREDIT_LEDGER).insert({
        workspace_id: newWorkspace.id,
        user_id: newUser.id,
        entry_type: "grant",
        amount: 50,
        reference_type: "welcome_bonus",
        reference_id: `welcome-${newUser.id}`,
        description: "Welcome bonus: 50 free credits",
        created_at: DB.fn.now(),
      });

      // f) Save email verification token
      await trx(T.USER_TOKENS).insert({
        user_id: newUser.id,
        token_type: "otp",
        token_hash: tokenHash,
        expires_at: verificationExpiresAt,
        metadata_json: JSON.stringify({ action: "email_verification" }),
        created_at: DB.fn.now(),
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
    const permissions = await permissionService.getUserCombinedPermissions(result.user.role, "owner");

    const token = jwt.sign(
      {
        sub: result.user.id,
        email: result.user.email,
        role: result.user.role,
        workspace_id: result.workspace.id,
        member_role: "owner",
        client: "customer",
        plan_tier,
        permissions,
      },
      process.env.JWT_ACCESS_SECRET as string,
      { expiresIn }
    );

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
  public async login(input: LoginInput): Promise<{
    user: any;
    workspace: any;
    token: string;
    expiresInSeconds: number;
    credits: number;
  }> {
    const { email, password, client, ip } = input;
    const normalizedEmail = email.toLowerCase().trim();

    // 1) find user
    const user = await DB(T.USERS)
      .where({ email: normalizedEmail })
      .andWhere({ is_deleted: false })
      .first();

    if (!user) throw new HttpException(404, "Email not registered");

    // 2) check account status
    if (
      ["banned", "locked", "inactive", "pending"].includes(user.account_status)
    ) {
      const msg =
        user.account_status === "banned"
          ? "Your account has been banned."
          : user.account_status === "locked"
            ? "Your account is locked. Please contact support."
            : user.account_status === "pending"
              ? "Your account is pending approval."
              : "Your account is inactive.";
      throw new HttpException(403, msg);
    }

    // 3) enforce login type (admin panel vs customer)
    if (client === LoginClient.ADMIN) {
      if (!["admin", "support", "super_admin"].includes(user.role)) {
        throw new HttpException(403, "Not allowed to login to admin panel");
      }
    }
    if (client === LoginClient.CUSTOMER) {
      if (!["customer", "admin", "super_admin", "support"].includes(user.role)) {
        throw new HttpException(403, "Not allowed to login as customer");
      }
    }

    // 4) validate password
    if (!user.password_hash) {
      throw new HttpException(
        400,
        "This account does not have a password set.",
      );
    }

    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) {
      await DB(T.USERS)
        .where({ id: user.id })
        .increment("failed_login_attempts", 1);

      throw new HttpException(401, "Incorrect password");
    }

    // 5) update last login, reset failed attempts
    await DB(T.USERS)
      .where({ id: user.id })
      .update({
        last_login_at: DB.fn.now(),
        last_login_ip: ip || null,
        failed_login_attempts: 0,
      });

    // 6) resolve workspace
    const memberRow = await DB(T.WORKSPACE_MEMBERS)
      .where({ user_id: user.id })
      .andWhere({ status: "active" })
      .orderBy("id", "asc")
      .first();

    if (!memberRow) {
      throw new HttpException(403, "No active workspace found for this user.");
    }

    const workspace = await DB(T.WORKSPACES)
      .where({ id: memberRow.workspace_id })
      .andWhere({ status: "active" })
      .first();

    if (!workspace) {
      throw new HttpException(403, "Workspace is not active.");
    }

    // 7) resolve cached credits
    const billing = await DB(T.BILLING_ACCOUNTS)
      .where({ workspace_id: workspace.id })
      .first();
    const credits = billing?.credit_balance_cached ?? 0;

    const plan_tier = await permissionService.getWorkspaceTier(workspace.id);
    const permissions = await permissionService.getUserCombinedPermissions(
      user.role,
      memberRow.member_role
    );

    // 8) create JWT
    const expiresIn = process.env.JWT_ACCESS_EXPIRES_IN || "7d";
    const expiresInSeconds = this.getExpiresInSeconds(expiresIn);

    const token = jwt.sign(
      {
        sub: user.id,
        email: user.email,
        role: user.role,
        workspace_id: workspace.id,
        member_role: memberRow.member_role,
        client: client || "any",
        plan_tier,
        permissions,
      },
      process.env.JWT_ACCESS_SECRET as string,
      { expiresIn }
    );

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
  public async getMe(userId: number): Promise<any> {
    const user = await DB(T.USERS)
      .where({ id: userId, is_deleted: false })
      .first();

    if (!user) {
      throw new HttpException(404, "User not found");
    }

    const memberRow = await DB(T.WORKSPACE_MEMBERS)
      .where({ user_id: user.id, status: "active" })
      .orderBy("id", "asc")
      .first();

    let workspace: any = null;
    let credits = 0;

    if (memberRow) {
      workspace = await DB(T.WORKSPACES)
        .where({ id: memberRow.workspace_id, status: "active" })
        .first();

      if (workspace) {
        workspace.member_role = memberRow.member_role;
        const billing = await DB(T.BILLING_ACCOUNTS)
          .where({ workspace_id: workspace.id })
          .first();
        credits = billing?.credit_balance_cached ?? 0;
      }
    }

    const plan_tier = workspace
      ? await permissionService.getWorkspaceTier(workspace.id)
      : "free_starter";
    const permissions = await permissionService.getUserCombinedPermissions(
      user.role,
      memberRow?.member_role
    );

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
  public async verifyEmail(rawToken: string): Promise<boolean> {
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");

    const tokenRow = await DB(T.USER_TOKENS)
      .where({
        token_type: "otp",
        token_hash: tokenHash,
      })
      .whereNull("used_at")
      .whereNull("revoked_at")
      .where("expires_at", ">", DB.fn.now())
      .first();

    if (!tokenRow) {
      throw new HttpException(400, "Invalid or expired verification token.");
    }

    await DB.transaction(async (trx) => {
      await trx(T.USERS)
        .where({ id: tokenRow.user_id })
        .update({
          email_verified: true,
          email_verified_at: DB.fn.now(),
          updated_at: DB.fn.now(),
        });

      await trx(T.USER_TOKENS)
        .where({ id: tokenRow.id })
        .update({
          used_at: DB.fn.now(),
        });
    });

    return true;
  }

  /**
   * Request password reset token
   */
  public async forgotPassword(email: string): Promise<{ success: boolean; resetToken?: string }> {
    const normalizedEmail = email.toLowerCase().trim();
    const user = await DB(T.USERS)
      .where({ email: normalizedEmail, is_deleted: false })
      .first();

    if (!user) {
      // Don't leak whether email exists
      return { success: true };
    }

    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

    await DB(T.USER_TOKENS).insert({
      user_id: user.id,
      token_type: "password_reset",
      token_hash: tokenHash,
      expires_at: expiresAt,
      created_at: DB.fn.now(),
    });

    return {
      success: true,
      resetToken: rawToken, // Useful for testing / dev logs
    };
  }

  /**
   * Reset password with valid token
   */
  public async resetPassword(rawToken: string, newPassword: string): Promise<boolean> {
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");

    const tokenRow = await DB(T.USER_TOKENS)
      .where({
        token_type: "password_reset",
        token_hash: tokenHash,
      })
      .whereNull("used_at")
      .whereNull("revoked_at")
      .where("expires_at", ">", DB.fn.now())
      .first();

    if (!tokenRow) {
      throw new HttpException(400, "Invalid or expired reset token.");
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);

    await DB.transaction(async (trx) => {
      await trx(T.USERS)
        .where({ id: tokenRow.user_id })
        .update({
          password_hash: passwordHash,
          failed_login_attempts: 0,
          locked_until: null,
          updated_at: DB.fn.now(),
        });

      await trx(T.USER_TOKENS)
        .where({ id: tokenRow.id })
        .update({
          used_at: DB.fn.now(),
        });
    });

    return true;
  }

  /**
   * Step 1 of Sign-Up: Validate details, generate 6-digit OTP, store in database & cache, and send email
   */
  public async sendSignupOtp(input: RegisterInput): Promise<{ success: boolean; message: string }> {
    const { full_name, email, password, phone_number } = input;
    const normalizedEmail = email.toLowerCase().trim();

    // 1) Check existing user
    const existing = await DB(T.USERS)
      .where({ email: normalizedEmail })
      .andWhere({ is_deleted: false })
      .first();

    if (existing) {
      throw new HttpException(409, "An account with this email already exists. Please sign in instead.");
    }

    // 2) Hash password immediately so cleartext password is never cached or stored plainly
    const passwordHash = await bcrypt.hash(password, 10);

    // 3) Generate cryptographically secure 6-digit numeric OTP
    const otpCode = Math.floor(100000 + crypto.randomInt(0, 900000)).toString();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    // 4) Upsert into pending_signups table in database
    await DB(T.PENDING_SIGNUPS).where({ email: normalizedEmail }).delete();
    await DB(T.PENDING_SIGNUPS).insert({
      email: normalizedEmail,
      full_name: full_name.trim(),
      password_hash: passwordHash,
      phone_number: phone_number?.trim() || null,
      otp_code: otpCode,
      attempts: 0,
      expires_at: expiresAt,
      created_at: DB.fn.now(),
      updated_at: DB.fn.now(),
    });

    // Also store in fast cache layer
    const cacheKey = `signup_otp:${normalizedEmail}`;
    await CacheService.getInstance().set(
      cacheKey,
      {
        full_name: full_name.trim(),
        email: normalizedEmail,
        passwordHash,
        phone_number: phone_number?.trim() || null,
        otpCode,
        attempts: 0,
        createdAt: Date.now(),
      },
      600
    );

    // 5) Dispatch Email via Nodemailer
    const emailService = EmailService.getInstance();
    await emailService.sendOtpEmail(normalizedEmail, otpCode, full_name);

    return {
      success: true,
      message: `A 6-digit verification code has been sent to ${normalizedEmail}.`,
    };
  }

  /**
   * Resend 6-digit OTP code to email
   */
  public async resendSignupOtp(email: string): Promise<{ success: boolean; message: string }> {
    const normalizedEmail = email.toLowerCase().trim();
    const pending = await DB(T.PENDING_SIGNUPS).where({ email: normalizedEmail }).first();

    if (!pending) {
      // Check if user already exists
      const existing = await DB(T.USERS)
        .where({ email: normalizedEmail, is_deleted: false })
        .first();
      if (existing) {
        throw new HttpException(409, "Account already exists. Please sign in.");
      }
      throw new HttpException(400, "Registration session expired. Please re-enter your details.");
    }

    // Generate fresh 6-digit OTP
    const newOtp = Math.floor(100000 + crypto.randomInt(0, 900000)).toString();
    const newExpiresAt = new Date(Date.now() + 10 * 60 * 1000);

    await DB(T.PENDING_SIGNUPS)
      .where({ id: pending.id })
      .update({
        otp_code: newOtp,
        attempts: 0,
        expires_at: newExpiresAt,
        updated_at: DB.fn.now(),
      });

    // Update cache
    const cacheKey = `signup_otp:${normalizedEmail}`;
    await CacheService.getInstance().set(
      cacheKey,
      {
        ...pending,
        otpCode: newOtp,
        attempts: 0,
        createdAt: Date.now(),
      },
      600
    );

    // Dispatch fresh email
    const emailService = EmailService.getInstance();
    await emailService.sendOtpEmail(normalizedEmail, newOtp, pending.full_name);

    return {
      success: true,
      message: `A fresh 6-digit verification code has been sent to ${normalizedEmail}.`,
    };
  }

  /**
   * Step 2 of Sign-Up: Verify 6-digit OTP and provision user account, workspace, and credits
   */
  public async verifySignupOtp(input: {
    email: string;
    otp: string;
    ip?: string | null;
  }): Promise<{
    user: any;
    workspace: any;
    token: string;
    expiresInSeconds: number;
    credits: number;
  }> {
    const { email, otp, ip } = input;
    const normalizedEmail = email.toLowerCase().trim();
    const pending = await DB(T.PENDING_SIGNUPS).where({ email: normalizedEmail }).first();

    if (!pending) {
      throw new HttpException(400, "Verification code has expired or is invalid. Please request a new code.");
    }

    if (new Date(pending.expires_at).getTime() < Date.now()) {
      await DB(T.PENDING_SIGNUPS).where({ id: pending.id }).delete();
      throw new HttpException(400, "Verification code has expired. Please request a new code.");
    }

    if (Number(pending.attempts) >= 5) {
      await DB(T.PENDING_SIGNUPS).where({ id: pending.id }).delete();
      throw new HttpException(429, "Too many incorrect attempts. Please request a new verification code.");
    }

    if (String(pending.otp_code).trim() !== String(otp).trim()) {
      await DB(T.PENDING_SIGNUPS)
        .where({ id: pending.id })
        .update({
          attempts: Number(pending.attempts) + 1,
          updated_at: DB.fn.now(),
        });
      throw new HttpException(400, "Invalid verification code. Please check your email and try again.");
    }

    // OTP Verified! Delete pending record and clear cache
    await DB(T.PENDING_SIGNUPS).where({ id: pending.id }).delete();
    await CacheService.getInstance().del(`signup_otp:${normalizedEmail}`);

    // Atomic transaction to provision user, workspace, billing, and welcome credits
    const result = await DB.transaction(async (trx) => {
      // 1. Insert user with email_verified = true
      const [newUser] = await trx(T.USERS)
        .insert({
          full_name: pending.full_name,
          email: normalizedEmail,
          phone_number: pending.phone_number || null,
          password_hash: pending.password_hash,
          role: "customer",
          account_status: "active",
          email_verified: true,
          email_verified_at: DB.fn.now(),
          last_login_at: DB.fn.now(),
          last_login_ip: ip || null,
          created_at: DB.fn.now(),
          updated_at: DB.fn.now(),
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
      const [newWorkspace] = await trx(T.WORKSPACES)
        .insert({
          owner_user_id: newUser.id,
          name: `${pending.full_name}'s Workspace`,
          type: "personal",
          status: "active",
          created_at: DB.fn.now(),
          updated_at: DB.fn.now(),
        })
        .returning(["id", "name", "type", "status"]);

      // 3. Insert workspace membership (owner)
      await trx(T.WORKSPACE_MEMBERS).insert({
        workspace_id: newWorkspace.id,
        user_id: newUser.id,
        member_role: "owner",
        status: "active",
        joined_at: DB.fn.now(),
        created_at: DB.fn.now(),
        updated_at: DB.fn.now(),
      });

      // 4. Insert billing account with 50 initial free credits
      await trx(T.BILLING_ACCOUNTS).insert({
        workspace_id: newWorkspace.id,
        billing_mode: "credits",
        status: "active",
        currency: "INR",
        credit_balance_cached: 50,
        created_at: DB.fn.now(),
        updated_at: DB.fn.now(),
      });

      // 5. Record initial credit grant in credit_ledger
      await trx(T.CREDIT_LEDGER).insert({
        workspace_id: newWorkspace.id,
        user_id: newUser.id,
        entry_type: "grant",
        amount: 50,
        reference_type: "welcome_bonus",
        reference_id: `welcome-${newUser.id}`,
        description: "Welcome bonus: 50 free credits",
        created_at: DB.fn.now(),
      });

      // 6. Record user activity
      try {
        await trx(T.USER_ACTIVITY_LOGS).insert({
          user_id: newUser.id,
          workspace_id: newWorkspace.id,
          activity_type: "USER_SIGNUP",
          description: "Completed registration with email OTP verification",
          credits_used: 0,
          status: "success",
          created_at: DB.fn.now(),
        });
      } catch {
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
    const permissions = await permissionService.getUserCombinedPermissions(
      result.user.role,
      "owner"
    );

    const token = jwt.sign(
      {
        sub: result.user.id,
        email: result.user.email,
        role: result.user.role,
        workspace_id: result.workspace.id,
        member_role: "owner",
        client: "customer",
        plan_tier,
        permissions,
      },
      process.env.JWT_ACCESS_SECRET as string,
      { expiresIn }
    );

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

export default UsersService;
