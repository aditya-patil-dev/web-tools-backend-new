"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
// src/routes/billing.routes.ts
const express_1 = require("express");
const billing_controllers_1 = __importDefault(require("../controllers/billing.controllers"));
const feature_middleware_1 = __importDefault(require("../middlewares/feature.middleware"));
class BillingRoute {
    constructor() {
        this.path = "/billing";
        this.router = (0, express_1.Router)();
        this.billingController = new billing_controllers_1.default();
        this.initializeRoutes();
    }
    initializeRoutes() {
        // ── Public Pricing Plans ──────────────────────────────────────────
        this.router.get("/plans", this.billingController.getPlans);
        // ── Public Webhook Ingestion ──────────────────────────────────────
        this.router.post("/webhook", this.billingController.webhook);
        // ── Protected Workspace Subscription & Checkout ───────────────────
        this.router.get("/status", this.billingController.getStatus);
        this.router.post("/create-order", (0, feature_middleware_1.default)("BILLING_RAZORPAY"), this.billingController.createOrder);
        this.router.post("/verify-payment", (0, feature_middleware_1.default)("BILLING_RAZORPAY"), this.billingController.verifyPayment);
    }
}
exports.default = BillingRoute;
//# sourceMappingURL=billing.routes.js.map