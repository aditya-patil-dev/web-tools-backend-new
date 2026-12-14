"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuditWorker = void 0;
// src/workers/audit.worker.ts
const axios_1 = __importDefault(require("axios"));
const index_schema_1 = __importDefault(require("../database/index.schema"));
const websocket_service_1 = __importDefault(require("../services/websocket.service"));
class AuditWorker {
    /**
     * Execute an in-depth website audit
     */
    static async executeAudit(data) {
        const { jobId, workspaceId, targetUrl, maxPages = 50 } = data;
        const wsService = websocket_service_1.default.getInstance();
        let normalizedBase = targetUrl.trim();
        if (!normalizedBase.startsWith("http://") && !normalizedBase.startsWith("https://")) {
            normalizedBase = `https://${normalizedBase}`;
        }
        const parsedOrigin = new URL(normalizedBase).origin;
        const visitedUrls = new Set();
        const queue = [normalizedBase];
        const auditResults = [];
        // Notify start
        wsService.broadcast("audit:progress", {
            jobId,
            status: "crawling",
            targetUrl,
            pagesCrawled: 0,
            maxPages,
            message: `Starting crawler on ${parsedOrigin}...`,
        });
        const headers = {
            "User-Agent": "Mozilla/5.0 (compatible; FusiontoolsBot/1.0; +https://fusiontools.in/bot)",
        };
        while (queue.length > 0 && visitedUrls.size < maxPages) {
            const currentUrl = queue.shift();
            if (visitedUrls.has(currentUrl))
                continue;
            visitedUrls.add(currentUrl);
            const startTime = Date.now();
            try {
                const response = await axios_1.default.get(currentUrl, {
                    headers,
                    timeout: 8000,
                    validateStatus: () => true, // Don't throw on 4xx/5xx
                });
                const responseTimeMs = Date.now() - startTime;
                const statusCode = response.status;
                const html = typeof response.data === "string" ? response.data : "";
                const pageAnalysis = this.analyzeHtml(currentUrl, statusCode, responseTimeMs, html);
                auditResults.push(pageAnalysis);
                // Discover new internal links if HTML
                const contentType = String(response.headers["content-type"] || "");
                if (statusCode === 200 && contentType.includes("text/html")) {
                    const links = this.extractInternalLinks(html, parsedOrigin);
                    for (const link of links) {
                        if (!visitedUrls.has(link) && !queue.includes(link) && visitedUrls.size + queue.length < maxPages) {
                            queue.push(link);
                        }
                    }
                }
                // Emit real-time progress
                wsService.broadcast("audit:progress", {
                    jobId,
                    status: "crawling",
                    targetUrl,
                    currentUrl,
                    pagesCrawled: visitedUrls.size,
                    maxPages,
                    issuesCount: pageAnalysis.issues.length,
                });
            }
            catch (reqErr) {
                const responseTimeMs = Date.now() - startTime;
                auditResults.push({
                    url: currentUrl,
                    statusCode: 0,
                    responseTimeMs,
                    title: null,
                    titleLength: 0,
                    metaDescription: null,
                    metaDescriptionLength: 0,
                    h1Tags: [],
                    h2Count: 0,
                    imagesCount: 0,
                    imagesMissingAlt: 0,
                    canonicalUrl: null,
                    hasViewport: false,
                    hasOpenGraph: false,
                    issues: [
                        {
                            type: "error",
                            code: "PAGE_UNREACHABLE",
                            message: `Page failed to load: ${reqErr.message}`,
                        },
                    ],
                });
            }
        }
        // Calculate overall health score
        let totalErrors = 0;
        let totalWarnings = 0;
        let totalNotices = 0;
        for (const page of auditResults) {
            for (const issue of page.issues) {
                if (issue.type === "error")
                    totalErrors++;
                else if (issue.type === "warning")
                    totalWarnings++;
                else
                    totalNotices++;
            }
        }
        // Health Score formula: max(0, 100 - (errors * 4 + warnings * 1.5))
        const penalty = totalErrors * 4 + totalWarnings * 1.5;
        const healthScore = Math.max(10, Math.min(100, Math.round(100 - penalty / Math.max(1, auditResults.length))));
        const report = {
            jobId,
            targetUrl,
            healthScore,
            pagesCrawled: auditResults.length,
            totalIssues: totalErrors + totalWarnings + totalNotices,
            errorsCount: totalErrors,
            warningsCount: totalWarnings,
            noticesCount: totalNotices,
            pages: auditResults,
            completedAt: new Date().toISOString(),
        };
        // Save report to PostgreSQL
        try {
            await (0, index_schema_1.default)("seo_audit_reports")
                .where({ job_id: jobId })
                .update({
                status: "completed",
                health_score: healthScore,
                pages_crawled: auditResults.length,
                total_issues: report.totalIssues,
                issues_breakdown_json: JSON.stringify({
                    errors: totalErrors,
                    warnings: totalWarnings,
                    notices: totalNotices,
                }),
                pages_data_json: JSON.stringify(auditResults.slice(0, 100)), // store top 100 pages data
                updated_at: index_schema_1.default.fn.now(),
            });
        }
        catch (saveErr) {
            console.warn("[AuditWorker] Failed to persist completed report:", saveErr);
        }
        // Emit completed event
        wsService.broadcast("audit:complete", {
            jobId,
            healthScore,
            pagesCrawled: auditResults.length,
            totalIssues: report.totalIssues,
        });
        return report;
    }
    /**
     * On-page HTML audit analyzer
     */
    static analyzeHtml(url, statusCode, responseTimeMs, html) {
        const issues = [];
        // Status code check
        if (statusCode >= 400 && statusCode < 500) {
            issues.push({ type: "error", code: "STATUS_4XX", message: `Page returned HTTP error ${statusCode} (Client Error).` });
        }
        else if (statusCode >= 500) {
            issues.push({ type: "error", code: "STATUS_5XX", message: `Server error ${statusCode}.` });
        }
        else if (statusCode >= 300 && statusCode < 400) {
            issues.push({ type: "warning", code: "REDIRECT", message: `Page redirected with status ${statusCode}.` });
        }
        if (responseTimeMs > 2500) {
            issues.push({ type: "warning", code: "SLOW_PAGE", message: `Slow response time (${responseTimeMs}ms). Consider optimizing caching or CDN.` });
        }
        // Extract Title
        const titleMatch = html.match(/<title[^>]*>([^<]*)<\/title>/i);
        const title = titleMatch ? titleMatch[1].trim() : null;
        const titleLength = title ? title.length : 0;
        if (!title) {
            issues.push({ type: "error", code: "MISSING_TITLE", message: "Page is missing a <title> tag." });
        }
        else if (titleLength < 25) {
            issues.push({ type: "warning", code: "SHORT_TITLE", message: `Title is too short (${titleLength} chars). Optimal: 50-60 chars.` });
        }
        else if (titleLength > 65) {
            issues.push({ type: "warning", code: "LONG_TITLE", message: `Title exceeds 65 characters (${titleLength} chars) and may be truncated on Google SERPs.` });
        }
        // Extract Meta Description
        const metaDescMatch = html.match(/<meta[^>]*name=["']description["'][^>]*content=["']([^"']*)["'][^>]*>/i) ||
            html.match(/<meta[^>]*content=["']([^"']*)["'][^>]*name=["']description["'][^>]*>/i);
        const metaDescription = metaDescMatch ? metaDescMatch[1].trim() : null;
        const metaDescriptionLength = metaDescription ? metaDescription.length : 0;
        if (!metaDescription) {
            issues.push({ type: "error", code: "MISSING_META_DESC", message: "Page is missing a meta description." });
        }
        else if (metaDescriptionLength < 60) {
            issues.push({ type: "warning", code: "SHORT_META_DESC", message: `Meta description is short (${metaDescriptionLength} chars). Optimal: 120-160 chars.` });
        }
        else if (metaDescriptionLength > 165) {
            issues.push({ type: "warning", code: "LONG_META_DESC", message: `Meta description exceeds 165 characters (${metaDescriptionLength} chars).` });
        }
        // Extract H1 tags
        const h1Matches = [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/gi)];
        const h1Tags = h1Matches.map((m) => m[1].replace(/<[^>]*>/g, "").trim());
        if (h1Tags.length === 0) {
            issues.push({ type: "error", code: "MISSING_H1", message: "Page has no <h1> heading tag." });
        }
        else if (h1Tags.length > 1) {
            issues.push({ type: "warning", code: "MULTIPLE_H1", message: `Page has ${h1Tags.length} <h1> tags. Best practice is exactly one <h1>.` });
        }
        // Extract H2 count
        const h2Matches = [...html.matchAll(/<h2[^>]*>/gi)];
        const h2Count = h2Matches.length;
        // Image alt tags check
        const imgMatches = [...html.matchAll(/<img([^>]*)>/gi)];
        const imagesCount = imgMatches.length;
        let imagesMissingAlt = 0;
        for (const match of imgMatches) {
            const attrs = match[1];
            if (!attrs.includes("alt=") || /alt=["']\s*["']/.test(attrs)) {
                imagesMissingAlt++;
            }
        }
        if (imagesMissingAlt > 0) {
            issues.push({
                type: "warning",
                code: "IMAGES_MISSING_ALT",
                message: `${imagesMissingAlt} of ${imagesCount} images are missing descriptive alt text.`,
            });
        }
        // Canonical check
        const canonicalMatch = html.match(/<link[^>]*rel=["']canonical["'][^>]*href=["']([^"']*)["'][^>]*>/i);
        const canonicalUrl = canonicalMatch ? canonicalMatch[1].trim() : null;
        if (!canonicalUrl) {
            issues.push({ type: "notice", code: "MISSING_CANONICAL", message: "No rel=canonical tag specified." });
        }
        // Viewport check (Mobile friendly)
        const hasViewport = /<meta[^>]*name=["']viewport["'][^>]*>/i.test(html);
        if (!hasViewport) {
            issues.push({ type: "error", code: "NOT_MOBILE_RESPONSIVE", message: "Missing mobile viewport meta tag." });
        }
        // OpenGraph check
        const hasOpenGraph = /<meta[^>]*property=["']og:title["'][^>]*>/i.test(html);
        return {
            url,
            statusCode,
            responseTimeMs,
            title,
            titleLength,
            metaDescription,
            metaDescriptionLength,
            h1Tags,
            h2Count,
            imagesCount,
            imagesMissingAlt,
            canonicalUrl,
            hasViewport,
            hasOpenGraph,
            issues,
        };
    }
    /**
     * Extract internal anchor links matching origin
     */
    static extractInternalLinks(html, baseOrigin) {
        const internalLinks = new Set();
        const hrefMatches = [...html.matchAll(/<a[^>]*href=["']([^"'#]*)["'][^>]*>/gi)];
        for (const match of hrefMatches) {
            const href = match[1].trim();
            if (!href || href.startsWith("javascript:") || href.startsWith("mailto:") || href.startsWith("tel:")) {
                continue;
            }
            try {
                const resolved = new URL(href, baseOrigin);
                if (resolved.origin === baseOrigin) {
                    // Exclude assets / images / pdfs
                    const pathname = resolved.pathname.toLowerCase();
                    if (!pathname.endsWith(".png") &&
                        !pathname.endsWith(".jpg") &&
                        !pathname.endsWith(".jpeg") &&
                        !pathname.endsWith(".webp") &&
                        !pathname.endsWith(".svg") &&
                        !pathname.endsWith(".pdf") &&
                        !pathname.endsWith(".zip")) {
                        internalLinks.add(resolved.href);
                    }
                }
            }
            catch (_a) {
                // ignore malformed URLs
            }
        }
        return Array.from(internalLinks);
    }
}
exports.AuditWorker = AuditWorker;
exports.default = AuditWorker;
//# sourceMappingURL=audit.worker.js.map