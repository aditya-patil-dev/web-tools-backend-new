// src/services/activity.service.ts
import DB, { T } from "../database/index.schema";

export interface LogActivityParams {
  userId?: number;
  workspaceId?: number;
  activityType: string;
  targetQuery?: string;
  description: string;
  creditsUsed?: number;
  ipAddress?: string;
  userAgent?: string;
  executionTimeMs?: number;
  status?: string;
  metadataJson?: any;
}

export class ActivityService {
  /**
   * Record a user or tool activity event asynchronously without blocking caller
   */
  public async logActivity(params: LogActivityParams): Promise<void> {
    try {
      await DB(T.USER_ACTIVITY_LOGS).insert({
        user_id: params.userId || null,
        workspace_id: params.workspaceId || null,
        activity_type: params.activityType,
        target_query: params.targetQuery || null,
        description: params.description,
        credits_used: params.creditsUsed ?? 0,
        ip_address: params.ipAddress || null,
        user_agent: params.userAgent ? params.userAgent.substring(0, 300) : null,
        execution_time_ms: params.executionTimeMs ?? null,
        status: params.status || "success",
        metadata_json: params.metadataJson ? JSON.stringify(params.metadataJson) : null,
        created_at: DB.fn.now(),
      });
    } catch (err) {
      console.error("Failed to log activity event:", err);
      // Non-blocking catch so business logic never fails due to logging
    }
  }

  /**
   * Get paginated activity history for a workspace / user
   */
  public async getActivities(
    workspaceId: number,
    options: {
      userId?: number;
      page?: number;
      limit?: number;
      activityType?: string;
    } = {}
  ): Promise<{
    items: any[];
    pagination: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
    };
  }> {
    const page = Math.max(1, Number(options.page || 1));
    const limit = Math.min(100, Math.max(1, Number(options.limit || 20)));
    const offset = (page - 1) * limit;

    let query = DB(T.USER_ACTIVITY_LOGS).where({ workspace_id: workspaceId });

    if (options.userId) {
      query = query.andWhere({ user_id: options.userId });
    }

    if (options.activityType && options.activityType !== "ALL") {
      query = query.andWhere({ activity_type: options.activityType });
    }

    const countRes = await query.clone().count("id as total").first();
    const total = Number(countRes?.total || 0);

    const items = await query
      .clone()
      .orderBy("created_at", "desc")
      .limit(limit)
      .offset(offset);

    return {
      items: items.map((item) => ({
        ...item,
        metadata_json:
          typeof item.metadata_json === "string"
            ? JSON.parse(item.metadata_json)
            : item.metadata_json,
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get summary statistics of user activities
   */
  public async getActivityStats(workspaceId: number): Promise<{
    totalActivities: number;
    totalCreditsConsumed: number;
    recentActionCount: number;
  }> {
    const totalRes = await DB(T.USER_ACTIVITY_LOGS)
      .where({ workspace_id: workspaceId })
      .count("id as total")
      .sum("credits_used as total_credits")
      .first();

    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const recentRes = await DB(T.USER_ACTIVITY_LOGS)
      .where({ workspace_id: workspaceId })
      .where("created_at", ">=", thirtyDaysAgo)
      .count("id as total")
      .first();

    return {
      totalActivities: Number(totalRes?.total || 0),
      totalCreditsConsumed: Number(totalRes?.total_credits || 0),
      recentActionCount: Number(recentRes?.total || 0),
    };
  }
}

export default ActivityService;
