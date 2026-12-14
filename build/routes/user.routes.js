"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const validation_middleware_1 = __importDefault(require("../middlewares/validation.middleware"));
const feature_middleware_1 = __importDefault(require("../middlewares/feature.middleware"));
const user_controllers_1 = __importDefault(require("../controllers/user.controllers"));
const user_dto_1 = require("../dtos/user.dto");
class UsersRoute {
    constructor() {
        this.path = "/users";
        this.router = (0, express_1.Router)();
        this.UsersController = new user_controllers_1.default();
        this.initializeRoutes();
    }
    initializeRoutes() {
        // ── Authentication & Onboarding ───────────────────────────────────
        this.router.post(`/login`, (0, validation_middleware_1.default)(user_dto_1.LoginDto, "body"), this.UsersController.login);
        this.router.post(`/register`, (0, feature_middleware_1.default)("AUTH_SIGNUP"), (0, validation_middleware_1.default)(user_dto_1.RegisterDto, "body"), this.UsersController.register);
        // ── Email OTP Sign-Up Flow ────────────────────────────────────────
        this.router.post(`/send-signup-otp`, (0, feature_middleware_1.default)("AUTH_SIGNUP"), (0, validation_middleware_1.default)(user_dto_1.SendSignupOtpDto, "body"), this.UsersController.sendSignupOtp);
        this.router.post(`/verify-signup-otp`, (0, feature_middleware_1.default)("AUTH_SIGNUP"), (0, validation_middleware_1.default)(user_dto_1.VerifySignupOtpDto, "body"), this.UsersController.verifySignupOtp);
        this.router.post(`/resend-signup-otp`, (0, feature_middleware_1.default)("AUTH_SIGNUP"), (0, validation_middleware_1.default)(user_dto_1.ResendSignupOtpDto, "body"), this.UsersController.resendSignupOtp);
        // ── Current User Profile ──────────────────────────────────────────
        this.router.get(`/me`, this.UsersController.getMe);
        // ── Email Verification & Password Recovery ────────────────────────
        this.router.post(`/verify-email`, (0, validation_middleware_1.default)(user_dto_1.VerifyEmailDto, "body"), this.UsersController.verifyEmail);
        this.router.post(`/forgot-password`, (0, validation_middleware_1.default)(user_dto_1.ForgotPasswordDto, "body"), this.UsersController.forgotPassword);
        this.router.post(`/reset-password`, (0, validation_middleware_1.default)(user_dto_1.ResetPasswordDto, "body"), this.UsersController.resetPassword);
    }
}
exports.default = UsersRoute;
//# sourceMappingURL=user.routes.js.map