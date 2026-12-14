"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
// src/routes/account.routes.ts
const express_1 = require("express");
const account_controllers_1 = __importDefault(require("../controllers/account.controllers"));
class AccountRoute {
    constructor() {
        this.path = "/account";
        this.router = (0, express_1.Router)();
        this.accountController = new account_controllers_1.default();
        this.initializeRoutes();
    }
    initializeRoutes() {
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
exports.default = AccountRoute;
//# sourceMappingURL=account.routes.js.map