import { NextFunction, Request, Response } from "express";
import UsersService from "../services/user.services";
import HttpException from "../exceptions/HttpException";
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

class UsersController {
  public UsersService = new UsersService();

  public login = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const { email, password, client } = req.body as LoginDto;

      if (!email || !password) {
        throw new HttpException(400, "Email and password are required");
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
    } catch (error) {
      next(error);
    }
  };

  public register = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const { full_name, email, password, phone_number } = req.body as RegisterDto;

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
    } catch (error) {
      next(error);
    }
  };

  public sendSignupOtp = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { full_name, email, password, phone_number } = req.body as SendSignupOtpDto;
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
    } catch (error) {
      next(error);
    }
  };

  public verifySignupOtp = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { email, otp } = req.body as VerifySignupOtpDto;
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
    } catch (error) {
      next(error);
    }
  };

  public resendSignupOtp = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { email } = req.body as ResendSignupOtpDto;
      const result = await this.UsersService.resendSignupOtp(email);

      res.status(200).json({
        success: true,
        message: result.message,
      });
    } catch (error) {
      next(error);
    }
  };

  public getMe = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId = (req as any).user?.id;
      if (!userId) {
        throw new HttpException(401, "Unauthorized");
      }

      const result = await this.UsersService.getMe(userId);

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  };

  public verifyEmail = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const { token } = req.body as VerifyEmailDto;
      if (!token) {
        throw new HttpException(400, "Verification token is required");
      }

      await this.UsersService.verifyEmail(token);

      res.status(200).json({
        success: true,
        message: "Email verified successfully!",
      });
    } catch (error) {
      next(error);
    }
  };

  public forgotPassword = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const { email } = req.body as ForgotPasswordDto;
      if (!email) {
        throw new HttpException(400, "Email is required");
      }

      const result = await this.UsersService.forgotPassword(email);

      res.status(200).json({
        success: true,
        message: "If an account exists with this email, a reset instructions link has been generated.",
        reset_token: result.resetToken, // for testing / development
      });
    } catch (error) {
      next(error);
    }
  };

  public resetPassword = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const { token, new_password } = req.body as ResetPasswordDto;
      if (!token || !new_password) {
        throw new HttpException(400, "Token and new password are required");
      }

      await this.UsersService.resetPassword(token, new_password);

      res.status(200).json({
        success: true,
        message: "Password reset successfully. You can now login with your new password.",
      });
    } catch (error) {
      next(error);
    }
  };
}

export default UsersController;
