"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProjectsController = void 0;
const projects_services_1 = __importDefault(require("../services/projects.services"));
const HttpException_1 = __importDefault(require("../exceptions/HttpException"));
class ProjectsController {
    constructor() {
        this.projectsService = new projects_services_1.default();
        /**
         * POST /api/v1/projects
         */
        this.createProject = async (req, res, next) => {
            var _a;
            try {
                const workspaceId = (_a = req.user) === null || _a === void 0 ? void 0 : _a.workspace_id;
                if (!workspaceId) {
                    throw new HttpException_1.default(401, "Authentication and active workspace required.");
                }
                const { domain, projectName, country, keywords, settings } = req.body;
                if (!domain) {
                    throw new HttpException_1.default(400, "domain is required");
                }
                const result = await this.projectsService.createProject(workspaceId, {
                    domain,
                    projectName,
                    country,
                    keywords,
                    settings,
                });
                if (req.deductCredits) {
                    await req.deductCredits(`Created SEO Project for ${domain}`, {
                        domain,
                        projectId: result.project.id,
                    });
                }
                res.status(201).json({
                    success: true,
                    message: "SEO Project created successfully.",
                    data: result,
                });
            }
            catch (error) {
                next(error);
            }
        };
        /**
         * GET /api/v1/projects
         */
        this.getProjects = async (req, res, next) => {
            var _a;
            try {
                const workspaceId = (_a = req.user) === null || _a === void 0 ? void 0 : _a.workspace_id;
                if (!workspaceId) {
                    throw new HttpException_1.default(401, "Authentication required.");
                }
                const projects = await this.projectsService.getProjects(workspaceId);
                res.status(200).json({
                    success: true,
                    data: projects,
                });
            }
            catch (error) {
                next(error);
            }
        };
        /**
         * GET /api/v1/projects/:id
         */
        this.getProjectById = async (req, res, next) => {
            var _a;
            try {
                const workspaceId = (_a = req.user) === null || _a === void 0 ? void 0 : _a.workspace_id;
                const projectId = Number(req.params.id);
                if (!workspaceId) {
                    throw new HttpException_1.default(401, "Authentication required.");
                }
                const data = await this.projectsService.getProjectById(workspaceId, projectId);
                res.status(200).json({
                    success: true,
                    data,
                });
            }
            catch (error) {
                next(error);
            }
        };
        /**
         * DELETE /api/v1/projects/:id
         */
        this.deleteProject = async (req, res, next) => {
            var _a;
            try {
                const workspaceId = (_a = req.user) === null || _a === void 0 ? void 0 : _a.workspace_id;
                const projectId = Number(req.params.id);
                await this.projectsService.deleteProject(workspaceId, projectId);
                res.status(200).json({
                    success: true,
                    message: "Project deleted successfully.",
                });
            }
            catch (error) {
                next(error);
            }
        };
        /**
         * POST /api/v1/projects/:id/keywords
         */
        this.addKeywords = async (req, res, next) => {
            var _a;
            try {
                const workspaceId = (_a = req.user) === null || _a === void 0 ? void 0 : _a.workspace_id;
                const projectId = Number(req.params.id);
                const { keywords } = req.body;
                if (!keywords || !Array.isArray(keywords) || keywords.length === 0) {
                    throw new HttpException_1.default(400, "keywords array is required");
                }
                const result = await this.projectsService.addKeywords(workspaceId, projectId, keywords);
                res.status(200).json({
                    success: true,
                    message: `${result.addedCount} keywords added to tracking.`,
                    data: result,
                });
            }
            catch (error) {
                next(error);
            }
        };
        /**
         * DELETE /api/v1/projects/:id/keywords/:keywordId
         */
        this.deleteKeyword = async (req, res, next) => {
            var _a;
            try {
                const workspaceId = (_a = req.user) === null || _a === void 0 ? void 0 : _a.workspace_id;
                const projectId = Number(req.params.id);
                const keywordId = Number(req.params.keywordId);
                await this.projectsService.deleteKeyword(workspaceId, projectId, keywordId);
                res.status(200).json({
                    success: true,
                    message: "Keyword removed from tracking.",
                });
            }
            catch (error) {
                next(error);
            }
        };
        /**
         * PATCH /api/v1/projects/:id/settings
         */
        this.updateSettings = async (req, res, next) => {
            var _a;
            try {
                const workspaceId = (_a = req.user) === null || _a === void 0 ? void 0 : _a.workspace_id;
                const projectId = Number(req.params.id);
                const { settings, projectName } = req.body;
                const updated = await this.projectsService.updateProjectSettings(workspaceId, projectId, settings || {}, projectName);
                res.status(200).json({
                    success: true,
                    message: "Project settings updated.",
                    data: updated,
                });
            }
            catch (error) {
                next(error);
            }
        };
        /**
         * POST /api/v1/projects/:id/rank-refresh
         */
        this.refreshRankings = async (req, res, next) => {
            var _a;
            try {
                const workspaceId = (_a = req.user) === null || _a === void 0 ? void 0 : _a.workspace_id;
                const projectId = Number(req.params.id);
                const updated = await this.projectsService.refreshProjectRankings(workspaceId, projectId);
                if (req.deductCredits) {
                    await req.deductCredits(`Refreshed rankings for project #${projectId}`);
                }
                res.status(200).json({
                    success: true,
                    message: "Rankings refreshed successfully.",
                    data: updated,
                });
            }
            catch (error) {
                next(error);
            }
        };
        /**
         * GET /api/v1/projects/:id/report
         */
        this.getReportData = async (req, res, next) => {
            var _a;
            try {
                const workspaceId = (_a = req.user) === null || _a === void 0 ? void 0 : _a.workspace_id;
                const projectId = Number(req.params.id);
                const report = await this.projectsService.generateReportData(workspaceId, projectId);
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
         * POST /api/v1/projects/:id/digest-email
         */
        this.sendDigestEmail = async (req, res, next) => {
            var _a;
            try {
                const workspaceId = (_a = req.user) === null || _a === void 0 ? void 0 : _a.workspace_id;
                const projectId = Number(req.params.id);
                const { recipientEmail } = req.body;
                const digest = await this.projectsService.sendWeeklyDigestEmail(workspaceId, projectId, recipientEmail);
                res.status(200).json({
                    success: true,
                    message: "Weekly digest dispatched.",
                    data: digest,
                });
            }
            catch (error) {
                next(error);
            }
        };
    }
}
exports.ProjectsController = ProjectsController;
exports.default = ProjectsController;
//# sourceMappingURL=projects.controllers.js.map