"use strict";
// src/config/features.config.ts
Object.defineProperty(exports, "__esModule", { value: true });
exports.isFeatureEnabled = exports.FEATURES = void 0;
exports.FEATURES = {
    AUTH_SIGNUP: {
        name: "AUTH_SIGNUP",
        enabled: true,
        description: "User registration, authentication, and personal workspace creation",
        requiresAuth: false,
        requiresSubscription: false,
        creditCost: 0,
    },
    BILLING_RAZORPAY: {
        name: "BILLING_RAZORPAY",
        enabled: true,
        description: "Razorpay payment processing for recurring subscriptions and credit packs",
        requiresAuth: true,
        requiresSubscription: false,
        creditCost: 0,
    },
    WORKSPACE_COLLABORATION: {
        name: "WORKSPACE_COLLABORATION",
        enabled: true,
        description: "Multi-tenant team workspaces and invitations",
        requiresAuth: true,
        requiresSubscription: true,
        creditCost: 0,
    },
    SEO_KEYWORD_INTELLIGENCE: {
        name: "SEO_KEYWORD_INTELLIGENCE",
        enabled: true,
        description: "Keyword volume, difficulty, CPC, intent classification, and clustering",
        requiresAuth: false,
        requiresSubscription: false,
        creditCost: 1,
    },
    SEO_DOMAIN_INTELLIGENCE: {
        name: "SEO_DOMAIN_INTELLIGENCE",
        enabled: true,
        description: "Domain overview, organic search traffic, competitor overlap, and backlink audit",
        requiresAuth: true,
        requiresSubscription: false,
        creditCost: 2,
    },
    SEO_TECHNICAL_AUDIT: {
        name: "SEO_TECHNICAL_AUDIT",
        enabled: true,
        description: "Website crawling, broken links, Core Web Vitals, and on-page technical SEO",
        requiresAuth: true,
        requiresSubscription: true,
        creditCost: 5,
    },
    SEO_RANK_TRACKER: {
        name: "SEO_RANK_TRACKER",
        enabled: true,
        description: "Scheduled daily/weekly keyword position monitoring and SERP features",
        requiresAuth: true,
        requiresSubscription: true,
        creditCost: 1,
    },
    SEO_CONTENT_INTELLIGENCE: {
        name: "SEO_CONTENT_INTELLIGENCE",
        enabled: true,
        description: "Tiptap-based SEO content optimizer with real-time NLP recommendations",
        requiresAuth: true,
        requiresSubscription: false,
        creditCost: 1,
    },
    SEO_PROJECTS: {
        name: "SEO_PROJECTS",
        enabled: true,
        description: "Workspace SEO projects, persistent keyword watchlists, and client reporting command centers",
        requiresAuth: true,
        requiresSubscription: false,
        creditCost: 0,
    },
    PDF_EXPORT: {
        name: "PDF_EXPORT",
        enabled: true,
        description: "Export audit and ranking reports to branded white-label PDF",
        requiresAuth: true,
        requiresSubscription: true,
        creditCost: 2,
    },
};
/**
 * Checks whether a feature is globally enabled.
 */
const isFeatureEnabled = (key) => {
    var _a, _b;
    return (_b = (_a = exports.FEATURES[key]) === null || _a === void 0 ? void 0 : _a.enabled) !== null && _b !== void 0 ? _b : false;
};
exports.isFeatureEnabled = isFeatureEnabled;
//# sourceMappingURL=features.config.js.map