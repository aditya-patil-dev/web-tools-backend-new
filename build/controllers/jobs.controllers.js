"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const queue_manager_1 = __importDefault(require("../queues/queue.manager"));
const HttpException_1 = __importDefault(require("../exceptions/HttpException"));
class JobsController {
    constructor() {
        this.queueManager = queue_manager_1.default.getInstance();
        /**
         * POST /api/v1/jobs/site-audit
         */
        this.enqueueSiteAudit = async (req, res, next) => {
            var _a, _b;
            try {
                const workspaceId = (_a = req.user) === null || _a === void 0 ? void 0 : _a.workspace_id;
                const userId = (_b = req.user) === null || _b === void 0 ? void 0 : _b.id;
                const { target_url, max_pages = 25 } = req.body;
                if (!target_url) {
                    throw new HttpException_1.default(400, "target_url is required");
                }
                // Enqueue background job
                const result = await this.queueManager.addAuditJob({
                    workspaceId,
                    userId,
                    targetUrl: target_url,
                    maxPages: Math.min(Number(max_pages), 200),
                });
                // Deduct credits via QuotaGuard helper
                if (req.deductCredits) {
                    await req.deductCredits(`Started technical audit for ${target_url}`, {
                        targetUrl: target_url,
                        jobId: result.jobId,
                    });
                }
                res.status(202).json({
                    success: true,
                    message: "Website audit job queued successfully. Crawling in progress.",
                    data: {
                        jobId: result.jobId,
                        targetUrl: target_url,
                        status: result.status,
                        websocket_event: "audit:progress",
                    },
                });
            }
            catch (error) {
                next(error);
            }
        };
        /**
         * GET /api/v1/jobs/site-audit/:jobId
         */
        this.getSiteAuditStatus = async (req, res, next) => {
            try {
                const jobId = String(req.params.jobId);
                const job = await this.queueManager.getJobStatus(jobId);
                if (!job) {
                    throw new HttpException_1.default(404, "Audit job not found.");
                }
                res.status(200).json({
                    success: true,
                    data: job,
                });
            }
            catch (error) {
                next(error);
            }
        };
        /**
         * POST /api/v1/jobs/rank-check
         */
        this.enqueueRankCheck = async (req, res, next) => {
            var _a;
            try {
                const workspaceId = (_a = req.user) === null || _a === void 0 ? void 0 : _a.workspace_id;
                const { domain, keywords, country = "us" } = req.body;
                if (!domain || !keywords || !Array.isArray(keywords) || keywords.length === 0) {
                    throw new HttpException_1.default(400, "domain and an array of keywords are required");
                }
                const result = await this.queueManager.addRankCheckJob({
                    workspaceId,
                    domain,
                    keywords: keywords.slice(0, 50),
                    country,
                });
                if (req.deductCredits) {
                    await req.deductCredits(`Tracked rankings for ${domain}`, {
                        domain,
                        keywordCount: keywords.length,
                        jobId: result.jobId,
                    });
                }
                res.status(202).json({
                    success: true,
                    message: "Rank tracking job queued successfully.",
                    data: {
                        jobId: result.jobId,
                        domain,
                        status: result.status,
                        websocket_event: "rank:progress",
                    },
                });
            }
            catch (error) {
                next(error);
            }
        };
        /**
         * GET /api/v1/jobs/rank-check/:jobId
         */
        this.getRankCheckStatus = async (req, res, next) => {
            try {
                const jobId = String(req.params.jobId);
                const job = await this.queueManager.getJobStatus(jobId);
                if (!job) {
                    throw new HttpException_1.default(404, "Rank tracking job not found.");
                }
                res.status(200).json({
                    success: true,
                    data: job,
                });
            }
            catch (error) {
                next(error);
            }
        };
    }
}
exports.default = JobsController;
//# sourceMappingURL=jobs.controllers.js.map