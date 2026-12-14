"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
// src/tests/phase4_verify.ts
const features_config_1 = require("../config/features.config");
const domain_intelligence_service_1 = __importDefault(require("../services/domain-intelligence.service"));
const content_optimizer_service_1 = __importDefault(require("../services/content-optimizer.service"));
const rank_worker_1 = require("../workers/rank.worker");
const audit_worker_1 = require("../workers/audit.worker");
async function runPhase4Verification() {
    var _a;
    console.log("\n=======================================================");
    console.log("   PHASE 4: CORE SEO INTELLIGENCE SUITE VERIFICATION   ");
    console.log("=======================================================\n");
    // 1. Feature Registry Matrix Check
    console.log("1. Checking Feature Matrix Status...");
    const requiredFeatures = [
        "SEO_KEYWORD_INTELLIGENCE",
        "SEO_DOMAIN_INTELLIGENCE",
        "SEO_TECHNICAL_AUDIT",
        "SEO_RANK_TRACKER",
        "SEO_CONTENT_INTELLIGENCE",
    ];
    for (const f of requiredFeatures) {
        const isEnabled = (_a = features_config_1.FEATURES[f]) === null || _a === void 0 ? void 0 : _a.enabled;
        console.log(`   [Feature] ${f}: ${isEnabled ? "ENABLED (PASS)" : "DISABLED (FAIL)"}`);
        if (!isEnabled) {
            throw new Error(`Feature ${f} must be enabled for Phase 4`);
        }
    }
    // 2. Domain & Website Intelligence Engine
    console.log("\n2. Testing Domain Intelligence Engine (shopify.com)...");
    const domainService = new domain_intelligence_service_1.default();
    const domainReport = await domainService.getDomainOverview("shopify.com", "us");
    console.log(`   - Domain: ${domainReport.domain}`);
    console.log(`   - Authority Score: ${domainReport.authority_score} / 100`);
    console.log(`   - Est. Organic Traffic: ${domainReport.organic_traffic.toLocaleString()}/mo`);
    console.log(`   - Total Backlinks: ${domainReport.backlinks.total.toLocaleString()}`);
    console.log(`   - Referring Domains: ${domainReport.backlinks.referring_domains.toLocaleString()}`);
    console.log(`   - Top Keywords: ${domainReport.top_keywords.length} found`);
    console.log(`   - Top Landing Pages: ${domainReport.top_pages.length} identified`);
    console.log(`   - Direct Competitors: ${domainReport.competitors.map((c) => c.domain).join(", ")}`);
    if (!domainReport.authority_score || domainReport.top_keywords.length === 0) {
        throw new Error("Domain overview report validation failed.");
    }
    console.log("   => Domain Intelligence Engine: VERIFIED OK");
    // 3. Content Intelligence & Optimization Engine
    console.log("\n3. Testing Content Intelligence & Optimization Engine...");
    const contentService = new content_optimizer_service_1.default();
    const sampleArticle = `
    <h1>Complete Guide to Ecommerce Platforms in 2026</h1>
    <p>Finding the right ecommerce platform is essential for online retail brands. Modern merchants need high conversion checkouts, fast performance, and built-in SEO tools.</p>
    <h2>Headless Commerce vs Hosted Platforms</h2>
    <p>Selecting between Shopify, WooCommerce, and custom headless Next.js stacks depends on your development budget and scalability goals.</p>
    <p>Make sure your store implements structured schema data, optimized image tags, and Core Web Vitals best practices.</p>
  `;
    const contentReport = contentService.analyzeContent(sampleArticle, "ecommerce platform");
    console.log(`   - Target Keyword: '${contentReport.targetKeyword}'`);
    console.log(`   - Content SEO Score: ${contentReport.contentScore} / 100`);
    console.log(`   - Word Count: ${contentReport.wordCount} words`);
    console.log(`   - Keyword Density: ${contentReport.keywordDensity.densityPercent}% (${contentReport.keywordDensity.count} occurrences)`);
    console.log(`   - Readability: ${contentReport.readability.level} (Score: ${contentReport.readability.fleschKincaidScore})`);
    console.log(`   - Headings Check: H1=${contentReport.headings.h1Count}, H2=${contentReport.headings.h2Count}`);
    console.log(`   - Semantic Entities: ${contentReport.semanticEntities.length} entities tracked`);
    console.log(`   - Actionable Tips: ${contentReport.actionableTips.length} tips generated`);
    if (contentReport.contentScore <= 0 || contentReport.headings.h1Count !== 1) {
        throw new Error("Content optimizer report validation failed.");
    }
    console.log("   => Content Intelligence Engine: VERIFIED OK");
    // 4. Rank Tracking & SERP Intelligence Worker
    console.log("\n4. Testing Rank Tracking & SERP Intelligence Worker...");
    const rankResults = await rank_worker_1.RankWorker.executeRankCheck({
        jobId: "test-rank-job-1",
        workspaceId: 1,
        domain: "shopify.com",
        keywords: ["ecommerce platform", "best online store", "sell online"],
        country: "us",
    });
    console.log(`   - Tracked Domain: ${rankResults.domain}`);
    console.log(`   - Average Position: #${rankResults.averagePosition}`);
    console.log(`   - Top 3 Rankings: ${rankResults.top3Count}`);
    console.log(`   - Top 10 Rankings: ${rankResults.top10Count}`);
    console.log(`   - Keywords Checked: ${rankResults.results.length}`);
    for (const r of rankResults.results) {
        console.log(`     * "${r.keyword}" -> #${r.rank || ">100"} (Change: ${r.change > 0 ? "+" + r.change : r.change}) [URL: ${r.url}]`);
    }
    if (rankResults.results.length !== 3) {
        throw new Error("Rank check worker did not process all keywords.");
    }
    console.log("   => Rank Tracker Engine: VERIFIED OK");
    // 5. Technical SEO Crawler & Audit Worker
    console.log("\n5. Testing Technical SEO Crawler & Audit Worker (https://example.com)...");
    const auditReport = await audit_worker_1.AuditWorker.executeAudit({
        jobId: "test-audit-job-1",
        workspaceId: 1,
        targetUrl: "https://example.com",
        maxPages: 3,
    });
    console.log(`   - Target URL: ${auditReport.targetUrl}`);
    console.log(`   - Crawled Health Score: ${auditReport.healthScore} / 100`);
    console.log(`   - Pages Crawled: ${auditReport.pagesCrawled}`);
    console.log(`   - Issues Discovered: ${auditReport.totalIssues} (Errors: ${auditReport.errorsCount}, Warnings: ${auditReport.warningsCount})`);
    if (!auditReport.pages || auditReport.pages.length === 0) {
        throw new Error("Technical site audit failed to crawl target URL.");
    }
    console.log("   => Technical Site Audit Engine: VERIFIED OK");
    console.log("\n=======================================================");
    console.log("   ALL 5 CORE SEO SUITE TOOLS VERIFIED SUCCESSFULLY!   ");
    console.log("=======================================================\n");
    process.exit(0);
}
runPhase4Verification().catch((err) => {
    console.error("Verification failed:", err);
    process.exit(1);
});
//# sourceMappingURL=phase4_verify.js.map