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
// src/services/credit.service.ts
const index_schema_1 = __importStar(require("../database/index.schema"));
const HttpException_1 = __importDefault(require("../exceptions/HttpException"));
class CreditService {
    /**
     * Get current cached credit balance for a workspace
     */
    async getBalance(workspaceId) {
        var _a;
        const billing = await (0, index_schema_1.default)(index_schema_1.T.BILLING_ACCOUNTS)
            .where({ workspace_id: workspaceId })
            .first();
        return (_a = billing === null || billing === void 0 ? void 0 : billing.credit_balance_cached) !== null && _a !== void 0 ? _a : 0;
    }
    /**
     * Check if workspace has at least `requiredCredits`
     */
    async hasCredits(workspaceId, requiredCredits) {
        if (requiredCredits <= 0)
            return true;
        const balance = await this.getBalance(workspaceId);
        return balance >= requiredCredits;
    }
    /**
     * Atomically deduct credits from a workspace and log in credit_ledger
     */
    async deductCredits(input) {
        const { workspaceId, userId, amount, referenceType, referenceId, description, metadata } = input;
        if (amount <= 0) {
            const current = await this.getBalance(workspaceId);
            return { success: true, remainingCredits: current, deducted: 0 };
        }
        return await index_schema_1.default.transaction(async (trx) => {
            var _a;
            // 1) Lock billing account row for update to prevent race conditions
            const billing = await trx(index_schema_1.T.BILLING_ACCOUNTS)
                .where({ workspace_id: workspaceId })
                .forUpdate()
                .first();
            if (!billing) {
                throw new HttpException_1.default(404, "Billing account not found for this workspace.");
            }
            const currentBalance = (_a = billing.credit_balance_cached) !== null && _a !== void 0 ? _a : 0;
            if (currentBalance < amount) {
                throw new HttpException_1.default(402, `Insufficient credits. Required: ${amount}, Available: ${currentBalance}. Please top up or upgrade.`);
            }
            const newBalance = currentBalance - amount;
            // 2) Update cached balance
            await trx(index_schema_1.T.BILLING_ACCOUNTS)
                .where({ id: billing.id })
                .update({
                credit_balance_cached: newBalance,
                updated_at: index_schema_1.default.fn.now(),
            });
            // 3) Record entry in credit_ledger (amount stored as negative for deduction)
            await trx(index_schema_1.T.CREDIT_LEDGER).insert({
                workspace_id: workspaceId,
                user_id: userId || null,
                entry_type: "usage",
                amount: -amount,
                reference_type: referenceType,
                reference_id: referenceId || null,
                description,
                metadata_json: metadata ? JSON.stringify(metadata) : null,
                created_at: index_schema_1.default.fn.now(),
            });
            // 4) Optionally record in usage_events if table exists
            try {
                await trx(index_schema_1.T.USAGE_EVENTS).insert({
                    workspace_id: workspaceId,
                    user_id: userId || null,
                    metric_key: referenceType,
                    quantity: amount,
                    created_at: index_schema_1.default.fn.now(),
                });
            }
            catch (_b) {
                // Non-blocking if usage_events has different constraint
            }
            // 5) Log in user_activity_logs for customer activity transparency
            try {
                await trx(index_schema_1.T.USER_ACTIVITY_LOGS).insert({
                    user_id: userId || null,
                    workspace_id: workspaceId,
                    activity_type: referenceType.toUpperCase(),
                    target_query: (metadata === null || metadata === void 0 ? void 0 : metadata.query) || (metadata === null || metadata === void 0 ? void 0 : metadata.domain) || null,
                    description: description,
                    credits_used: amount,
                    status: "success",
                    metadata_json: metadata ? JSON.stringify(metadata) : null,
                    created_at: index_schema_1.default.fn.now(),
                });
            }
            catch (_c) {
                // Non-blocking
            }
            return {
                success: true,
                remainingCredits: newBalance,
                deducted: amount,
            };
        });
    }
    /**
     * Atomically grant or add credits to a workspace (purchases, bonuses, refunds)
     */
    async grantCredits(input) {
        const { workspaceId, userId, amount, entryType = "grant", referenceType, referenceId, description, metadata, } = input;
        if (amount <= 0) {
            const current = await this.getBalance(workspaceId);
            return { success: true, newBalance: current, granted: 0 };
        }
        return await index_schema_1.default.transaction(async (trx) => {
            var _a;
            let billing = await trx(index_schema_1.T.BILLING_ACCOUNTS)
                .where({ workspace_id: workspaceId })
                .forUpdate()
                .first();
            if (!billing) {
                // Auto-create billing account if missing
                const [created] = await trx(index_schema_1.T.BILLING_ACCOUNTS)
                    .insert({
                    workspace_id: workspaceId,
                    billing_mode: "credits",
                    status: "active",
                    currency: "INR",
                    credit_balance_cached: 0,
                    created_at: index_schema_1.default.fn.now(),
                    updated_at: index_schema_1.default.fn.now(),
                })
                    .returning("*");
                billing = created;
            }
            const currentBalance = (_a = billing.credit_balance_cached) !== null && _a !== void 0 ? _a : 0;
            const newBalance = currentBalance + amount;
            await trx(index_schema_1.T.BILLING_ACCOUNTS)
                .where({ id: billing.id })
                .update({
                credit_balance_cached: newBalance,
                updated_at: index_schema_1.default.fn.now(),
            });
            await trx(index_schema_1.T.CREDIT_LEDGER).insert({
                workspace_id: workspaceId,
                user_id: userId || null,
                entry_type: entryType,
                amount,
                reference_type: referenceType,
                reference_id: referenceId || null,
                description,
                metadata_json: metadata ? JSON.stringify(metadata) : null,
                created_at: index_schema_1.default.fn.now(),
            });
            return {
                success: true,
                newBalance,
                granted: amount,
            };
        });
    }
}
exports.default = CreditService;
//# sourceMappingURL=credit.service.js.map