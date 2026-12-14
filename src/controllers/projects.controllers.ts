// src/controllers/projects.controllers.ts
import { Request, Response, NextFunction } from "express";
import ProjectsService from "../services/projects.services";
import HttpException from "../exceptions/HttpException";

export class ProjectsController {
  private projectsService = new ProjectsService();

  /**
   * POST /api/v1/projects
   */
  public createProject = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const workspaceId = (req as any).user?.workspace_id;
      if (!workspaceId) {
        throw new HttpException(401, "Authentication and active workspace required.");
      }

      const { domain, projectName, country, keywords, settings } = req.body;

      if (!domain) {
        throw new HttpException(400, "domain is required");
      }

      const result = await this.projectsService.createProject(workspaceId, {
        domain,
        projectName,
        country,
        keywords,
        settings,
      });

      if ((req as any).deductCredits) {
        await (req as any).deductCredits(`Created SEO Project for ${domain}`, {
          domain,
          projectId: result.project.id,
        });
      }

      res.status(201).json({
        success: true,
        message: "SEO Project created successfully.",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  };

  /**
   * GET /api/v1/projects
   */
  public getProjects = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const workspaceId = (req as any).user?.workspace_id;
      if (!workspaceId) {
        throw new HttpException(401, "Authentication required.");
      }

      const projects = await this.projectsService.getProjects(workspaceId);

      res.status(200).json({
        success: true,
        data: projects,
      });
    } catch (error) {
      next(error);
    }
  };

  /**
   * GET /api/v1/projects/:id
   */
  public getProjectById = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const workspaceId = (req as any).user?.workspace_id;
      const projectId = Number(req.params.id);

      if (!workspaceId) {
        throw new HttpException(401, "Authentication required.");
      }

      const data = await this.projectsService.getProjectById(workspaceId, projectId);

      res.status(200).json({
        success: true,
        data,
      });
    } catch (error) {
      next(error);
    }
  };

  /**
   * DELETE /api/v1/projects/:id
   */
  public deleteProject = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const workspaceId = (req as any).user?.workspace_id;
      const projectId = Number(req.params.id);

      await this.projectsService.deleteProject(workspaceId, projectId);

      res.status(200).json({
        success: true,
        message: "Project deleted successfully.",
      });
    } catch (error) {
      next(error);
    }
  };

  /**
   * POST /api/v1/projects/:id/keywords
   */
  public addKeywords = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const workspaceId = (req as any).user?.workspace_id;
      const projectId = Number(req.params.id);
      const { keywords } = req.body;

      if (!keywords || !Array.isArray(keywords) || keywords.length === 0) {
        throw new HttpException(400, "keywords array is required");
      }

      const result = await this.projectsService.addKeywords(workspaceId, projectId, keywords);

      res.status(200).json({
        success: true,
        message: `${result.addedCount} keywords added to tracking.`,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  };

  /**
   * DELETE /api/v1/projects/:id/keywords/:keywordId
   */
  public deleteKeyword = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const workspaceId = (req as any).user?.workspace_id;
      const projectId = Number(req.params.id);
      const keywordId = Number(req.params.keywordId);

      await this.projectsService.deleteKeyword(workspaceId, projectId, keywordId);

      res.status(200).json({
        success: true,
        message: "Keyword removed from tracking.",
      });
    } catch (error) {
      next(error);
    }
  };

  /**
   * PATCH /api/v1/projects/:id/settings
   */
  public updateSettings = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const workspaceId = (req as any).user?.workspace_id;
      const projectId = Number(req.params.id);
      const { settings, projectName } = req.body;

      const updated = await this.projectsService.updateProjectSettings(
        workspaceId,
        projectId,
        settings || {},
        projectName
      );

      res.status(200).json({
        success: true,
        message: "Project settings updated.",
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  };

  /**
   * POST /api/v1/projects/:id/rank-refresh
   */
  public refreshRankings = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const workspaceId = (req as any).user?.workspace_id;
      const projectId = Number(req.params.id);

      const updated = await this.projectsService.refreshProjectRankings(workspaceId, projectId);

      if ((req as any).deductCredits) {
        await (req as any).deductCredits(`Refreshed rankings for project #${projectId}`);
      }

      res.status(200).json({
        success: true,
        message: "Rankings refreshed successfully.",
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  };

  /**
   * GET /api/v1/projects/:id/report
   */
  public getReportData = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const workspaceId = (req as any).user?.workspace_id;
      const projectId = Number(req.params.id);

      const report = await this.projectsService.generateReportData(workspaceId, projectId);

      res.status(200).json({
        success: true,
        data: report,
      });
    } catch (error) {
      next(error);
    }
  };

  /**
   * POST /api/v1/projects/:id/digest-email
   */
  public sendDigestEmail = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const workspaceId = (req as any).user?.workspace_id;
      const projectId = Number(req.params.id);
      const { recipientEmail } = req.body;

      const digest = await this.projectsService.sendWeeklyDigestEmail(
        workspaceId,
        projectId,
        recipientEmail
      );

      res.status(200).json({
        success: true,
        message: "Weekly digest dispatched.",
        data: digest,
      });
    } catch (error) {
      next(error);
    }
  };
}

export default ProjectsController;
