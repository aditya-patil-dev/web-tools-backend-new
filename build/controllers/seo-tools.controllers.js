"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const domain_intelligence_service_1 = __importDefault(require("../services/domain-intelligence.service"));
const content_optimizer_service_1 = __importDefault(require("../services/content-optimizer.service"));
const HttpException_1 = __importDefault(require("../exceptions/HttpException"));
class SeoToolsController {
    constructor() {
        this.domainService = new domain_intelligence_service_1.default();
        this.contentService = new content_optimizer_service_1.default();
        /**
         * GET /api/v1/seo-tools/domain-overview
         */
        this.getDomainOverview = async (req, res, next) => {
            try {
                const domain = req.query.domain;
                const country = req.query.country || "us";
                if (!domain) {
                    throw new HttpException_1.default(400, "domain query parameter is required (e.g. ?domain=shopify.com)");
                }
                const report = await this.domainService.getDomainOverview(domain, country);
                // Deduct credits via QuotaGuard helper if provided
                if (req.deductCredits) {
                    await req.deductCredits(`Domain Intelligence overview for ${domain}`);
                }
                res.status(200).json({
                    success: true,
                    data: report,
                });
            }
            catch (error) {
                next(error);
            }
        };
        /**
         * POST /api/v1/seo-tools/content-analyze
         */
        this.analyzeContent = async (req, res, next) => {
            try {
                const { content, target_keyword } = req.body;
                if (!content || typeof content !== "string") {
                    throw new HttpException_1.default(400, "content string is required");
                }
                const report = this.contentService.analyzeContent(content, target_keyword || "");
                if (req.deductCredits) {
                    await req.deductCredits(`Content optimization analysis for '${target_keyword || "article"}'`);
                }
                res.status(200).json({
                    success: true,
                    data: report,
                });
            }
            catch (error) {
                next(error);
            }
        };
    }
}
exports.default = SeoToolsController;
//# sourceMappingURL=seo-tools.controllers.js.map