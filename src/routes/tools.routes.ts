import { Router } from "express";
import multer from "multer";
import Route from "../interfaces/route.interface";
import ToolsController from "../controllers/tools.controllers";

// Memory storage — keeps file as a Buffer (no disk writes)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 }, // 20 MB max
  fileFilter: (_req, file, cb) => {
    if (file.mimetype === "application/pdf") cb(null, true);
    else cb(new Error("Only PDF files are allowed"));
  },
});

// Image upload — separate multer instance for image routes
const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 }, // 20 MB max
  fileFilter: (_req, file, cb) => {
    const ALLOWED = [
      "image/png",
      "image/jpeg",
      "image/jpg",
      "image/webp",
      "image/gif",
      "image/bmp",
    ];
    if (ALLOWED.includes(file.mimetype)) cb(null, true);
    else
      cb(new Error("Only image files (PNG, JPG, WebP, GIF, BMP) are allowed"));
  },
});

import validationMiddleware from "../middlewares/validation.middleware";
import { CreateToolFeedbackDto } from "../dtos/tool-feedback.dto";
import requireToolAccess from "../middlewares/toolAccess.middleware";

class ToolsRoute implements Route {
  public path = "/tools";
  public router = Router();
  public ToolsController = new ToolsController();

  constructor() {
    this.initializeRoutes();
  }

  private initializeRoutes() {
    // ── Listing & detail ───────────────────────────────────────────────
    this.router.get(`/all`, this.ToolsController.getAllTools);
    this.router.get(`/`, this.ToolsController.getTools);
    this.router.get(`/:category/:slug`, this.ToolsController.getToolPage);

    // ── Feedback ───────────────────────────────────────────────────────
    this.router.post(
      "/feedback",
      validationMiddleware(CreateToolFeedbackDto, "body"),
      this.ToolsController.submitFeedback,
    );

    // ── Telemetry & Event Tracking ─────────────────────────────────────
    this.router.post("/events/track", this.ToolsController.trackToolEvent);

    // ── Utility tools ──────────────────────────────────────────────────
    this.router.post(
      "/speed-test",
      requireToolAccess("speed-test"),
      this.ToolsController.testWebsiteSpeed
    );
    this.router.post(
      "/og-check",
      requireToolAccess("og-check"),
      this.ToolsController.checkOpenGraph
    );

    // ── PDF tools ──────────────────────────────────────────────────────
    this.router.post(
      "/protect-pdf",
      requireToolAccess("protect-pdf"),
      upload.single("pdf"),
      this.ToolsController.protectPdf,
    );
    this.router.post(
      "/unlock-pdf",
      requireToolAccess("unlock-pdf"),
      upload.single("pdf"),
      this.ToolsController.unlockPdf,
    );

    // ── AI Image Optimizer ─────────────────────────────────────────────
    this.router.post(
      "/ai-compress",
      requireToolAccess("ai-compress"),
      imageUpload.single("image"),
      this.ToolsController.aiCompressImage,
    );
  }
}

export default ToolsRoute;
