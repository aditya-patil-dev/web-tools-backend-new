"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
// src/routes/features.routes.ts
const express_1 = require("express");
const features_config_1 = require("../config/features.config");
class FeaturesRoute {
    constructor() {
        this.path = "/features";
        this.router = (0, express_1.Router)();
        this.initializeRoutes();
    }
    initializeRoutes() {
        // GET /api/v1/features
        this.router.get("/", (_req, res) => {
            res.status(200).json({
                success: true,
                data: features_config_1.FEATURES,
            });
        });
    }
}
exports.default = FeaturesRoute;
//# sourceMappingURL=features.routes.js.map