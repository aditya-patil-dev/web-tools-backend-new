// src/controllers/seo-tools.controllers.ts
import { NextFunction, Request, Response } from "express";
import DomainIntelligenceService from "../services/domain-intelligence.service";
import ContentOptimizerService from "../services/content-optimizer.service";
import HttpException from "../exceptions/HttpException";

class SeoToolsController {
  private domainService = new DomainIntelligenceService();
  private contentService = new ContentOptimizerService();

  /**
   * GET /api/v1/seo-tools/domain-overview
   */
  public getDomainOverview = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const domain = req.query.domain as string;
      const country = (req.query.country as string) || "us";

      if (!domain) {
        throw new HttpException(400, "domain query parameter is required (e.g. ?domain=shopify.com)");
      }

      const report = await this.domainService.getDomainOverview(domain, country);

      // Deduct credits via QuotaGuard helper if provided
      if ((req as any).deductCredits) {
        await (req as any).deductCredits(`Domain Intelligence overview for ${domain}`);
      }

      res.status(200).json({
        success: true,
        data: report,
      });
    } catch (error) {
      next(error);
    }
  };

  /**
   * POST /api/v1/seo-tools/content-analyze
   */
  public analyzeContent = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { content, target_keyword } = req.body;

      if (!content || typeof content !== "string") {
        throw new HttpException(400, "content string is required");
      }

      const report = this.contentService.analyzeContent(content, target_keyword || "");

      if ((req as any).deductCredits) {
        await (req as any).deductCredits(`Content optimization analysis for '${target_keyword || "article"}'`);
      }

      res.status(200).json({
        success: true,
        data: report,
      });
    } catch (error) {
      next(error);
    }
  };
}

export default SeoToolsController;
