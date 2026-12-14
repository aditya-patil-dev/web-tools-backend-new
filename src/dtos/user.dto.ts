import { IsEmail, IsEnum, IsOptional, IsString, MinLength, MaxLength } from "class-validator";

export enum LoginClient {
  ADMIN = "admin",
  CUSTOMER = "customer",
}

export class LoginDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(6)
  password: string;

  @IsOptional()
  @IsEnum(LoginClient)
  client?: LoginClient;
}

export class RegisterDto {
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  full_name: string;

  @IsEmail()
  email: string;

  @IsString()
  @MinLength(6)
  password: string;

  @IsOptional()
  @IsString()
  phone_number?: string;
}

export class VerifyEmailDto {
  @IsString()
  token: string;
}

export class ForgotPasswordDto {
  @IsEmail()
  email: string;
}

export class ResetPasswordDto {
  @IsString()
  token: string;

  @IsString()
  @MinLength(6)
  new_password: string;
}

export class SendSignupOtpDto {
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  full_name: string;

  @IsEmail()
  email: string;

  @IsString()
  @MinLength(6)
  password: string;

  @IsOptional()
  @IsString()
  phone_number?: string;
}

export class VerifySignupOtpDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(6)
  @MaxLength(6)
  otp: string;
}

export class ResendSignupOtpDto {
  @IsEmail()
  email: string;
}
