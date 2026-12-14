/**
 * Entry point of the application
 * Responsible only for:
 * - loading environment variables
 * - validating environment
 * - bootstrapping the App
 */

import "dotenv/config";

import App from "./app";
import validateEnv from "./utils/validateEnv";

// Routes
import UsersRoute from "./routes/user.routes";
import UploadRoute from "./routes/upload.routes";
import ToolsRoute from "./routes/tools.routes";
import AdminToolsRoute from "./routes/admin-tools.routes";
import AdminToolPagesRoute from "./routes/admin-tool-pages.routes";
import AdminAnalyticsRoute from "./routes/admin-analytics.routes";
import SeoRoute from "./routes/seo.routes";
import SeoRobotsRoute from "./routes/seo-robots.routes";
import PageComponentsRoute from "./routes/page-components.routes";
import LegalPagesRoute from "./routes/legal-pages.routes";
import ContactRoute from "./routes/contact.routes";
import SettingsRoute from "./routes/settings.routes";
import ImportExportRoute from "./routes/import-export.routes";
import KeywordRoute from "./routes/keyword.routes";
import FeaturesRoute from "./routes/features.routes";
import BillingRoute from "./routes/billing.routes";
import JobsRoute from "./routes/jobs.routes";
import SeoToolsRoute from "./routes/seo-tools.routes";
import ProjectsRoute from "./routes/projects.routes";
import AccountRoute from "./routes/account.routes";
import AdminPlansRoute from "./routes/admin-plans.routes";

/**
 * Validate environment variables before booting the app
 * Fail fast if something critical is missing
 */
validateEnv();

/**
 * Register application routes here
 * Keep this file clean – no business logic
 */
const routes = [
    new UsersRoute(),
    new UploadRoute(),
    new ToolsRoute(),
    new AdminToolsRoute(),
    new AdminToolPagesRoute(),
    new AdminAnalyticsRoute(),
    new AdminPlansRoute(),
    new SeoRoute(),
    new SeoRobotsRoute(),
    new PageComponentsRoute(),
    new LegalPagesRoute(),
    new ContactRoute(),
    new SettingsRoute(),
    new ImportExportRoute(),
    new KeywordRoute(),
    new FeaturesRoute(),
    new BillingRoute(),
    new JobsRoute(),
    new SeoToolsRoute(),
    new ProjectsRoute(),
    new AccountRoute(),
];

/**
 * Bootstrap application
 */
const app = new App(routes);

process.on("uncaughtException", (err) => {
  console.error("FATAL: Uncaught Exception:", err);
});

process.on("unhandledRejection", (reason) => {
  console.error("FATAL: Unhandled Rejection:", reason);
});

/**
 * Start server
 */
app.listen();

/**
 * Optional: export app for testing (supertest, integration tests)
 */
export default app;
