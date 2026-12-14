// src/routes/billing.routes.ts
import { Router } from "express";
import Route from "../interfaces/route.interface";
import BillingController from "../controllers/billing.controllers";
import requireFeature from "../middlewares/feature.middleware";

class BillingRoute implements Route {
  public path = "/billing";
  public router = Router();
  public billingController = new BillingController();

  constructor() {
    this.initializeRoutes();
  }

  private initializeRoutes() {
    // ── Public Pricing Plans ──────────────────────────────────────────
    this.router.get("/plans", this.billingController.getPlans);

    // ── Public Webhook Ingestion ──────────────────────────────────────
    this.router.post("/webhook", this.billingController.webhook);

    // ── Protected Workspace Subscription & Checkout ───────────────────
    this.router.get("/status", this.billingController.getStatus);

    this.router.post(
      "/create-order",
      requireFeature("BILLING_RAZORPAY"),
      this.billingController.createOrder
    );

    this.router.post(
      "/verify-payment",
      requireFeature("BILLING_RAZORPAY"),
      this.billingController.verifyPayment
    );
  }
}

export default BillingRoute;
