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
// src/services/razorpay.service.ts
const crypto_1 = __importDefault(require("crypto"));
const razorpay_1 = __importDefault(require("razorpay"));
const index_schema_1 = __importStar(require("../database/index.schema"));
const HttpException_1 = __importDefault(require("../exceptions/HttpException"));
const credit_service_1 = __importDefault(require("./credit.service"));
const activity_service_1 = __importDefault(require("./activity.service"));
const DEFAULT_PLANS = [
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
    constructor() {
        this.razorpayClient = null;
        this.creditService = new credit_service_1.default();
        this.activityService = new activity_service_1.default();
        const keyId = process.env.RAZORPAY_KEY_ID;
        const keySecret = process.env.RAZORPAY_KEY_SECRET;
        if (keyId && keySecret) {
            this.razorpayClient = new razorpay_1.default({
                key_id: keyId,
                key_secret: keySecret,
            });
        }
    }
    /**
     * Seed default plans if table is empty
     */
    async ensureDefaultPlans() {
        var _a;
        const count = await (0, index_schema_1.default)(index_schema_1.T.PLANS).count("id as total").first();
        const total = Number((_a = count === null || count === void 0 ? void 0 : count.total) !== null && _a !== void 0 ? _a : 0);
        if (total === 0) {
            for (const p of DEFAULT_PLANS) {
                await (0, index_schema_1.default)(index_schema_1.T.PLANS).insert({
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
                    created_at: index_schema_1.default.fn.now(),
                    updated_at: index_schema_1.default.fn.now(),
                });
            }
        }
    }
    /**
     * Get all active plans
     */
    async getActivePlans() {
        await this.ensureDefaultPlans();
        const plans = await (0, index_schema_1.default)(index_schema_1.T.PLANS)
            .where({ is_active: true })
            .orderBy("price_amount", "asc");
        return plans.map((p) => (Object.assign(Object.assign({}, p), { price_amount: Number(p.price_amount), included_credits: Number(p.included_credits) })));
    }
    /**
     * Create Razorpay Order for one-time credit pack or plan purchase
     */
    async createOrder(workspaceId, userId, planCode) {
        await this.ensureDefaultPlans();
        const plan = await (0, index_schema_1.default)(index_schema_1.T.PLANS).where({ code: planCode, is_active: true }).first();
        if (!plan) {
            throw new HttpException_1.default(404, `Plan '${planCode}' not found.`);
        }
        const amountInPaise = Math.round(Number(plan.price_amount) * 100);
        const currency = plan.price_currency || "INR";
        const receipt = `rcpt_${workspaceId}_${Date.now()}`;
        // If Razorpay API credentials are not set, provide simulated sandbox order
        if (!this.razorpayClient || !process.env.RAZORPAY_KEY_ID) {
            const simulatedOrderId = `order_sim_${crypto_1.default.randomBytes(8).toString("hex")}`;
            return {
                orderId: simulatedOrderId,
                amount: amountInPaise,
                currency,
                keyId: "rzp_test_simulated_key",
                plan: Object.assign(Object.assign({}, plan), { price_amount: Number(plan.price_amount) }),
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
                plan: Object.assign(Object.assign({}, plan), { price_amount: Number(plan.price_amount) }),
            };
        }
        catch (err) {
            throw new HttpException_1.default(500, `Failed to initialize Razorpay order: ${err.message}`);
        }
    }
    /**
     * Verify Razorpay Payment Signature and execute credit grant / subscription activation
     */
    async verifyPayment(workspaceId, userId, payload) {
        const { orderId, paymentId, signature, planCode } = payload;
        const plan = await (0, index_schema_1.default)(index_schema_1.T.PLANS).where({ code: planCode, is_active: true }).first();
        if (!plan) {
            throw new HttpException_1.default(404, `Plan '${planCode}' not found.`);
        }
        const isSimulated = orderId.startsWith("order_sim_") || !process.env.RAZORPAY_KEY_SECRET;
        if (!isSimulated) {
            const keySecret = process.env.RAZORPAY_KEY_SECRET;
            const expectedSignature = crypto_1.default
                .createHmac("sha256", keySecret)
                .update(`${orderId}|${paymentId}`)
                .digest("hex");
            if (expectedSignature !== signature) {
                throw new HttpException_1.default(400, "Invalid payment signature. Transaction verification failed.");
            }
        }
        // Process plan activation
        const creditsToGrant = Number(plan.included_credits || 0);
        // If subscription plan, update subscription record
        if (plan.plan_type === "subscription") {
            const existingSub = await (0, index_schema_1.default)(index_schema_1.T.SUBSCRIPTIONS)
                .where({ workspace_id: workspaceId })
                .first();
            const periodStart = new Date();
            const periodEnd = new Date();
            if (plan.billing_interval === "yearly") {
                periodEnd.setFullYear(periodEnd.getFullYear() + 1);
            }
            else {
                periodEnd.setMonth(periodEnd.getMonth() + 1);
            }
            if (existingSub) {
                await (0, index_schema_1.default)(index_schema_1.T.SUBSCRIPTIONS)
                    .where({ id: existingSub.id })
                    .update({
                    plan_code: plan.code,
                    provider: "razorpay",
                    provider_subscription_id: paymentId,
                    status: "active",
                    current_period_start: periodStart,
                    current_period_end: periodEnd,
                    updated_at: index_schema_1.default.fn.now(),
                });
            }
            else {
                await (0, index_schema_1.default)(index_schema_1.T.SUBSCRIPTIONS).insert({
                    workspace_id: workspaceId,
                    plan_code: plan.code,
                    provider: "razorpay",
                    provider_subscription_id: paymentId,
                    status: "active",
                    current_period_start: periodStart,
                    current_period_end: periodEnd,
                    created_at: index_schema_1.default.fn.now(),
                    updated_at: index_schema_1.default.fn.now(),
                });
            }
            // Update billing mode
            await (0, index_schema_1.default)(index_schema_1.T.BILLING_ACCOUNTS)
                .where({ workspace_id: workspaceId })
                .update({
                billing_mode: "subscription",
                updated_at: index_schema_1.default.fn.now(),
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
            const countRes = await (0, index_schema_1.default)(index_schema_1.T.INVOICES).count("id as total").first();
            const seq = Number((countRes === null || countRes === void 0 ? void 0 : countRes.total) || 0) + 1;
            invoiceNumber = `FT-${year}-${String(seq).padStart(4, "0")}`;
            // Fetch user profile and billing profile if available
            const user = await (0, index_schema_1.default)(index_schema_1.T.USERS).where({ id: userId }).first();
            const billingProfile = await (0, index_schema_1.default)(index_schema_1.T.USER_BILLING_PROFILES)
                .where({ user_id: userId })
                .first();
            const amountPaid = Number(plan.price_amount);
            const subtotal = Math.round((amountPaid / 1.18) * 100) / 100;
            const taxAmount = Math.round((amountPaid - subtotal) * 100) / 100;
            await (0, index_schema_1.default)(index_schema_1.T.INVOICES).insert({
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
                billing_name: (user === null || user === void 0 ? void 0 : user.full_name) || "Valued Customer",
                billing_email: (billingProfile === null || billingProfile === void 0 ? void 0 : billingProfile.billing_email) || (user === null || user === void 0 ? void 0 : user.email) || null,
                billing_phone: (billingProfile === null || billingProfile === void 0 ? void 0 : billingProfile.billing_phone) || (user === null || user === void 0 ? void 0 : user.phone_number) || null,
                company_name: (billingProfile === null || billingProfile === void 0 ? void 0 : billingProfile.company_name) || null,
                gstin: (billingProfile === null || billingProfile === void 0 ? void 0 : billingProfile.gstin) || null,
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
                created_at: index_schema_1.default.fn.now(),
                updated_at: index_schema_1.default.fn.now(),
            });
        }
        catch (invErr) {
            console.error("Failed to generate invoice record:", invErr);
        }
        // ── Log Activity in user_activity_logs ───────────────────────────
        await this.activityService.logActivity({
            userId,
            workspaceId,
            activityType: plan.plan_type === "subscription" ? "PLAN_UPGRADE" : "CREDIT_PURCHASE",
            targetQuery: plan.code,
            description: `Purchased ${plan.name} (₹${plan.price_amount}) - Granted ${creditsToGrant} credits${invoiceNumber ? ` [Invoice #${invoiceNumber}]` : ""}`,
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
    async handleWebhook(rawBody, signature) {
        var _a, _b, _c, _d, _e, _f;
        const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
        if (webhookSecret) {
            const expectedSignature = crypto_1.default
                .createHmac("sha256", webhookSecret)
                .update(rawBody)
                .digest("hex");
            if (expectedSignature !== signature) {
                throw new HttpException_1.default(400, "Invalid webhook signature.");
            }
        }
        let event;
        try {
            event = JSON.parse(rawBody);
        }
        catch (_g) {
            throw new HttpException_1.default(400, "Invalid webhook payload JSON.");
        }
        const eventName = event === null || event === void 0 ? void 0 : event.event;
        console.log(`[Razorpay Webhook] Received event: ${eventName}`);
        switch (eventName) {
            case "payment.captured": {
                const payment = (_b = (_a = event.payload) === null || _a === void 0 ? void 0 : _a.payment) === null || _b === void 0 ? void 0 : _b.entity;
                const notes = (payment === null || payment === void 0 ? void 0 : payment.notes) || {};
                const workspaceId = Number(notes.workspaceId);
                const planCode = notes.planCode;
                if (workspaceId && planCode) {
                    console.log(`[Razorpay Webhook] Auto-confirming payment ${payment.id} for workspace ${workspaceId}`);
                }
                break;
            }
            case "subscription.charged": {
                const sub = (_d = (_c = event.payload) === null || _c === void 0 ? void 0 : _c.subscription) === null || _d === void 0 ? void 0 : _d.entity;
                const notes = (sub === null || sub === void 0 ? void 0 : sub.notes) || {};
                const workspaceId = Number(notes.workspaceId);
                const planCode = notes.planCode;
                if (workspaceId && planCode) {
                    const plan = await (0, index_schema_1.default)(index_schema_1.T.PLANS).where({ code: planCode }).first();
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
                const sub = (_f = (_e = event.payload) === null || _e === void 0 ? void 0 : _e.subscription) === null || _f === void 0 ? void 0 : _f.entity;
                if (sub === null || sub === void 0 ? void 0 : sub.id) {
                    await (0, index_schema_1.default)(index_schema_1.T.SUBSCRIPTIONS)
                        .where({ provider_subscription_id: sub.id })
                        .update({
                        status: eventName === "subscription.halted" ? "past_due" : "canceled",
                        updated_at: index_schema_1.default.fn.now(),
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
exports.default = RazorpayService;
//# sourceMappingURL=razorpay.service.js.map