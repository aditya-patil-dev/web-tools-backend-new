// src/services/plan-entitlement.service.ts
import DB, { T } from "../database/index.schema";
import CacheService from "./cache.service";

export interface PlanMatrixResponse {
  plan: {
    id: number;
    code: string;
    name: string;
    price_amount: number;
    price_currency: string;
    included_credits: number;
    is_active: boolean;
  };
  tools: {
    id: number;
    title: string;
    slug: string;
    category_slug: string;
    is_assigned: boolean;
  }[];
  services: Record<string, boolean>;
  quotas: Record<string, number>;
}

export class PlanEntitlementService {
  private cache = CacheService.getInstance();

  /**
   * Resolve a plan's database ID and Code safely
   */
  private async resolvePlan(planIdentifier: string | number): Promise<{ id: number; code: string } | null> {
    const query = DB(T.PLANS);
    if (typeof planIdentifier === "number" || !isNaN(Number(planIdentifier))) {
      query.where({ id: Number(planIdentifier) });
    } else {
      query.where({ code: String(planIdentifier) });
    }
    const plan = await query.select("id", "code").first();
    return plan ? { id: Number(plan.id), code: plan.code } : null;
  }

  // ──────────────────────────────────────────────────────────────────────────
  // 1. TOOL ACCESS & ENTITLEMENTS (RUNTIME CHECKS)
  // ──────────────────────────────────────────────────────────────────────────

  /**
   * Fetch all allowed tool slugs for a given plan code with caching
   */
  public async getAllowedToolsForPlan(planCode: string): Promise<string[]> {
    const cacheKey = `plan_entitlements:tools:${planCode}`;
    const cached = await this.cache.get<string[]>(cacheKey);
    if (cached) return cached;

    const rows = await DB(T.PLAN_TOOLS)
      .join(T.PLANS, `${T.PLAN_TOOLS}.plan_id`, `${T.PLANS}.id`)
      .join(T.TOOLS, `${T.PLAN_TOOLS}.tool_id`, `${T.TOOLS}.id`)
      .where(`${T.PLANS}.code`, planCode)
      .andWhere(`${T.PLAN_TOOLS}.is_active`, true)
      .select(`${T.TOOLS}.slug`);

    const slugs = rows.map((r) => r.slug);
    await this.cache.set(cacheKey, slugs, 3600); // 1 hour TTL
    return slugs;
  }

  /**
   * Check if a specific tool slug is allowed for a plan
   */
  public async isToolAllowedForPlan(planCode: string, toolSlug: string): Promise<boolean> {
    const allowedSlugs = await this.getAllowedToolsForPlan(planCode);
    return allowedSlugs.includes(toolSlug);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // 2. CORE SEO PLATFORM SERVICES GATING
  // ──────────────────────────────────────────────────────────────────────────

  /**
   * Fetch all enabled service flags for a plan code with caching
   */
  public async getPlanServices(planCode: string): Promise<Record<string, boolean>> {
    const cacheKey = `plan_entitlements:services:${planCode}`;
    const cached = await this.cache.get<Record<string, boolean>>(cacheKey);
    if (cached) return cached;

    const rows = await DB(T.PLAN_SERVICES)
      .join(T.PLANS, `${T.PLAN_SERVICES}.plan_id`, `${T.PLANS}.id`)
      .where(`${T.PLANS}.code`, planCode)
      .select(`${T.PLAN_SERVICES}.service_code`, `${T.PLAN_SERVICES}.is_enabled`);

    const servicesMap: Record<string, boolean> = {};
    for (const r of rows) {
      servicesMap[r.service_code] = Boolean(r.is_enabled);
    }

    await this.cache.set(cacheKey, servicesMap, 3600);
    return servicesMap;
  }

  /**
   * Check if a specific core SEO service is enabled for a plan
   */
  public async isServiceEnabled(planCode: string, serviceCode: string): Promise<boolean> {
    const services = await this.getPlanServices(planCode);
    return Boolean(services[serviceCode]);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // 3. PLAN QUOTAS & CAPACITY LIMITS
  // ──────────────────────────────────────────────────────────────────────────

  /**
   * Fetch all quotas for a plan code with caching
   */
  public async getPlanQuotas(planCode: string): Promise<Record<string, number>> {
    const cacheKey = `plan_entitlements:quotas:${planCode}`;
    const cached = await this.cache.get<Record<string, number>>(cacheKey);
    if (cached) return cached;

    const rows = await DB(T.PLAN_QUOTAS)
      .join(T.PLANS, `${T.PLAN_QUOTAS}.plan_id`, `${T.PLANS}.id`)
      .where(`${T.PLANS}.code`, planCode)
      .select(`${T.PLAN_QUOTAS}.quota_key`, `${T.PLAN_QUOTAS}.quota_value`);

    const quotasMap: Record<string, number> = {};
    for (const r of rows) {
      quotasMap[r.quota_key] = Number(r.quota_value);
    }

    await this.cache.set(cacheKey, quotasMap, 3600);
    return quotasMap;
  }

  /**
   * Get a specific quota value (e.g. 'max_projects', 'max_tracked_keywords')
   */
  public async getPlanQuota(
    planCode: string,
    quotaKey: string,
    defaultValue: number = 0
  ): Promise<number> {
    const quotas = await this.getPlanQuotas(planCode);
    return quotas[quotaKey] ?? defaultValue;
  }

  // ──────────────────────────────────────────────────────────────────────────
  // 4. SUPER ADMIN PLAN MATRIX MANAGEMENT
  // ──────────────────────────────────────────────────────────────────────────

  /**
   * Full matrix view of all tools, services, and quotas for a plan
   */
  public async getPlanMatrix(planIdentifier: string | number): Promise<PlanMatrixResponse> {
    const plan = await this.resolvePlan(planIdentifier);
    if (!plan) throw new Error("Plan not found");

    const planRow = await DB(T.PLANS).where({ id: plan.id }).first();
    const allTools = await DB(T.TOOLS)
      .select("id", "title", "slug", "category_slug")
      .orderBy("sort_order", "asc")
      .orderBy("id", "asc");

    const assignedTools = await DB(T.PLAN_TOOLS)
      .where({ plan_id: plan.id, is_active: true })
      .select("tool_id");
    const assignedSet = new Set(assignedTools.map((r) => Number(r.tool_id)));

    const toolsList = allTools.map((t) => ({
      id: Number(t.id),
      title: t.title,
      slug: t.slug,
      category_slug: t.category_slug,
      is_assigned: assignedSet.has(Number(t.id)),
    }));

    const services = await this.getPlanServices(plan.code);
    const quotas = await this.getPlanQuotas(plan.code);

    return {
      plan: {
        id: Number(planRow.id),
        code: planRow.code,
        name: planRow.name,
        price_amount: Number(planRow.price_amount),
        price_currency: planRow.price_currency,
        included_credits: Number(planRow.included_credits || 0),
        is_active: Boolean(planRow.is_active),
      },
      tools: toolsList,
      services,
      quotas,
    };
  }

  /**
   * Bulk update tool assignments for a plan
   */
  public async updatePlanTools(planIdentifier: string | number, toolIds: number[]): Promise<void> {
    const plan = await this.resolvePlan(planIdentifier);
    if (!plan) throw new Error("Plan not found");

    await DB.transaction(async (trx) => {
      // 1. Remove current assignments
      await trx(T.PLAN_TOOLS).where({ plan_id: plan.id }).delete();

      // 2. Insert new assignments
      if (toolIds.length > 0) {
        const rows = toolIds.map((toolId) => ({
          plan_id: plan.id,
          tool_id: toolId,
          is_active: true,
          created_at: DB.fn.now(),
          updated_at: DB.fn.now(),
        }));
        await trx(T.PLAN_TOOLS).insert(rows);
      }
    });

    await this.invalidatePlanCache(plan.code);
  }

  /**
   * Update core SEO services configuration for a plan
   */
  public async updatePlanServices(
    planIdentifier: string | number,
    services: Record<string, boolean>
  ): Promise<void> {
    const plan = await this.resolvePlan(planIdentifier);
    if (!plan) throw new Error("Plan not found");

    await DB.transaction(async (trx) => {
      for (const [serviceCode, isEnabled] of Object.entries(services)) {
        await trx(T.PLAN_SERVICES)
          .insert({
            plan_id: plan.id,
            service_code: serviceCode,
            is_enabled: isEnabled,
            updated_at: DB.fn.now(),
          })
          .onConflict(["plan_id", "service_code"])
          .merge(["is_enabled", "updated_at"]);
      }
    });

    await this.invalidatePlanCache(plan.code);
  }

  /**
   * Update numerical quotas for a plan
   */
  public async updatePlanQuotas(
    planIdentifier: string | number,
    quotas: Record<string, number>
  ): Promise<void> {
    const plan = await this.resolvePlan(planIdentifier);
    if (!plan) throw new Error("Plan not found");

    await DB.transaction(async (trx) => {
      for (const [quotaKey, quotaValue] of Object.entries(quotas)) {
        await trx(T.PLAN_QUOTAS)
          .insert({
            plan_id: plan.id,
            quota_key: quotaKey,
            quota_value: quotaValue,
            updated_at: DB.fn.now(),
          })
          .onConflict(["plan_id", "quota_key"])
          .merge(["quota_value", "updated_at"]);
      }
    });

    await this.invalidatePlanCache(plan.code);
  }

  /**
   * Check which plans have access to a specific tool ID
   */
  public async getToolPlans(toolId: number): Promise<{ plan_id: number; plan_code: string; plan_name: string; is_assigned: boolean }[]> {
    const allPlans = await DB(T.PLANS).select("id", "code", "name").where({ is_active: true });
    const assignedRows = await DB(T.PLAN_TOOLS).where({ tool_id: toolId, is_active: true }).select("plan_id");
    const assignedSet = new Set(assignedRows.map((r) => Number(r.plan_id)));

    return allPlans.map((p) => ({
      plan_id: Number(p.id),
      plan_code: p.code,
      plan_name: p.name,
      is_assigned: assignedSet.has(Number(p.id)),
    }));
  }

  /**
   * Invalidate all cached data for a plan code
   */
  public async invalidatePlanCache(planCode: string): Promise<void> {
    await this.cache.del(`plan_entitlements:tools:${planCode}`);
    await this.cache.del(`plan_entitlements:services:${planCode}`);
    await this.cache.del(`plan_entitlements:quotas:${planCode}`);
  }
}

export default new PlanEntitlementService();
