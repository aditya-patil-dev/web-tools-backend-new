// src/controllers/billing.controllers.ts
import { NextFunction, Request, Response } from "express";
import RazorpayService from "../services/razorpay.service";
import CreditService from "../services/credit.service";
import HttpException from "../exceptions/HttpException";
import DB, { T } from "../database/index.schema";

class BillingController {
  public razorpayService = new RazorpayService();
  public creditService = new CreditService();

  /**
   * GET /api/v1/billing/plans
   */
  public getPlans = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const plans = await this.razorpayService.getActivePlans();
      res.status(200).json({
        success: true,
        data: plans,
      });
    } catch (error) {
      next(error);
    }
  };

  /**
   * GET /api/v1/billing/status
   */
  public getStatus = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const workspaceId = (req as any).user?.workspace_id;
      if (!workspaceId) {
        throw new HttpException(401, "Workspace context required");
      }

      const balance = await this.creditService.getBalance(workspaceId);
      const subscription = await DB(T.SUBSCRIPTIONS)
        .where({ workspace_id: workspaceId })
        .first();

      let planDetails = null;
      if (subscription?.plan_code) {
        planDetails = await DB(T.PLANS)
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
                plan_name: planDetails?.name || subscription.plan_code,
                status: subscription.status,
                current_period_start: subscription.current_period_start,
                current_period_end: subscription.current_period_end,
              }
            : null,
        },
      });
    } catch (error) {
      next(error);
    }
  };

  /**
   * POST /api/v1/billing/create-order
   */
  public createOrder = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const workspaceId = (req as any).user?.workspace_id;
      const userId = (req as any).user?.id;
      const { plan_code } = req.body;

      if (!workspaceId || !userId) {
        throw new HttpException(401, "Unauthorized");
      }
      if (!plan_code) {
        throw new HttpException(400, "plan_code is required");
      }

      const order = await this.razorpayService.createOrder(
        workspaceId,
        userId,
        plan_code
      );

      res.status(200).json({
        success: true,
        data: order,
      });
    } catch (error) {
      next(error);
    }
  };

  /**
   * POST /api/v1/billing/verify-payment
   */
  public verifyPayment = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const workspaceId = (req as any).user?.workspace_id;
      const userId = (req as any).user?.id;
      const { razorpay_order_id, razorpay_payment_id, razorpay_signature, plan_code } = req.body;

      if (!workspaceId || !userId) {
        throw new HttpException(401, "Unauthorized");
      }
      if (!razorpay_order_id || !razorpay_payment_id || !plan_code) {
        throw new HttpException(400, "orderId, paymentId and plan_code are required");
      }

      const result = await this.razorpayService.verifyPayment(
        workspaceId,
        userId,
        {
          orderId: razorpay_order_id,
          paymentId: razorpay_payment_id,
          signature: razorpay_signature,
          planCode: plan_code,
        }
      );

      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };

  /**
   * POST /api/v1/billing/webhook
   */
  public webhook = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const signature = (req.headers["x-razorpay-signature"] as string) || "";
      const rawBody = typeof req.body === "string" ? req.body : JSON.stringify(req.body);

      await this.razorpayService.handleWebhook(rawBody, signature);

      res.status(200).json({ status: "ok" });
    } catch (error) {
      next(error);
    }
  };
}

export default BillingController;
