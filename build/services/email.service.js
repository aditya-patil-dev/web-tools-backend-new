"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.EmailService = void 0;
// src/services/email.service.ts
const nodemailer_1 = __importDefault(require("nodemailer"));
class EmailService {
    constructor() {
        this.transporter = null;
        this.initTransporter();
    }
    static getInstance() {
        if (!EmailService.instance) {
            EmailService.instance = new EmailService();
        }
        return EmailService.instance;
    }
    initTransporter() {
        const host = process.env.SMTP_HOST || "smtp.gmail.com";
        const port = Number(process.env.SMTP_PORT) || 587;
        const rawUser = process.env.SMTP_USER || "";
        const fromEmail = process.env.SMTP_FROM || "";
        // Gmail requires full email address for authentication
        const authUser = rawUser.includes("@") ? rawUser : (fromEmail || rawUser);
        const authPass = process.env.SMTP_PASS || "";
        if (authUser && authPass) {
            this.transporter = nodemailer_1.default.createTransport({
                host,
                port,
                secure: port === 465,
                auth: {
                    user: authUser,
                    pass: authPass,
                },
            });
        }
        else {
            console.warn("⚠️ SMTP credentials not fully configured. Email OTPs will be printed to console only.");
        }
    }
    /**
     * Send 6-digit OTP email for sign-up or verification
     */
    async sendOtpEmail(toEmail, otpCode, recipientName) {
        const fromAddress = process.env.SMTP_FROM || "no-reply@fusiontools.com";
        const displayName = recipientName ? recipientName.trim() : "there";
        // Always log OTP to console in development for convenient testing
        console.log(`\n========================================`);
        console.log(`🔑 [EMAIL OTP DISPATCH] To: ${toEmail}`);
        console.log(`👉 Code: ${otpCode}`);
        console.log(`========================================\n`);
        if (!this.transporter) {
            return { success: true };
        }
        const htmlContent = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Your Fusion Tools Verification Code</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b;">
  <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f8fafc; padding: 40px 20px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 520px; background-color: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.05);">
          
          <!-- Header Bar -->
          <tr>
            <td style="padding: 28px 36px; background: linear-gradient(135deg, #0a0f1d 0%, #1e293b 100%); border-bottom: 3px solid #ff6b35;">
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td>
                    <div style="font-size: 22px; font-weight: 800; color: #ffffff; letter-spacing: -0.5px;">
                      Fusion<span style="color: #ff6b35;">Tools</span>
                    </div>
                    <div style="font-size: 12px; color: #94a3b8; margin-top: 2px;">
                      Next-Gen Web Tools & SEO Intelligence
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding: 36px 36px 28px 36px;">
              <h1 style="margin: 0 0 12px 0; font-size: 20px; font-weight: 700; color: #0f172a;">
                Confirm your email address
              </h1>
              <p style="margin: 0 0 24px 0; font-size: 14.5px; line-height: 1.6; color: #475569;">
                Hello <strong>${displayName}</strong>,<br>
                Thank you for signing up for Fusion Tools. Use the 6-digit verification code below to complete your registration and activate your <strong>50 free credits</strong>:
              </p>

              <!-- OTP Code Display Card -->
              <div style="margin: 28px 0; padding: 20px; background-color: #fff7ed; border: 1.5px dashed #fdba74; border-radius: 12px; text-align: center;">
                <span style="display: block; font-size: 11px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; color: #ea580c; margin-bottom: 6px;">
                  Your One-Time Password
                </span>
                <span style="font-family: 'SF Mono', Consolas, Monaco, monospace; font-size: 36px; font-weight: 800; letter-spacing: 10px; color: #c2410c; display: inline-block;">
                  ${otpCode}
                </span>
              </div>

              <p style="margin: 0 0 16px 0; font-size: 13px; line-height: 1.5; color: #64748b;">
                ⏰ This code will expire in <strong>10 minutes</strong>.
              </p>
              <p style="margin: 0; font-size: 13px; line-height: 1.5; color: #94a3b8;">
                If you did not request this sign-up or didn't create an account, you can safely ignore this email.
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding: 20px 36px; background-color: #f8fafc; border-top: 1px solid #e2e8f0; text-align: center;">
              <p style="margin: 0; font-size: 12px; color: #94a3b8;">
                © ${new Date().getFullYear()} Fusion Tools Technologies. All rights reserved.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
    `;
        try {
            const info = await this.transporter.sendMail({
                from: `"Fusion Tools" <${fromAddress}>`,
                to: toEmail,
                subject: `Your Fusion Tools Verification Code: ${otpCode}`,
                text: `Your verification code is: ${otpCode}. It expires in 10 minutes.`,
                html: htmlContent,
            });
            return { success: true, messageId: info.messageId };
        }
        catch (err) {
            console.error("❌ Failed to dispatch OTP email via SMTP:", err.message);
            // Return success true so local / dev flow doesn't crash if SMTP fails
            return { success: false };
        }
    }
}
exports.EmailService = EmailService;
EmailService.instance = null;
exports.default = EmailService;
//# sourceMappingURL=email.service.js.map