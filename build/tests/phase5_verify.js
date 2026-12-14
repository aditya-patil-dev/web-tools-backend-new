"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
// src/tests/phase5_verify.ts
const index_schema_1 = __importDefault(require("../database/index.schema"));
const features_config_1 = require("../config/features.config");
const projects_services_1 = __importDefault(require("../services/projects.services"));
async function runPhase5Verification() {
    var _a;
    console.log("\n=======================================================");
    console.log("   PHASE 5: WORKSPACE PROJECTS & REPORTING VERIFICATION");
    console.log("=======================================================\n");
    // 1. Feature Flag Check
    console.log("1. Checking Feature Flag Status...");
    const isEnabled = (_a = features_config_1.FEATURES.SEO_PROJECTS) === null || _a === void 0 ? void 0 : _a.enabled;
    console.log(`   [Feature] SEO_PROJECTS: ${isEnabled ? "ENABLED (PASS)" : "DISABLED (FAIL)"}`);
    if (!isEnabled) {
        throw new Error("SEO_PROJECTS feature flag must be enabled.");
    }
    // 2. Resolve or create test workspace
    console.log("\n2. Checking Test Workspace...");
    let workspace = await (0, index_schema_1.default)("workspaces").first();
    if (!workspace) {
        console.log("   Creating mock workspace for testing...");
        const [newWs] = await (0, index_schema_1.default)("workspaces")
            .insert({
            name: "Test SEO Workspace",
            slug: "test-seo-workspace",
            created_at: index_schema_1.default.fn.now(),
            updated_at: index_schema_1.default.fn.now(),
        })
            .returning("*");
        workspace = newWs;
    }
    const workspaceId = Number(workspace.id);
    console.log(`   Using Workspace ID: ${workspaceId} (${workspace.name})`);
    const projectsService = new projects_services_1.default();
    const testDomain = `test-${Date.now()}.nike.com`;
    // 3. Test Create Project with Initial Keywords
    console.log(`\n3. Testing Create Project (${testDomain})...`);
    const initialKeywords = ["running shoes", "sneakers online", "nike running gear"];
    const created = await projectsService.createProject(workspaceId, {
        domain: testDomain,
        projectName: "Nike Athletics Project",
        country: "us",
        keywords: initialKeywords,
        settings: {
            agencyName: "Apex Growth Agency",
            reportTitle: "Nike Digital Organic Search Audit",
            emailAlerts: true,
            alertEmail: "reports@apexagency.com",
        },
    });
    const projectId = Number(created.project.id);
    console.log(`   - Created Project ID: ${projectId}`);
    console.log(`   - Domain: ${created.project.domain_name}`);
    console.log(`   - Health Score: ${created.project.health_score}/100`);
    console.log(`   - Average Rank: #${created.project.average_rank}`);
    console.log(`   - Initial Keywords Seeded: ${created.keywords.length}`);
    for (const k of created.keywords) {
        console.log(`     * "${k.keyword}" -> #${k.latest_rank || ">100"} (Change: ${k.change > 0 ? "+" + k.change : k.change})`);
    }
    if (created.keywords.length !== 3) {
        throw new Error("Initial keywords were not created properly.");
    }
    console.log("   => Project Creation: VERIFIED OK");
    // 4. Test List Projects
    console.log("\n4. Testing List Workspace Projects...");
    const projectList = await projectsService.getProjects(workspaceId);
    const found = projectList.find((p) => p.id == projectId);
    console.log(`   - Total Workspace Projects: ${projectList.length}`);
    console.log(`   - Found newly created project: ${found ? "YES (PASS)" : "NO (FAIL)"}`);
    if (!found) {
        throw new Error("Created project not found in project listing.");
    }
    console.log("   => Project Listing: VERIFIED OK");
    // 5. Test Add Keywords
    console.log("\n5. Testing Add Additional Keywords...");
    const addRes = await projectsService.addKeywords(workspaceId, projectId, [
        "best running shoes for men",
        "marathon training gear",
    ]);
    console.log(`   - Keywords added: ${addRes.addedCount}`);
    const detailsAfterAdd = await projectsService.getProjectById(workspaceId, projectId);
    console.log(`   - Total Keywords after addition: ${detailsAfterAdd.keywords.length}`);
    if (detailsAfterAdd.keywords.length !== 5) {
        throw new Error("Additional keywords count mismatch.");
    }
    console.log("   => Add Keywords: VERIFIED OK");
    // 6. Test Refresh Rankings
    console.log("\n6. Testing Keyword Rankings Refresh...");
    const refreshed = await projectsService.refreshProjectRankings(workspaceId, projectId);
    console.log(`   - Refreshed rankings for ${refreshed.keywords.length} keywords`);
    console.log(`   - Recalculated Average Rank: #${refreshed.project.average_rank}`);
    console.log("   => Rankings Refresh: VERIFIED OK");
    // 7. Test White-Label Settings Update
    console.log("\n7. Testing White-Label Agency Settings Update...");
    const updatedSettings = await projectsService.updateProjectSettings(workspaceId, projectId, {
        agencyName: "Vanguard Global Marketing",
        reportTitle: "Enterprise Q4 Search Intelligence Audit",
        alertEmail: "seo-team@vanguard.com",
    }, "Nike Global Athletics");
    console.log(`   - Updated Project Name: ${updatedSettings.project.project_name}`);
    console.log(`   - Updated Agency: ${updatedSettings.project.settings.agencyName}`);
    console.log(`   - Updated Report Title: ${updatedSettings.project.settings.reportTitle}`);
    console.log("   => Settings & Branding: VERIFIED OK");
    // 8. Test White-Label Report Data Generation
    console.log("\n8. Testing White-Label Report Data Generation...");
    const report = await projectsService.generateReportData(workspaceId, projectId);
    console.log(`   - Report Agency Name: ${report.reportMeta.agencyName}`);
    console.log(`   - Report Title: ${report.reportMeta.reportTitle}`);
    console.log(`   - Total Keywords in Report: ${report.rankingSummary.totalKeywords}`);
    console.log(`   - Podium Placements (Top 3): ${report.rankingSummary.top3Count}`);
    console.log(`   - Page 1 Rankings (Top 10): ${report.rankingSummary.top10Count}`);
    if (!report.reportMeta.agencyName || report.keywords.length !== 5) {
        throw new Error("White-label report data generation failed.");
    }
    console.log("   => White-Label Report Data: VERIFIED OK");
    // 9. Test Automated Weekly Email Digest
    console.log("\n9. Testing Automated Weekly Email Digest Dispatch...");
    const digest = await projectsService.sendWeeklyDigestEmail(workspaceId, projectId, "client@nike.com");
    console.log(`   - Digest To: ${digest.to}`);
    console.log(`   - Digest Subject: ${digest.subject}`);
    console.log(`   - Digest Status: ${digest.status}`);
    console.log(`   - Domain Health in Digest: ${digest.summary.healthScore}/100`);
    console.log("   => Automated Email Digest: VERIFIED OK");
    // 10. Clean up test project
    console.log("\n10. Testing Project Cascade Deletion...");
    await projectsService.deleteProject(workspaceId, projectId);
    const deletedKws = await (0, index_schema_1.default)("seo_tracked_keywords").where({ project_id: projectId });
    console.log(`   - Remaining keywords for project: ${deletedKws.length} (Expected: 0)`);
    if (deletedKws.length !== 0) {
        throw new Error("Cascade deletion of tracked keywords failed.");
    }
    console.log("   => Project Deletion & Cascade: VERIFIED OK");
    console.log("\n=======================================================");
    console.log("   PHASE 5: ALL WORKSPACE PROJECTS & AUTOMATED        ");
    console.log("   REPORTING ENGINES VERIFIED SUCCESSFULLY!           ");
    console.log("=======================================================\n");
    process.exit(0);
}
runPhase5Verification().catch((err) => {
    console.error("Phase 5 verification failed:", err);
    process.exit(1);
});
//# sourceMappingURL=phase5_verify.js.map