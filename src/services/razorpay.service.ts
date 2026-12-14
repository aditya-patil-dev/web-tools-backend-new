// src/services/razorpay.service.ts
import crypto from "crypto";
import Razorpay from "razorpay";
import DB, { T } from "../database/index.schema";
import HttpException from "../exceptions/HttpException";
import CreditService from "./credit.service";
import ActivityService from "./activity.service";

export interface PlanItem {
  id: string;
  code: string;
  plan_type: "subscription" | "credit_pack" | "addon";
  name: string;
  description: string;
  price_amount: number;
  price_currency: string;
  billing_interval?: "monthly" | "yearly" | null;
  included_credits: number;
  limits_json?: any;
  provider_price_id?: string | null;
  is_active: boolean;
}

const DEFAULT_PLANS: Partial<PlanItem>[] = [
  {
    code: "free_starter",
    plan_type: "subscription",
    name: "Free Starter",
    description: "Ideal for beginners testing keyword research & light SEO audits.",
    price_amount: 0,
    price_currency: "INR",
    billing_interval: "monthly",
    included_credits: 50,
    limits_json: {
      daily_searches: 5,
      max_tracked_keywords: 10,
      max_audit_pages: 50,
      export_pdf: false,
    },
    is_active: true,
  },
  {
    code: "pro_monthly",
    plan_type: "subscription",
    name: "Pro Marketer",
    description: "For freelance SEOs, bloggers, and growing businesses.",
    price_amount: 999,
    price_currency: "INR",
    billing_interval: "monthly",
    included_credits: 1000,
    limits_json: {
      daily_searches: 150,
      max_tracked_keywords: 200,
      max_audit_pages: 1000,
      export_pdf: true,
      competitor_analysis: true,
    },
    is_active: true,
  },
  {
    code: "agency_monthly",
    plan_type: "subscription",
    name: "Agency Suite",
    description: "Unlimited power for marketing teams and digital agencies.",
    price_amount: 2999,
    price_currency: "INR",
    billing_interval: "monthly",
    included_credits: 5000,
    limits_json: {
      daily_searches: 1000,
      max_tracked_keywords: 1000,
      max_audit_pages: 10000,
      export_pdf: true,
      white_label: true,
      team_members: 5,
    },
    is_active: true,
  },
  {
    code: "credit_pack_250",
    plan_type: "credit_pack",
    name: "250 Credit Top-Up",
    description: "One-time booster pack for on-demand audits and keyword crawls.",
    price_amount: 499,
    price_currency: "INR",
    billing_interval: null,
    included_credits: 250,
    limits_json: {},
    is_active: true,
  },
  {
    code: "credit_pack_1000",
    plan_type: "credit_pack",
    name: "1,000 Credit Top-Up",
    description: "High-value bulk credit pack with no expiration date.",
    price_amount: 1499,
    price_currency: "INR",
    billing_interval: null,
    included_credits: 1000,
    limits_json: {},
    is_active: true,
  },
];

class RazorpayService {
  private razorpayClient: Razorpay | null = null;
  private creditService = new CreditService();
  private activityService = new ActivityService();

  constructor() {
    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;

    if (keyId && keySecret) {
      this.razorpayClient = new Razorpay({
        key_id: keyId,
        key_secret: keySecret,
      });
    }
  }

  /**
   * Seed default plans if table is empty
   */
  public async ensureDefaultPlans(): Promise<void> {
    const count = await DB(T.PLANS).count("id as total").first();
    const total = Number(count?.total ?? 0);

    if (total === 0) {
      for (const p of DEFAULT_PLANS) {
        await DB(T.PLANS).insert({
          code: p.code,
          plan_type: p.plan_type,
          name: p.name,
          description: p.description,
          price_amount: p.price_amount,
          price_currency: p.price_currency || "INR",
          billing_interval: p.billing_interval,
          included_credits: p.included_credits,
          limits_json: JSON.stringify(p.limits_json || {}),
          is_active: true,
          created_at: DB.fn.now(),
          updated_at: DB.fn.now(),
        });
      }
    }
  }

  /**
   * Get all active plans
   */
  public async getActivePlans(): Promise<PlanItem[]> {
    await this.ensureDefaultPlans();

    const plans = await DB(T.PLANS)
      .where({ is_active: true })
      .orderBy("price_amount", "asc");

    return plans.map((p) => ({
      ...p,
      price_amount: Number(p.price_amount),
      included_credits: Number(p.included_credits),
    }));
  }

  /**
   * Create Razorpay Order for one-time credit pack or plan purchase
   */
  public async createOrder(
    workspaceId: number,
    userId: number,
    planCode: string
  ): Promise<{
    orderId: string;
    amount: number;
    currency: string;
    keyId: string;
    plan: PlanItem;
    isSimulated?: boolean;
  }> {
    await this.ensureDefaultPlans();

    const plan = await DB(T.PLANS).where({ code: planCode, is_active: true }).first();
    if (!plan) {
      throw new HttpException(404, `Plan '${planCode}' not found.`);
    }

    const amountInPaise = Math.round(Number(plan.price_amount) * 100);
    const currency = plan.price_currency || "INR";
    const receipt = `rcpt_${workspaceId}_${Date.now()}`;

    // If Razorpay API credentials are not set, provide simulated sandbox order
    if (!this.razorpayClient || !process.env.RAZORPAY_KEY_ID) {
      const simulatedOrderId = `order_sim_${crypto.randomBytes(8).toString("hex")}`;
      return {
        orderId: simulatedOrderId,
        amount: amountInPaise,
        currency,
        keyId: "rzp_test_simulated_key",
        plan: {
          ...plan,
          price_amount: Number(plan.price_amount),
        },
        isSimulated: true,
      };
    }

    try {
      const order = await this.razorpayClient.orders.create({
        amount: amountInPaise,
        currency,
        receipt,
        notes: {
          workspaceId: String(workspaceId),
          userId: String(userId),
          planCode,
        },
      });

      return {
        orderId: order.id,
        amount: Number(order.amount),
        currency: order.currency,
        keyId: process.env.RAZORPAY_KEY_ID,
        plan: {
          ...plan,
          price_amount: Number(plan.price_amount),
        },
      };
    } catch (err: any) {
      throw new HttpException(500, `Failed to initialize Razorpay order: ${err.message}`);
    }
  }

  /**
   * Verify Razorpay Payment Signature and execute credit grant / subscription activation
   */
  public async verifyPayment(
    workspaceId: number,
    userId: number,
    payload: {
      orderId: string;
      paymentId: string;
      signature?: string;
      planCode: string;
    }
  ): Promise<{
    success: boolean;
    message: string;
    creditsGranted: number;
    newBalance: number;
    invoiceNumber?: string;
  }> {
    const { orderId, paymentId, signature, planCode } = payload;

    const plan = await DB(T.PLANS).where({ code: planCode, is_active: true }).first();
    if (!plan) {
      throw new HttpException(404, `Plan '${planCode}' not found.`);
    }

    const isSimulated = orderId.startsWith("order_sim_") || !process.env.RAZORPAY_KEY_SECRET;

    if (!isSimulated) {
      const keySecret = process.env.RAZORPAY_KEY_SECRET!;
      const expectedSignature = crypto
        .createHmac("sha256", keySecret)
        .update(`${orderId}|${paymentId}`)
        .digest("hex");

      if (expectedSignature !== signature) {
        throw new HttpException(400, "Invalid payment signature. Transaction verification failed.");
      }
    }

    // Process plan activation
    const creditsToGrant = Number(plan.included_credits || 0);

    // If subscription plan, update subscription record
    if (plan.plan_type === "subscription") {
      const existingSub = await DB(T.SUBSCRIPTIONS)
        .where({ workspace_id: workspaceId })
        .first();

      const periodStart = new Date();
      const periodEnd = new Date();
      if (plan.billing_interval === "yearly") {
        periodEnd.setFullYear(periodEnd.getFullYear() + 1);
      } else {
        periodEnd.setMonth(periodEnd.getMonth() + 1);
      }

      if (existingSub) {
        await DB(T.SUBSCRIPTIONS)
          .where({ id: existingSub.id })
          .update({
            plan_code: plan.code,
            provider: "razorpay",
            provider_subscription_id: paymentId,
            status: "active",
            current_period_start: periodStart,
            current_period_end: periodEnd,
            updated_at: DB.fn.now(),
          });
      } else {
        await DB(T.SUBSCRIPTIONS).insert({
          workspace_id: workspaceId,
          plan_code: plan.code,
          provider: "razorpay",
          provider_subscription_id: paymentId,
          status: "active",
          current_period_start: periodStart,
          current_period_end: periodEnd,
          created_at: DB.fn.now(),
          updated_at: DB.fn.now(),
        });
      }

      // Update billing mode
      await DB(T.BILLING_ACCOUNTS)
        .where({ workspace_id: workspaceId })
        .update({
          billing_mode: "subscription",
          updated_at: DB.fn.now(),
        });
    }

    // Grant credits
    const grantResult = await this.creditService.grantCredits({
      workspaceId,
      userId,
      amount: creditsToGrant,
      entryType: "purchase",
      referenceType: `razorpay_${plan.plan_type}`,
      referenceId: paymentId || orderId,
      description: `Purchased ${plan.name} (${creditsToGrant} Credits)`,
      metadata: { orderId, paymentId, planCode },
    });

    // ── Generate Sequential Invoice ─────────────────────────────────
    let invoiceNumber = "";
    try {
      const year = new Date().getFullYear();
      const countRes = await DB(T.INVOICES).count("id as total").first();
      const seq = Number(countRes?.total || 0) + 1;
      invoiceNumber = `FT-${year}-${String(seq).padStart(4, "0")}`;

      // Fetch user profile and billing profile if available
      const user = await DB(T.USERS).where({ id: userId }).first();
      const billingProfile = await DB(T.USER_BILLING_PROFILES)
        .where({ user_id: userId })
        .first();

      const amountPaid = Number(plan.price_amount);
      const subtotal = Math.round((amountPaid / 1.18) * 100) / 100;
      const taxAmount = Math.round((amountPaid - subtotal) * 100) / 100;

      await DB(T.INVOICES).insert({
        invoice_number: invoiceNumber,
        user_id: userId,
        workspace_id: workspaceId,
        plan_code: plan.code,
        plan_name: plan.name,
        amount_paid: amountPaid,
        subtotal: subtotal,
        tax_amount: taxAmount,
        currency: plan.price_currency || "INR",
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
        payment_method: "razorpay",
        status: "paid",
        billing_name: user?.full_name || "Valued Customer",
        billing_email: billingProfile?.billing_email || user?.email || null,
        billing_phone: billingProfile?.billing_phone || user?.phone_number || null,
        company_name: billingProfile?.company_name || null,
        gstin: billingProfile?.gstin || null,
        billing_address: billingProfile
          ? JSON.stringify({
              address_line1: billingProfile.address_line1,
              address_line2: billingProfile.address_line2,
              city: billingProfile.city,
              state: billingProfile.state,
              postal_code: billingProfile.postal_code,
              country: billingProfile.country,
            })
          : null,
        created_at: DB.fn.now(),
        updated_at: DB.fn.now(),
      });
    } catch (invErr) {
      console.error("Failed to generate invoice record:", invErr);
    }

    // ── Log Activity in user_activity_logs ───────────────────────────
    await this.activityService.logActivity({
      userId,
      workspaceId,
      activityType: plan.plan_type === "subscription" ? "PLAN_UPGRADE" : "CREDIT_PURCHASE",
      targetQuery: plan.code,
      description: `Purchased ${plan.name} (₹${plan.price_amount}) - Granted ${creditsToGrant} credits${
        invoiceNumber ? ` [Invoice #${invoiceNumber}]` : ""
      }`,
      creditsUsed: 0,
      metadataJson: {
        orderId,
        paymentId,
        planCode,
        invoiceNumber,
        amount: plan.price_amount,
        creditsGranted: creditsToGrant,
      },
    });

    return {
      success: true,
      message: `Payment verified! ${creditsToGrant} credits have been added to your workspace.`,
      creditsGranted: creditsToGrant,
      newBalance: grantResult.newBalance,
      invoiceNumber,
    };
  }

  /**
   * Handle Razorpay Webhooks
   */
  public async handleWebhook(rawBody: string, signature: string): Promise<boolean> {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;

    if (webhookSecret) {
      const expectedSignature = crypto
        .createHmac("sha256", webhookSecret)
        .update(rawBody)
        .digest("hex");

      if (expectedSignature !== signature) {
        throw new HttpException(400, "Invalid webhook signature.");
      }
    }

    let event: any;
    try {
      event = JSON.parse(rawBody);
    } catch {
      throw new HttpException(400, "Invalid webhook payload JSON.");
    }

    const eventName = event?.event;
    console.log(`[Razorpay Webhook] Received event: ${eventName}`);

    switch (eventName) {
      case "payment.captured": {
        const payment = event.payload?.payment?.entity;
        const notes = payment?.notes || {};
        const workspaceId = Number(notes.workspaceId);
        const planCode = notes.planCode;

        if (workspaceId && planCode) {
          console.log(`[Razorpay Webhook] Auto-confirming payment ${payment.id} for workspace ${workspaceId}`);
        }
        break;
      }
      case "subscription.charged": {
        const sub = event.payload?.subscription?.entity;
        const notes = sub?.notes || {};
        const workspaceId = Number(notes.workspaceId);
        const planCode = notes.planCode;

        if (workspaceId && planCode) {
          const plan = await DB(T.PLANS).where({ code: planCode }).first();
          if (plan) {
            await this.creditService.grantCredits({
              workspaceId,
              amount: Number(plan.included_credits || 0),
              entryType: "grant",
              referenceType: "subscription_renewal",
              referenceId: sub.id,
              description: `Subscription renewal grant: ${plan.name}`,
            });
          }
        }
        break;
      }
      case "subscription.cancelled":
      case "subscription.halted": {
        const sub = event.payload?.subscription?.entity;
        if (sub?.id) {
          await DB(T.SUBSCRIPTIONS)
            .where({ provider_subscription_id: sub.id })
            .update({
              status: eventName === "subscription.halted" ? "past_due" : "canceled",
              updated_at: DB.fn.now(),
            });
        }
        break;
      }
      default:
        console.log(`[Razorpay Webhook] Unhandled event type: ${eventName}`);
    }

    return true;
  }
}

export default RazorpayService;
