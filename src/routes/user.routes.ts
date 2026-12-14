import { Router } from "express";
import Route from "../interfaces/route.interface";
import validationMiddleware from "../middlewares/validation.middleware";
import requireFeature from "../middlewares/feature.middleware";
import UsersController from "../controllers/user.controllers";
import {
  LoginDto,
  RegisterDto,
  VerifyEmailDto,
  ForgotPasswordDto,
  ResetPasswordDto,
  SendSignupOtpDto,
  VerifySignupOtpDto,
  ResendSignupOtpDto,
} from "../dtos/user.dto";

class UsersRoute implements Route {
  public path = "/users";
  public router = Router();
  public UsersController = new UsersController();

  constructor() {
    this.initializeRoutes();
  }

  private initializeRoutes() {
    // ── Authentication & Onboarding ───────────────────────────────────
    this.router.post(
      `/login`,
      validationMiddleware(LoginDto, "body"),
      this.UsersController.login
    );

    this.router.post(
      `/register`,
      requireFeature("AUTH_SIGNUP"),
      validationMiddleware(RegisterDto, "body"),
      this.UsersController.register
    );

    // ── Email OTP Sign-Up Flow ────────────────────────────────────────
    this.router.post(
      `/send-signup-otp`,
      requireFeature("AUTH_SIGNUP"),
      validationMiddleware(SendSignupOtpDto, "body"),
      this.UsersController.sendSignupOtp
    );

    this.router.post(
      `/verify-signup-otp`,
      requireFeature("AUTH_SIGNUP"),
      validationMiddleware(VerifySignupOtpDto, "body"),
      this.UsersController.verifySignupOtp
    );

    this.router.post(
      `/resend-signup-otp`,
      requireFeature("AUTH_SIGNUP"),
      validationMiddleware(ResendSignupOtpDto, "body"),
      this.UsersController.resendSignupOtp
    );

    // ── Current User Profile ──────────────────────────────────────────
    this.router.get(`/me`, this.UsersController.getMe);

    // ── Email Verification & Password Recovery ────────────────────────
    this.router.post(
      `/verify-email`,
      validationMiddleware(VerifyEmailDto, "body"),
      this.UsersController.verifyEmail
    );

    this.router.post(
      `/forgot-password`,
      validationMiddleware(ForgotPasswordDto, "body"),
      this.UsersController.forgotPassword
    );

    this.router.post(
      `/reset-password`,
      validationMiddleware(ResetPasswordDto, "body"),
      this.UsersController.resetPassword
    );
  }
}

export default UsersRoute;
