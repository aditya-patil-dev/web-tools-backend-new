// src/routes/features.routes.ts
import { Router, Request, Response } from "express";
import Route from "../interfaces/route.interface";
import { FEATURES } from "../config/features.config";

class FeaturesRoute implements Route {
  public path = "/features";
  public router = Router();

  constructor() {
    this.initializeRoutes();
  }

  private initializeRoutes() {
    // GET /api/v1/features
    this.router.get("/", (_req: Request, res: Response) => {
      res.status(200).json({
        success: true,
        data: FEATURES,
      });
    });
  }
}

export default FeaturesRoute;
