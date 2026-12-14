"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireFeature = void 0;
const HttpException_1 = __importDefault(require("../exceptions/HttpException"));
const features_config_1 = require("../config/features.config");
/**
 * Middleware to protect routes that belong to a specific feature flag.
 * If the feature is disabled in features.config.ts, responds with 503 Service Unavailable.
 */
const requireFeature = (featureKey) => {
    return (_req, _res, next) => {
        if (!(0, features_config_1.isFeatureEnabled)(featureKey)) {
            return next(new HttpException_1.default(503, `The '${featureKey}' feature is currently unavailable or disabled by administrator.`));
        }
        next();
    };
};
exports.requireFeature = requireFeature;
exports.default = exports.requireFeature;
//# sourceMappingURL=feature.middleware.js.map