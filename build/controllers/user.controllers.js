"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const user_services_1 = __importDefault(require("../services/user.services"));
const HttpException_1 = __importDefault(require("../exceptions/HttpException"));
class UsersController {
    constructor() {
        this.UsersService = new user_services_1.default();
        this.login = async (req, res, next) => {
            try {
                const { email, password, client } = req.body;
                if (!email || !password) {
                    throw new HttpException_1.default(400, "Email and password are required");
                }
                const result = await this.UsersService.login({
                    email,
                    password,
                    client,
                    ip: req.ip,
                    userAgent: req.headers["user-agent"] || null,
                });
                res.status(200).json({
                    success: true,
                    message: "Login successful",
                    data: {
                        user: result.user,
                        workspace: result.workspace,
                        credits: result.credits,
                    },
                    token: result.token,
                    expires_in: result.expiresInSeconds,
                });
            }
            catch (error) {
                next(error);
            }
        };
        this.register = async (req, res, next) => {
            try {
                const { full_name, email, password, phone_number } = req.body;
                const result = await this.UsersService.register({
                    full_name,
                    email,
                    password,
                    phone_number,
                    ip: req.ip,
                });
                res.status(201).json({
                    success: true,
                    message: "Account created successfully! Welcome to Fusiontools.",
                    data: {
                        user: result.user,
                        workspace: result.workspace,
                        credits: result.credits,
                    },
                    token: result.token,
                    expires_in: result.expiresInSeconds,
                    verification_token: result.verificationToken,
                });
            }
            catch (error) {
                next(error);
            }
        };
        this.sendSignupOtp = async (req, res, next) => {
            try {
                const { full_name, email, password, phone_number } = req.body;
                const result = await this.UsersService.sendSignupOtp({
                    full_name,
                    email,
                    password,
                    phone_number,
                    ip: req.ip,
                });
                res.status(200).json({
                    success: true,
                    message: result.message,
                });
            }
            catch (error) {
                next(error);
            }
        };
        this.verifySignupOtp = async (req, res, next) => {
            try {
                const { email, otp } = req.body;
                const result = await this.UsersService.verifySignupOtp({
                    email,
                    otp,
                    ip: req.ip,
                });
                res.status(201).json({
                    success: true,
                    message: "Email verified successfully! Welcome to Fusion Tools.",
                    data: {
                        user: result.user,
                        workspace: result.workspace,
                        credits: result.credits,
                    },
                    token: result.token,
                    expires_in: result.expiresInSeconds,
                });
            }
            catch (error) {
                next(error);
            }
        };
        this.resendSignupOtp = async (req, res, next) => {
            try {
                const { email } = req.body;
                const result = await this.UsersService.resendSignupOtp(email);
                res.status(200).json({
                    success: true,
                    message: result.message,
                });
            }
            catch (error) {
                next(error);
            }
        };
        this.getMe = async (req, res, next) => {
            var _a;
            try {
                const userId = (_a = req.user) === null || _a === void 0 ? void 0 : _a.id;
                if (!userId) {
                    throw new HttpException_1.default(401, "Unauthorized");
                }
                const result = await this.UsersService.getMe(userId);
                res.status(200).json({
                    success: true,
                    data: result,
                });
            }
            catch (error) {
                next(error);
            }
        };
        this.verifyEmail = async (req, res, next) => {
            try {
                const { token } = req.body;
                if (!token) {
                    throw new HttpException_1.default(400, "Verification token is required");
                }
                await this.UsersService.verifyEmail(token);
                res.status(200).json({
                    success: true,
                    message: "Email verified successfully!",
                });
            }
            catch (error) {
                next(error);
            }
        };
        this.forgotPassword = async (req, res, next) => {
            try {
                const { email } = req.body;
                if (!email) {
                    throw new HttpException_1.default(400, "Email is required");
                }
                const result = await this.UsersService.forgotPassword(email);
                res.status(200).json({
                    success: true,
                    message: "If an account exists with this email, a reset instructions link has been generated.",
                    reset_token: result.resetToken, // for testing / development
                });
            }
            catch (error) {
                next(error);
            }
        };
        this.resetPassword = async (req, res, next) => {
            try {
                const { token, new_password } = req.body;
                if (!token || !new_password) {
                    throw new HttpException_1.default(400, "Token and new password are required");
                }
                await this.UsersService.resetPassword(token, new_password);
                res.status(200).json({
                    success: true,
                    message: "Password reset successfully. You can now login with your new password.",
                });
            }
            catch (error) {
                next(error);
            }
        };
    }
}
exports.default = UsersController;
//# sourceMappingURL=user.controllers.js.map