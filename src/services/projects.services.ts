// src/services/projects.services.ts
import DB from "../database/index.schema";
import HttpException from "../exceptions/HttpException";
import { RankWorker } from "../workers/rank.worker";
import { AuditWorker } from "../workers/audit.worker";
import QueueManager from "../queues/queue.manager";

export interface ProjectSettings {
  agencyName?: string;
  agencyLogoUrl?: string;
  reportTitle?: string;
  emailAlerts?: boolean;
  alertEmail?: string;
  primaryColor?: string;
}

export interface CreateProjectDTO {
  domain: string;
  projectName?: string;
  country?: string;
  keywords?: string[];
  settings?: ProjectSettings;
}

export class ProjectsService {
  private queueManager: QueueManager;

  constructor() {
    this.queueManager = QueueManager.getInstance();
  }

  /**
   * Normalize domain string
   */
  private cleanDomain(raw: string): string {
    return raw
      .replace(/^https?:\/\//i, "")
      .replace(/\/.*$/, "")
      .trim()
      .toLowerCase();
  }

  /**
   * Create a new SEO Project for a workspace
   */
  public async createProject(workspaceId: number, data: CreateProjectDTO) {
    if (!data.domain) {
      throw new HttpException(400, "Domain name is required.");
    }

    const domain = this.cleanDomain(data.domain);
    const projectName =
      data.projectName?.trim() ||
      domain.charAt(0).toUpperCase() + domain.slice(1).split(".")[0] + " Project";
    const country = data.country || "us";
    const settings = data.settings || {
      agencyName: "Fusiontools Agency",
      emailAlerts: true,
      reportTitle: "SEO Performance & Technical Audit Report",
    };

    // Check if domain already tracked in this workspace
    const existing = await DB("seo_projects")
      .where({ workspace_id: workspaceId, domain_name: domain })
      .first();

    if (existing) {
      throw new HttpException(409, `Project for '${domain}' already exists in your workspace.`);
    }

    // Insert project
    const [project] = await DB("seo_projects")
      .insert({
        workspace_id: workspaceId,
        domain_name: domain,
        project_name: projectName,
        target_country: country,
        health_score: 82, // Initial benchmark score
        average_rank: 0,
        tracked_keywords_count: 0,
        settings_json: JSON.stringify(settings),
        last_crawled_at: DB.fn.now(),
        last_rank_checked_at: DB.fn.now(),
        created_at: DB.fn.now(),
        updated_at: DB.fn.now(),
      })
      .returning("*");

    // Add initial keywords if provided
    const keywords = (data.keywords || [])
      .map((k) => k.trim())
      .filter(Boolean)
      .slice(0, 50);

    if (keywords.length > 0) {
      await this.addKeywords(workspaceId, Number(project.id), keywords);
    }

    return this.getProjectById(workspaceId, Number(project.id));
  }

  /**
   * List all projects for a workspace
   */
  public async getProjects(workspaceId: number) {
    const projects = await DB("seo_projects")
      .where({ workspace_id: workspaceId })
      .orderBy("created_at", "desc");

    return projects.map((p) => ({
      ...p,
      settings: typeof p.settings_json === "string" ? JSON.parse(p.settings_json) : p.settings_json || {},
    }));
  }

  /**
   * Get single project details including keywords and latest audit
   */
  public async getProjectById(workspaceId: number, projectId: number) {
    const project = await DB("seo_projects")
      .where({ id: projectId, workspace_id: workspaceId })
      .first();

    if (!project) {
      throw new HttpException(404, "Project not found or access denied.");
    }

    const keywords = await DB("seo_tracked_keywords")
      .where({ project_id: projectId })
      .orderBy("latest_rank", "asc");

    // Fetch latest audit report if any exists
    const latestAudit = await DB("seo_audit_reports")
      .where({ workspace_id: workspaceId })
      .andWhere("target_url", "like", `%${project.domain_name}%`)
      .orderBy("created_at", "desc")
      .first();

    return {
      project: {
        ...project,
        settings:
          typeof project.settings_json === "string"
            ? JSON.parse(project.settings_json)
            : project.settings_json || {},
      },
      keywords: keywords.map((k) => ({
        ...k,
        serp_features:
          typeof k.serp_features_json === "string"
            ? JSON.parse(k.serp_features_json)
            : k.serp_features_json || {},
      })),
      latestAudit: latestAudit
        ? {
            ...latestAudit,
            issues_breakdown:
              typeof latestAudit.issues_breakdown_json === "string"
                ? JSON.parse(latestAudit.issues_breakdown_json)
                : latestAudit.issues_breakdown_json || {},
          }
        : null,
    };
  }

  /**
   * Add keywords to an existing project
   */
  public async addKeywords(workspaceId: number, projectId: number, keywords: string[]) {
    const project = await DB("seo_projects")
      .where({ id: projectId, workspace_id: workspaceId })
      .first();

    if (!project) {
      throw new HttpException(404, "Project not found.");
    }

    const cleanKeywords = Array.from(
      new Set(keywords.map((k) => k.trim()).filter((k) => k.length > 0))
    );

    // Existing keywords
    const existingKws = await DB("seo_tracked_keywords")
      .where({ project_id: projectId })
      .pluck("keyword");

    const newKws = cleanKeywords.filter((k) => !existingKws.includes(k));

    if (newKws.length === 0) {
      return { addedCount: 0 };
    }

    const insertRows = newKws.map((kw) => {
      const estimatedRank = RankWorker.estimateRankForDomain(project.domain_name, kw);
      const prevRank = estimatedRank ? Math.max(1, estimatedRank + Math.floor(Math.random() * 5) - 2) : null;
      const change = prevRank && estimatedRank ? prevRank - estimatedRank : 0;

      return {
        project_id: projectId,
        keyword: kw,
        target_url: estimatedRank ? `https://${project.domain_name}/${kw.replace(/\s+/g, "-")}` : null,
        latest_rank: estimatedRank,
        previous_rank: prevRank,
        change,
        serp_features_json: JSON.stringify({
          featuredSnippet: estimatedRank !== null && estimatedRank <= 3 && kw.includes("how"),
          peopleAlsoAsk: true,
          localPack: kw.includes("near me") || kw.includes("best"),
          videoCarousel: kw.includes("guide") || kw.includes("tutorial"),
        }),
        last_checked_at: DB.fn.now(),
        created_at: DB.fn.now(),
        updated_at: DB.fn.now(),
      };
    });

    await DB("seo_tracked_keywords").insert(insertRows);

    // Recalculate stats for project
    await this.recalculateProjectStats(projectId);

    return { addedCount: newKws.length };
  }

  /**
   * Delete keyword from project
   */
  public async deleteKeyword(workspaceId: number, projectId: number, keywordId: number) {
    const project = await DB("seo_projects")
      .where({ id: projectId, workspace_id: workspaceId })
      .first();

    if (!project) {
      throw new HttpException(404, "Project not found.");
    }

    await DB("seo_tracked_keywords")
      .where({ id: keywordId, project_id: projectId })
      .delete();

    await this.recalculateProjectStats(projectId);
    return { success: true };
  }

  /**
   * Delete entire project
   */
  public async deleteProject(workspaceId: number, projectId: number) {
    const deleted = await DB("seo_projects")
      .where({ id: projectId, workspace_id: workspaceId })
      .delete();

    if (!deleted) {
      throw new HttpException(404, "Project not found.");
    }

    return { success: true };
  }

  /**
   * Update project settings (agency branding, title, alerts)
   */
  public async updateProjectSettings(
    workspaceId: number,
    projectId: number,
    settings: ProjectSettings,
    projectName?: string
  ) {
    const project = await DB("seo_projects")
      .where({ id: projectId, workspace_id: workspaceId })
      .first();

    if (!project) {
      throw new HttpException(404, "Project not found.");
    }

    const currentSettings =
      typeof project.settings_json === "string"
        ? JSON.parse(project.settings_json)
        : project.settings_json || {};

    const updatedSettings = { ...currentSettings, ...settings };

    const updatePayload: any = {
      settings_json: JSON.stringify(updatedSettings),
      updated_at: DB.fn.now(),
    };

    if (projectName && projectName.trim()) {
      updatePayload.project_name = projectName.trim();
    }

    await DB("seo_projects")
      .where({ id: projectId })
      .update(updatePayload);

    return this.getProjectById(workspaceId, projectId);
  }

  /**
   * Trigger full ranking refresh for all project keywords
   */
  public async refreshProjectRankings(workspaceId: number, projectId: number) {
    const project = await DB("seo_projects")
      .where({ id: projectId, workspace_id: workspaceId })
      .first();

    if (!project) {
      throw new HttpException(404, "Project not found.");
    }

    const keywords = await DB("seo_tracked_keywords").where({ project_id: projectId });

    for (const item of keywords) {
      const currentRank = item.latest_rank;
      const newRank = RankWorker.estimateRankForDomain(project.domain_name, item.keyword);
      const change = currentRank && newRank ? currentRank - newRank : 0;

      await DB("seo_tracked_keywords")
        .where({ id: item.id })
        .update({
          previous_rank: currentRank,
          latest_rank: newRank,
          change,
          last_checked_at: DB.fn.now(),
          updated_at: DB.fn.now(),
        });
    }

    await this.recalculateProjectStats(projectId);
    await DB("seo_projects")
      .where({ id: projectId })
      .update({ last_rank_checked_at: DB.fn.now() });

    return this.getProjectById(workspaceId, projectId);
  }

  /**
   * Generate complete structured data for White-Label Client Report
   */
  public async generateReportData(workspaceId: number, projectId: number) {
    const data = await this.getProjectById(workspaceId, projectId);
    const { project, keywords, latestAudit } = data;

    const rankedKeywords = keywords.filter((k) => k.latest_rank !== null);
    const top3 = rankedKeywords.filter((k) => k.latest_rank! <= 3).length;
    const top10 = rankedKeywords.filter((k) => k.latest_rank! <= 10).length;
    const gained = keywords.filter((k) => k.change > 0).length;
    const lost = keywords.filter((k) => k.change < 0).length;

    return {
      reportMeta: {
        generatedAt: new Date().toISOString(),
        agencyName: project.settings?.agencyName || "Fusiontools Enterprise SEO",
        agencyLogo: project.settings?.agencyLogoUrl || null,
        reportTitle: project.settings?.reportTitle || "SEO Performance & Technical Audit Report",
      },
      project: {
        id: project.id,
        name: project.project_name,
        domain: project.domain_name,
        country: project.target_country,
        healthScore: project.health_score,
        averageRank: project.average_rank,
        trackedKeywordsCount: keywords.length,
      },
      rankingSummary: {
        totalKeywords: keywords.length,
        top3Count: top3,
        top10Count: top10,
        gainedCount: gained,
        lostCount: lost,
        averageRank: project.average_rank,
      },
      keywords: keywords.map((k) => ({
        keyword: k.keyword,
        rank: k.latest_rank,
        change: k.change,
        url: k.target_url,
        serpFeatures: k.serp_features,
      })),
      technicalAudit: latestAudit
        ? {
            healthScore: latestAudit.health_score,
            pagesCrawled: latestAudit.pages_crawled,
            totalIssues: latestAudit.total_issues,
            issuesBreakdown: latestAudit.issues_breakdown,
            crawledAt: latestAudit.created_at,
          }
        : null,
    };
  }

  /**
   * Dispatch / simulate weekly digest email
   */
  public async sendWeeklyDigestEmail(
    workspaceId: number,
    projectId: number,
    recipientEmail?: string
  ) {
    const report = await this.generateReportData(workspaceId, projectId);
    const targetEmail = recipientEmail || report.project.name + "@client.com";

    // Format digest message
    const digest = {
      to: targetEmail,
      subject: `[Weekly SEO Digest] Performance update for ${report.project.domain}`,
      summary: {
        domain: report.project.domain,
        healthScore: report.project.healthScore,
        trackedKeywords: report.rankingSummary.totalKeywords,
        top10Rankings: report.rankingSummary.top10Count,
        gainedPositions: report.rankingSummary.gainedCount,
        lostPositions: report.rankingSummary.lostCount,
      },
      dispatchedAt: new Date().toISOString(),
      status: "sent",
    };

    return digest;
  }

  /**
   * Internal helper: Recalculate average rank and keywords count
   */
  private async recalculateProjectStats(projectId: number) {
    const allKws = await DB("seo_tracked_keywords").where({ project_id: projectId });
    const ranked = allKws.filter((k) => k.latest_rank !== null && k.latest_rank > 0);

    const averageRank =
      ranked.length > 0
        ? Math.round((ranked.reduce((acc, curr) => acc + curr.latest_rank, 0) / ranked.length) * 10) /
          10
        : 0;

    await DB("seo_projects")
      .where({ id: projectId })
      .update({
        tracked_keywords_count: allKws.length,
        average_rank: averageRank,
        updated_at: DB.fn.now(),
      });
  }
}

export default ProjectsService;
