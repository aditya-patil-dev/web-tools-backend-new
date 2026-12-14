// src/controllers/account.controllers.ts
import { NextFunction, Request, Response } from "express";
import bcrypt from "bcrypt";
import DB, { T } from "../database/index.schema";
import HttpException from "../exceptions/HttpException";
import ActivityService from "../services/activity.service";
import CreditService from "../services/credit.service";

class AccountController {
  private activityService = new ActivityService();
  private creditService = new CreditService();

  /**
   * Helper to extract user & workspace id from request
   */
  private getAuthContext(req: Request): { userId: number; workspaceId: number } {
    const user = (req as any).user;
    if (!user?.id) {
      throw new HttpException(401, "Authentication required");
    }
    const userId = Number(user.id);
    const workspaceId = Number(user.workspace_id || 0);
    return { userId, workspaceId };
  }

  /**
   * GET /api/v1/account/profile
   * Return full account profile, subscription, credit balance, and billing details
   */
  public getProfile = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { userId, workspaceId } = this.getAuthContext(req);

      // 1. User info
      const user = await DB(T.USERS)
        .where({ id: userId, is_deleted: false })
        .select(
          "id",
          "full_name",
          "email",
          "phone_number",
          "role",
          "account_status",
          "email_verified",
          "created_at",
          "last_login_at"
        )
        .first();

      if (!user) {
        throw new HttpException(404, "User profile not found");
      }

      // 2. Billing Profile (Company, GSTIN, Address)
      const billingProfile = await DB(T.USER_BILLING_PROFILES)
        .where({ user_id: userId })
        .first();

      // 3. Workspace & Credits
      let workspace: any = null;
      let creditBalance = 0;
      let effectiveWorkspaceId = workspaceId;

      if (!effectiveWorkspaceId) {
        const member = await DB(T.WORKSPACE_MEMBERS)
          .where({ user_id: userId, status: "active" })
          .orderBy("id", "asc")
          .first();
        if (member) effectiveWorkspaceId = member.workspace_id;
      }

      if (effectiveWorkspaceId) {
        workspace = await DB(T.WORKSPACES)
          .where({ id: effectiveWorkspaceId, status: "active" })
          .first();

        creditBalance = await this.creditService.getBalance(effectiveWorkspaceId);
      }

      // 4. Current Subscription
      let subscription: any = null;
      let planDetails: any = null;

      if (effectiveWorkspaceId) {
        subscription = await DB(T.SUBSCRIPTIONS)
          .where({ workspace_id: effectiveWorkspaceId })
          .orderBy("id", "desc")
          .first();

        if (subscription?.plan_code) {
          planDetails = await DB(T.PLANS)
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
            ? {
                ...subscription,
                plan: planDetails,
              }
            : {
                status: "active",
                plan_code: "free_starter",
                plan: planDetails,
              },
          creditBalance,
        },
      });
    } catch (error) {
      next(error);
    }
  };

  /**
   * PUT /api/v1/account/profile
   * Update name, phone, company, GSTIN, and business address
   */
  public updateProfile = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { userId, workspaceId } = this.getAuthContext(req);
      const {
        full_name,
        phone_number,
        company_name,
        gstin,
        billing_email,
        billing_phone,
        address_line1,
        address_line2,
        city,
        state,
        postal_code,
        country,
      } = req.body;

      // 1. Update basic user details
      const userUpdate: any = { updated_at: DB.fn.now() };
      if (full_name !== undefined) userUpdate.full_name = String(full_name).trim();
      if (phone_number !== undefined) userUpdate.phone_number = String(phone_number).trim();

      await DB(T.USERS).where({ id: userId }).update(userUpdate);

      // 2. Upsert billing profile
      const existingProfile = await DB(T.USER_BILLING_PROFILES)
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
        updated_at: DB.fn.now(),
      };

      let effectiveWorkspaceId = workspaceId;
      const validWs = effectiveWorkspaceId
        ? await DB(T.WORKSPACES).where({ id: effectiveWorkspaceId }).first()
        : null;

      if (!validWs) {
        const member = await DB(T.WORKSPACE_MEMBERS)
          .where({ user_id: userId, status: "active" })
          .orderBy("id", "asc")
          .first();
        if (member) effectiveWorkspaceId = Number(member.workspace_id);
      }

      if (existingProfile) {
        await DB(T.USER_BILLING_PROFILES)
          .where({ user_id: userId })
          .update(profilePayload);
      } else {
        await DB(T.USER_BILLING_PROFILES).insert({
          user_id: userId,
          workspace_id: effectiveWorkspaceId,
          ...profilePayload,
          created_at: DB.fn.now(),
        });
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
    } catch (error) {
      next(error);
    }
  };

  /**
   * POST /api/v1/account/change-password
   */
  public changePassword = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { userId, workspaceId } = this.getAuthContext(req);
      const { currentPassword, newPassword } = req.body;

      if (!currentPassword || !newPassword) {
        throw new HttpException(400, "Current and new password are required");
      }

      if (String(newPassword).length < 6) {
        throw new HttpException(400, "New password must be at least 6 characters long");
      }

      const user = await DB(T.USERS).where({ id: userId }).first();
      if (!user || !user.password_hash) {
        throw new HttpException(404, "User account not found");
      }

      const isMatch = await bcrypt.compare(currentPassword, user.password_hash);
      if (!isMatch) {
        throw new HttpException(400, "Incorrect current password");
      }

      const salt = await bcrypt.genSalt(10);
      const newHash = await bcrypt.hash(newPassword, salt);

      await DB(T.USERS).where({ id: userId }).update({
        password_hash: newHash,
        updated_at: DB.fn.now(),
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
    } catch (error) {
      next(error);
    }
  };

  /**
   * GET /api/v1/account/invoices
   * List all invoices for the workspace/user
   */
  public getInvoices = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { userId, workspaceId } = this.getAuthContext(req);

      let query = DB(T.INVOICES);
      if (workspaceId) {
        query = query.where({ workspace_id: workspaceId });
      } else {
        query = query.where({ user_id: userId });
      }

      const invoices = await query.orderBy("created_at", "desc");

      res.status(200).json({
        success: true,
        data: invoices.map((inv) => ({
          ...inv,
          amount_paid: Number(inv.amount_paid),
          subtotal: Number(inv.subtotal),
          tax_amount: Number(inv.tax_amount),
          billing_address:
            typeof inv.billing_address === "string"
              ? JSON.parse(inv.billing_address)
              : inv.billing_address,
        })),
      });
    } catch (error) {
      next(error);
    }
  };

  /**
   * GET /api/v1/account/invoices/:id
   * Get single invoice receipt details
   */
  public getInvoiceById = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { userId, workspaceId } = this.getAuthContext(req);
      const invoiceId = req.params.id;

      const invoice = await DB(T.INVOICES)
        .where({ id: invoiceId })
        .andWhere((builder) => {
          if (workspaceId) {
            builder.where({ workspace_id: workspaceId }).orWhere({ user_id: userId });
          } else {
            builder.where({ user_id: userId });
          }
        })
        .first();

      if (!invoice) {
        throw new HttpException(404, "Invoice not found or access denied");
      }

      res.status(200).json({
        success: true,
        data: {
          ...invoice,
          amount_paid: Number(invoice.amount_paid),
          subtotal: Number(invoice.subtotal),
          tax_amount: Number(invoice.tax_amount),
          billing_address:
            typeof invoice.billing_address === "string"
              ? JSON.parse(invoice.billing_address)
              : invoice.billing_address,
        },
      });
    } catch (error) {
      next(error);
    }
  };

  /**
   * GET /api/v1/account/activity
   * User activity log with pagination
   */
  public getActivityLogs = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { userId, workspaceId } = this.getAuthContext(req);
      const page = Number(req.query.page || 1);
      const limit = Number(req.query.limit || 20);
      const activityType = req.query.type as string | undefined;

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
    } catch (error) {
      next(error);
    }
  };

  /**
   * GET /api/v1/account/credit-ledger
   * Credit balance transactions history
   */
  public getCreditLedger = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { workspaceId } = this.getAuthContext(req);
      const limit = Number(req.query.limit || 50);

      const records = await DB(T.CREDIT_LEDGER)
        .where({ workspace_id: workspaceId })
        .orderBy("created_at", "desc")
        .limit(limit);

      res.status(200).json({
        success: true,
        data: records.map((r) => ({
          ...r,
          amount: Number(r.amount),
          balance_after: r.balance_after ? Number(r.balance_after) : null,
          metadata:
            typeof r.metadata === "string"
              ? JSON.parse(r.metadata)
              : r.metadata,
        })),
      });
    } catch (error) {
      next(error);
    }
  };
}

export default AccountController;
