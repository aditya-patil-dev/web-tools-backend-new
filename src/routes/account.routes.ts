// src/routes/account.routes.ts
import { Router } from "express";
import Route from "../interfaces/route.interface";
import AccountController from "../controllers/account.controllers";

class AccountRoute implements Route {
  public path = "/account";
  public router = Router();
  public accountController = new AccountController();

  constructor() {
    this.initializeRoutes();
  }

  private initializeRoutes() {
    // ── Profile & Billing Info ───────────────────────────────────────
    this.router.get("/profile", this.accountController.getProfile);
    this.router.put("/profile", this.accountController.updateProfile);
    this.router.post("/change-password", this.accountController.changePassword);

    // ── Invoices & Receipts ──────────────────────────────────────────
    this.router.get("/invoices", this.accountController.getInvoices);
    this.router.get("/invoices/:id", this.accountController.getInvoiceById);

    // ── Activity History & Credits Ledger ────────────────────────────
    this.router.get("/activity", this.accountController.getActivityLogs);
    this.router.get("/credit-ledger", this.accountController.getCreditLedger);
  }
}

export default AccountRoute;
