import {
  Controller,
  Post,
  Body,
  UseGuards,
  Get,
  Request,
  Logger,
  UnauthorizedException,
  ValidationPipe,
  Query,
  Param,
  Patch,
  ForbiddenException,
  Res,
  Headers,
  NotFoundException,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { GoogleAuthService } from './google-auth.service';
import { LocalAuthGuard } from './guards/local-auth.guard';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RolesGuard } from './guards/roles.guard';
import { Roles } from './decorators/roles.decorator';
import { RegisterDto } from './dto/register.dto';
import { VerifyEmailDto } from './dto/verify-email.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { VerifyOtpDto } from './dto/verify-otp.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { UpdateRoleDto } from './dto/update-role.dto';
import { GoogleLoginDto } from './dto/google-login.dto';
import { Response } from 'express';
import { UserEntity } from './entities/user.entity';

@Controller('auth')
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(
    private authService: AuthService,
    private googleAuthService: GoogleAuthService,
  ) {}

  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @UseGuards(LocalAuthGuard)
  @Post('login')
  async login(@Request() req) {
    this.logger.log(`Login attempt for user: ${req.body.email}`);
    return this.authService.login(req.user);
  }

  @Throttle({ default: { limit: 3, ttl: 60000 } })
  @Post('register')
  async register(@Body(ValidationPipe) registerDto: RegisterDto) {
    return this.authService.register(registerDto);
  }

  @Get('verify')
  async verifyEmail(@Query(ValidationPipe) verifyEmailDto: VerifyEmailDto) {
    return this.authService.verifyEmail(verifyEmailDto);
  }

  @Throttle({ default: { limit: 3, ttl: 60000 } })
  @Post('resend-verification')
  async resendVerification(@Body() body: { email: string }) {
    return this.authService.resendVerificationEmail(body.email);
  }

  @Throttle({ default: { limit: 3, ttl: 60000 } })
  @Post('forgot-password')
  async forgotPassword(
    @Body(ValidationPipe) forgotPasswordDto: ForgotPasswordDto,
  ) {
    this.logger.log(
      `Forgot password request for email: ${forgotPasswordDto.Email}`,
    );
    return this.authService.forgotPassword(forgotPasswordDto);
  }

  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('verify-otp')
  async verifyOtp(@Body(ValidationPipe) verifyOtpDto: VerifyOtpDto) {
    this.logger.log(`OTP verification for email: ${verifyOtpDto.Email}`);
    return this.authService.verifyOtp(verifyOtpDto);
  }

  @Throttle({ default: { limit: 3, ttl: 60000 } })
  @Post('reset-password')
  async resetPassword(
    @Body(ValidationPipe) resetPasswordDto: ResetPasswordDto,
  ) {
    this.logger.log(`Password reset for email: ${resetPasswordDto.Email}`);
    return this.authService.resetPassword(resetPasswordDto);
  }

  @UseGuards(JwtAuthGuard)
  @Get('profile')
  getProfile(@Request() req) {
    return {
      success: true,
      user: req.user,
    };
  }

  @Get('verify-token')
  @UseGuards(JwtAuthGuard)
  verifyToken(@Request() req) {
    return {
      isValid: true,
      user: req.user,
    };
  }

  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('validate')
  async validateToken(@Body() body: { token: string }) {
    try {
      const decoded = await this.authService.validateToken(body.token);
      return {
        success: true,
        valid: true,
        user: decoded,
      };
    } catch (error) {
      return {
        success: false,
        valid: false,
        message:
          error instanceof UnauthorizedException
            ? error.message
            : 'Token validation failed',
      };
    }
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @Patch('users/:userId/role')
  async updateUserRole(
    @Param('userId') userId: string,
    @Body(ValidationPipe) updateRoleDto: UpdateRoleDto,
    @Request() req,
  ) {
    this.logger.log(`Admin ${req.user.email} updating role for user ${userId} to ${updateRoleDto.Role}`);
    return this.authService.updateUserRole(userId, updateRoleDto.Role);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @Get('users')
  async getAllUsers() {
    return this.authService.getAllUsers();
  }

  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('google')
  async googleLogin(
    @Body(ValidationPipe) googleLoginDto: GoogleLoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.logger.log('Google login attempt');
    
    try {
      // Get the token from either IdToken or GoogleToken field
      const idToken = googleLoginDto.IdToken || googleLoginDto.GoogleToken;
      
      if (!idToken) {
        throw new UnauthorizedException('No Google token provided');
      }
      
      // Validate the Google token and get user details
      const googleUser = await this.googleAuthService.validateGoogleToken(idToken);
      
      // Create a properly typed user object
      const typedUser: UserEntity = Object.assign(new UserEntity(), googleUser);
      
      // Login the user with our application's authentication
      const loginResult = await this.authService.login(typedUser);
      
      // Set JWT in a cookie if configured to do so
      if (this.authService.shouldSetCookie()) {
        const { accessToken, expiresIn } = loginResult;
        res.cookie('jwt', accessToken, {
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'lax',
          maxAge: expiresIn * 1000,
        });
      }
      
      return loginResult;
    } catch (error) {
      this.logger.error(`Google login failed: ${error.message}`, error.stack);
      throw new UnauthorizedException('Google authentication failed');
    }
  }

  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('google/login')
  async googleLoginAlternative(
    @Body(ValidationPipe) googleLoginDto: GoogleLoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.googleLogin(googleLoginDto, res);
  }

  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @UseGuards(JwtAuthGuard)
  @Post('logout')
  async logout(@Request() req, @Headers('authorization') authHeader: string) {
    // Extract token from Authorization header
    const token = authHeader?.split(' ')[1];
    
    if (!token) {
      throw new UnauthorizedException('No token provided');
    }
    
    this.logger.log(`Logout attempt for user: ${req.user.email}`);
    return this.authService.logout(token, req.user.userId);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @Get('users/:userId')
  async getUserDetails(@Param('userId') userId: string) {
    this.logger.log(`Admin requesting details for user ${userId}`);
    try {
      return this.authService.getUserDetails(userId);
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      this.logger.error(`Error getting user details: ${error.message}`, error.stack);
      throw new ForbiddenException('Failed to retrieve user details');
    }
  }
}
