// src/services/permission.service.ts
import DB, { T } from "../database/index.schema";
import CacheService from "./cache.service";

export const TIER_ORDER: Record<string, number> = {
  anonymous: 0,
  free_starter: 1,
  pro_monthly: 2,
  agency_monthly: 3,
};

export const WORKSPACE_ROLE_PERMISSIONS: Record<string, string[]> = {
  owner: [
    "workspace:billing_manage",
    "workspace:members_manage",
    "workspace:projects_create",
    "workspace:projects_delete",
    "workspace:audits_run",
    "projects:view",
    "projects:edit",
    "projects:delete",
  ],
  admin: [
    "workspace:members_manage",
    "workspace:projects_create",
    "workspace:projects_delete",
    "workspace:audits_run",
    "projects:view",
    "projects:edit",
  ],
  member: [
    "workspace:projects_create",
    "workspace:audits_run",
    "projects:view",
    "projects:edit",
  ],
  viewer: [
    "projects:view",
  ],
};

export class PermissionService {
  private cache = CacheService.getInstance();

  /**
   * Fetch all permissions assigned to a given system role
   */
  public async getRolePermissions(roleCode: string): Promise<string[]> {
    if (roleCode === "super_admin") {
      const all = await DB(T.PERMISSIONS).select("code");
      return all.map((p) => p.code);
    }

    const cacheKey = `rbac:role_perms:${roleCode}`;
    const cached = await this.cache.get<string[]>(cacheKey);
    if (cached) return cached;

    const rows = await DB(T.ROLE_PERMISSIONS)
      .join(T.ROLES, `${T.ROLE_PERMISSIONS}.role_id`, `${T.ROLES}.id`)
      .join(T.PERMISSIONS, `${T.ROLE_PERMISSIONS}.permission_id`, `${T.PERMISSIONS}.id`)
      .where(`${T.ROLES}.code`, roleCode)
      .select(`${T.PERMISSIONS}.code`);

    const perms = rows.map((r) => r.code);
    await this.cache.set(cacheKey, perms, 3600); // 1 hour cache
    return perms;
  }

  /**
   * Resolve active subscription plan tier for a workspace
   */
  public async getWorkspaceTier(workspaceId?: number | null): Promise<string> {
    if (!workspaceId) return "free_starter";

    const cacheKey = `rbac:ws_tier:${workspaceId}`;
    const cached = await this.cache.get<string>(cacheKey);
    if (cached) return cached;

    const sub = await DB(T.SUBSCRIPTIONS)
      .where({ workspace_id: workspaceId })
      .whereIn("status", ["active", "trialing"])
      .orderBy("id", "desc")
      .first();

    const tier = sub?.plan_code || "free_starter";
    await this.cache.set(cacheKey, tier, 300); // 5 min TTL
    return tier;
  }

  /**
   * Get full combined permissions for a user given their system role and workspace role
   */
  public async getUserCombinedPermissions(
    role: string,
    memberRole?: string | null
  ): Promise<string[]> {
    const rolePerms = await this.getRolePermissions(role);
    const wsPerms = memberRole ? WORKSPACE_ROLE_PERMISSIONS[memberRole] || [] : [];
    return Array.from(new Set([...rolePerms, ...wsPerms]));
  }

  /**
   * Check if current tier meets or exceeds required minimum tier
   */
  public hasTierAccess(currentTier: string, minTier: string): boolean {
    const currentLevel = TIER_ORDER[currentTier] ?? 1;
    const requiredLevel = TIER_ORDER[minTier] ?? 1;
    return currentLevel >= requiredLevel;
  }

  /**
   * Invalidate permissions cache (e.g. after role or permission updates)
   */
  public async invalidateRoleCache(roleCode: string): Promise<void> {
    await this.cache.del(`rbac:role_perms:${roleCode}`);
  }

  /**
   * Invalidate workspace tier cache (e.g. after plan upgrade/downgrade)
   */
  public async invalidateWorkspaceTierCache(workspaceId: number): Promise<void> {
    await this.cache.del(`rbac:ws_tier:${workspaceId}`);
  }
}

export default new PermissionService();
