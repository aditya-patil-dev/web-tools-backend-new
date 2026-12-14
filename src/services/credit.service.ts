// src/services/credit.service.ts
import DB, { T } from "../database/index.schema";
import HttpException from "../exceptions/HttpException";

export interface DeductCreditsInput {
  workspaceId: number;
  userId?: number | null;
  amount: number;
  referenceType: string;
  referenceId?: string;
  description: string;
  metadata?: Record<string, any>;
}

export interface GrantCreditsInput {
  workspaceId: number;
  userId?: number | null;
  amount: number;
  entryType?: "grant" | "purchase" | "refund" | "adjustment";
  referenceType: string;
  referenceId?: string;
  description: string;
  metadata?: Record<string, any>;
}

class CreditService {
  /**
   * Get current cached credit balance for a workspace
   */
  public async getBalance(workspaceId: number): Promise<number> {
    const billing = await DB(T.BILLING_ACCOUNTS)
      .where({ workspace_id: workspaceId })
      .first();

    return billing?.credit_balance_cached ?? 0;
  }

  /**
   * Check if workspace has at least `requiredCredits`
   */
  public async hasCredits(workspaceId: number, requiredCredits: number): Promise<boolean> {
    if (requiredCredits <= 0) return true;
    const balance = await this.getBalance(workspaceId);
    return balance >= requiredCredits;
  }

  /**
   * Atomically deduct credits from a workspace and log in credit_ledger
   */
  public async deductCredits(input: DeductCreditsInput): Promise<{
    success: boolean;
    remainingCredits: number;
    deducted: number;
  }> {
    const { workspaceId, userId, amount, referenceType, referenceId, description, metadata } = input;

    if (amount <= 0) {
      const current = await this.getBalance(workspaceId);
      return { success: true, remainingCredits: current, deducted: 0 };
    }

    return await DB.transaction(async (trx) => {
      // 1) Lock billing account row for update to prevent race conditions
      const billing = await trx(T.BILLING_ACCOUNTS)
        .where({ workspace_id: workspaceId })
        .forUpdate()
        .first();

      if (!billing) {
        throw new HttpException(404, "Billing account not found for this workspace.");
      }

      const currentBalance = billing.credit_balance_cached ?? 0;

      if (currentBalance < amount) {
        throw new HttpException(
          402,
          `Insufficient credits. Required: ${amount}, Available: ${currentBalance}. Please top up or upgrade.`
        );
      }

      const newBalance = currentBalance - amount;

      // 2) Update cached balance
      await trx(T.BILLING_ACCOUNTS)
        .where({ id: billing.id })
        .update({
          credit_balance_cached: newBalance,
          updated_at: DB.fn.now(),
        });

      // 3) Record entry in credit_ledger (amount stored as negative for deduction)
      await trx(T.CREDIT_LEDGER).insert({
        workspace_id: workspaceId,
        user_id: userId || null,
        entry_type: "usage",
        amount: -amount,
        reference_type: referenceType,
        reference_id: referenceId || null,
        description,
        metadata_json: metadata ? JSON.stringify(metadata) : null,
        created_at: DB.fn.now(),
      });

      // 4) Optionally record in usage_events if table exists
      try {
        await trx(T.USAGE_EVENTS).insert({
          workspace_id: workspaceId,
          user_id: userId || null,
          metric_key: referenceType,
          quantity: amount,
          created_at: DB.fn.now(),
        });
      } catch {
        // Non-blocking if usage_events has different constraint
      }

      // 5) Log in user_activity_logs for customer activity transparency
      try {
        await trx(T.USER_ACTIVITY_LOGS).insert({
          user_id: userId || null,
          workspace_id: workspaceId,
          activity_type: referenceType.toUpperCase(),
          target_query: metadata?.query || metadata?.domain || null,
          description: description,
          credits_used: amount,
          status: "success",
          metadata_json: metadata ? JSON.stringify(metadata) : null,
          created_at: DB.fn.now(),
        });
      } catch {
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
  public async grantCredits(input: GrantCreditsInput): Promise<{
    success: boolean;
    newBalance: number;
    granted: number;
  }> {
    const {
      workspaceId,
      userId,
      amount,
      entryType = "grant",
      referenceType,
      referenceId,
      description,
      metadata,
    } = input;

    if (amount <= 0) {
      const current = await this.getBalance(workspaceId);
      return { success: true, newBalance: current, granted: 0 };
    }

    return await DB.transaction(async (trx) => {
      let billing = await trx(T.BILLING_ACCOUNTS)
        .where({ workspace_id: workspaceId })
        .forUpdate()
        .first();

      if (!billing) {
        // Auto-create billing account if missing
        const [created] = await trx(T.BILLING_ACCOUNTS)
          .insert({
            workspace_id: workspaceId,
            billing_mode: "credits",
            status: "active",
            currency: "INR",
            credit_balance_cached: 0,
            created_at: DB.fn.now(),
            updated_at: DB.fn.now(),
          })
          .returning("*");
        billing = created;
      }

      const currentBalance = billing.credit_balance_cached ?? 0;
      const newBalance = currentBalance + amount;

      await trx(T.BILLING_ACCOUNTS)
        .where({ id: billing.id })
        .update({
          credit_balance_cached: newBalance,
          updated_at: DB.fn.now(),
        });

      await trx(T.CREDIT_LEDGER).insert({
        workspace_id: workspaceId,
        user_id: userId || null,
        entry_type: entryType,
        amount,
        reference_type: referenceType,
        reference_id: referenceId || null,
        description,
        metadata_json: metadata ? JSON.stringify(metadata) : null,
        created_at: DB.fn.now(),
      });

      return {
        success: true,
        newBalance,
        granted: amount,
      };
    });
  }
}

export default CreditService;
