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
const razorpay_service_1 = __importDefault(require("../services/razorpay.service"));
const credit_service_1 = __importDefault(require("../services/credit.service"));
const HttpException_1 = __importDefault(require("../exceptions/HttpException"));
const index_schema_1 = __importStar(require("../database/index.schema"));
class BillingController {
    constructor() {
        this.razorpayService = new razorpay_service_1.default();
        this.creditService = new credit_service_1.default();
        /**
         * GET /api/v1/billing/plans
         */
        this.getPlans = async (_req, res, next) => {
            try {
                const plans = await this.razorpayService.getActivePlans();
                res.status(200).json({
                    success: true,
                    data: plans,
                });
            }
            catch (error) {
                next(error);
            }
        };
        /**
         * GET /api/v1/billing/status
         */
        this.getStatus = async (req, res, next) => {
            var _a;
            try {
                const workspaceId = (_a = req.user) === null || _a === void 0 ? void 0 : _a.workspace_id;
                if (!workspaceId) {
                    throw new HttpException_1.default(401, "Workspace context required");
                }
                const balance = await this.creditService.getBalance(workspaceId);
                const subscription = await (0, index_schema_1.default)(index_schema_1.T.SUBSCRIPTIONS)
                    .where({ workspace_id: workspaceId })
                    .first();
                let planDetails = null;
                if (subscription === null || subscription === void 0 ? void 0 : subscription.plan_code) {
                    planDetails = await (0, index_schema_1.default)(index_schema_1.T.PLANS)
                        .where({ code: subscription.plan_code })
                        .first();
                }
                res.status(200).json({
                    success: true,
                    data: {
                        workspace_id: workspaceId,
                        credits: balance,
                        subscription: subscription
                            ? {
                                plan_code: subscription.plan_code,
                                plan_name: (planDetails === null || planDetails === void 0 ? void 0 : planDetails.name) || subscription.plan_code,
                                status: subscription.status,
                                current_period_start: subscription.current_period_start,
                                current_period_end: subscription.current_period_end,
                            }
                            : null,
                    },
                });
            }
            catch (error) {
                next(error);
            }
        };
        /**
         * POST /api/v1/billing/create-order
         */
        this.createOrder = async (req, res, next) => {
            var _a, _b;
            try {
                const workspaceId = (_a = req.user) === null || _a === void 0 ? void 0 : _a.workspace_id;
                const userId = (_b = req.user) === null || _b === void 0 ? void 0 : _b.id;
                const { plan_code } = req.body;
                if (!workspaceId || !userId) {
                    throw new HttpException_1.default(401, "Unauthorized");
                }
                if (!plan_code) {
                    throw new HttpException_1.default(400, "plan_code is required");
                }
                const order = await this.razorpayService.createOrder(workspaceId, userId, plan_code);
                res.status(200).json({
                    success: true,
                    data: order,
                });
            }
            catch (error) {
                next(error);
            }
        };
        /**
         * POST /api/v1/billing/verify-payment
         */
        this.verifyPayment = async (req, res, next) => {
            var _a, _b;
            try {
                const workspaceId = (_a = req.user) === null || _a === void 0 ? void 0 : _a.workspace_id;
                const userId = (_b = req.user) === null || _b === void 0 ? void 0 : _b.id;
                const { razorpay_order_id, razorpay_payment_id, razorpay_signature, plan_code } = req.body;
                if (!workspaceId || !userId) {
                    throw new HttpException_1.default(401, "Unauthorized");
                }
                if (!razorpay_order_id || !razorpay_payment_id || !plan_code) {
                    throw new HttpException_1.default(400, "orderId, paymentId and plan_code are required");
                }
                const result = await this.razorpayService.verifyPayment(workspaceId, userId, {
                    orderId: razorpay_order_id,
                    paymentId: razorpay_payment_id,
                    signature: razorpay_signature,
                    planCode: plan_code,
                });
                res.status(200).json(result);
            }
            catch (error) {
                next(error);
            }
        };
        /**
         * POST /api/v1/billing/webhook
         */
        this.webhook = async (req, res, next) => {
            try {
                const signature = req.headers["x-razorpay-signature"] || "";
                const rawBody = typeof req.body === "string" ? req.body : JSON.stringify(req.body);
                await this.razorpayService.handleWebhook(rawBody, signature);
                res.status(200).json({ status: "ok" });
            }
            catch (error) {
                next(error);
            }
        };
    }
}
exports.default = BillingController;
//# sourceMappingURL=billing.controllers.js.map