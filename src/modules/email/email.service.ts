import { Injectable, Logger } from '@nestjs/common';
import { MailerService } from '@nestjs-modules/mailer';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly frontendUrl: string;

  constructor(
    private readonly mailerService: MailerService,
    private readonly configService: ConfigService,
  ) {
    this.frontendUrl = this.configService.get<string>(
      'FRONTEND_URL',
      'http://localhost:3000',
    );
  }

  async sendVerificationEmail(email: string, token: string): Promise<boolean> {
    try {
      const verificationUrl = `${this.frontendUrl}/auth/verify?token=${token}`;

      await this.mailerService.sendMail({
        from: this.configService.get('EMAIL_FROM_ADDRESS'),
        to: email,
        subject: 'Verify Your Email Address',
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 5px;">
            <h2 style="color: #333; text-align: center;">Email Verification</h2>
            <p style="color: #555; font-size: 16px; line-height: 1.6;">Thank you for registering with our service.</p>
            <p style="color: #555; font-size: 16px; line-height: 1.6;">Please click the button below to verify your email address:</p>
            <div style="text-align: center; margin: 30px 0;">
              <a href="${verificationUrl}" style="background-color: #4CAF50; color: white; padding: 12px 25px; text-decoration: none; border-radius: 4px; font-weight: bold; display: inline-block;">Verify Email Address</a>
            </div>
            <p style="color: #555; font-size: 16px; line-height: 1.6;">If you did not create an account, please ignore this email.</p>
            <p style="color: #555; font-size: 16px; line-height: 1.6;">If the button above doesn't work, please copy and paste the following link into your browser:</p>
            <p style="color: #555; font-size: 14px; word-break: break-all; background-color: #f5f5f5; padding: 10px; border-radius: 4px;">${verificationUrl}</p>
            <div style="margin-top: 30px; border-top: 1px solid #e0e0e0; padding-top: 20px; text-align: center; color: #999; font-size: 14px;">
              &copy; ${new Date().getFullYear()} E-commerce AI API. All rights reserved.
            </div>
          </div>
        `,
      });

      this.logger.log(`Verification email sent to: ${email}`);
      return true;
    } catch (error) {
      this.logger.error(
        `Failed to send verification email to ${email}: ${error.message}`,
      );
      return false;
    }
  }

  async sendPasswordResetOtp(email: string, otp: string): Promise<boolean> {
    try {
      await this.mailerService.sendMail({
        from: this.configService.get('EMAIL_FROM_ADDRESS'),
        to: email,
        subject: 'Password Reset OTP',
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 5px;">
            <h2 style="color: #333; text-align: center;">Password Reset Request</h2>
            <p style="color: #555; font-size: 16px; line-height: 1.6;">We received a request to reset your password.</p>
            <p style="color: #555; font-size: 16px; line-height: 1.6;">Your One-Time Password (OTP) is:</p>
            <div style="text-align: center; margin: 30px 0;">
              <div style="background-color: #f5f5f5; padding: 15px; border-radius: 4px; font-size: 24px; font-weight: bold; letter-spacing: 5px;">${otp}</div>
            </div>
            <p style="color: #555; font-size: 16px; line-height: 1.6;">This OTP will expire in 15 minutes.</p>
            <p style="color: #555; font-size: 16px; line-height: 1.6;">If you did not request a password reset, please ignore this email or contact support if you have concerns.</p>
            <div style="margin-top: 30px; border-top: 1px solid #e0e0e0; padding-top: 20px; text-align: center; color: #999; font-size: 14px;">
              &copy; ${new Date().getFullYear()} E-commerce AI API. All rights reserved.
            </div>
          </div>
        `,
      });

      this.logger.log(`Password reset OTP sent to: ${email}`);
      return true;
    } catch (error) {
      this.logger.error(
        `Failed to send password reset OTP to ${email}: ${error.message}`,
      );
      return false;
    }
  }
}
