import {
  Injectable,
  Logger,
  UnauthorizedException,
  BadRequestException,
  ConflictException,
  NotFoundException,
  InternalServerErrorException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { v4 as uuidv4 } from 'uuid';
import { UserEntity } from './entities/user.entity';
import { VerificationTokenEntity } from './entities/verification-token.entity';
import { TokenBlacklistEntity } from './entities/token-blacklist.entity';
import { RegisterDto } from './dto/register.dto';
import { VerifyEmailDto } from './dto/verify-email.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { VerifyOtpDto } from './dto/verify-otp.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { EmailService } from '../email/email.service';
import { Cron } from '@nestjs/schedule';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @InjectRepository(UserEntity)
    private userRepository: Repository<UserEntity>,
    @InjectRepository(VerificationTokenEntity)
    private verificationTokenRepository: Repository<VerificationTokenEntity>,
    @InjectRepository(TokenBlacklistEntity)
    private tokenBlacklistRepository: Repository<TokenBlacklistEntity>,
    private emailService: EmailService,
    private jwtService: JwtService,
    private configService: ConfigService,
    private dataSource: DataSource,
  ) {}

  async validateUser(email: string, password: string): Promise<any> {
    const user = await this.userRepository.findOne({
      where: { Email: email },
    });

    if (!user) {
      this.logger.warn(`User not found: ${email}`);
      return null;
    }

    // Verify password
    const isPasswordValid = await bcrypt.compare(password, user.Password);
    if (!isPasswordValid) {
      this.logger.warn(`Invalid password for user: ${email}`);
      return null;
    }

    // Check if user is verified
    if (user.Status === 'unverified') {
      this.logger.warn(`Unverified user attempted login: ${email}`);
      throw new UnauthorizedException(
        'Please verify your email address before logging in',
      );
    }

    // Return user without password
    const { Password: _, ...result } = user;
    return result;
  }

  async login(user: Omit<UserEntity, 'Password'>) {
    try {
      if (!user || !user.Id || !user.Email) {
        this.logger.error('Invalid user data provided for login');
        throw new UnauthorizedException('Invalid user data');
      }

      // Verify user exists in database
      const existingUser = await this.userRepository.findOne({
        where: { Id: user.Id, Email: user.Email },
      });

      if (!existingUser) {
        this.logger.error(`User not found in database: ${user.Email}`);
        throw new UnauthorizedException('User not found');
      }

      // Verify user status
      if (existingUser.Status !== 'active') {
        if (existingUser.Status === 'unverified') {
          this.logger.error(`Unverified user attempted login: ${user.Email}`);
          throw new UnauthorizedException(
            'Please verify your email address before logging in',
          );
        } else {
          this.logger.error(`Inactive user attempted login: ${user.Email}`);
          throw new UnauthorizedException('User account is not active');
        }
      }

      this.logger.log(`User login attempt: ${user.Email}`);

      // Generate a unique JWT ID for this token
      const jwtId = uuidv4();

      const payload = {
        sub: existingUser.Id,
        email: existingUser.Email,
        firstName: existingUser.FirstName,
        lastName: existingUser.LastName,
        status: existingUser.Status,
        role: existingUser.Role,
        jti: jwtId, // Add JWT ID to payload
      };

      const expiresIn = parseInt(
        this.configService.get<string>('JWT_EXPIRES_IN_SECONDS', '86400'),
        10,
      ); // Default to 24 hours

      const accessToken = this.jwtService.sign(payload, {
        secret: this.configService.get<string>('JWT_SECRET'),
        expiresIn: `${expiresIn}s`,
      });

      this.logger.log(`User logged in successfully: ${user.Email}`);

      return {
        success: true,
        user: {
          id: existingUser.Id,
          email: existingUser.Email,
          firstName: existingUser.FirstName,
          lastName: existingUser.LastName,
          status: existingUser.Status,
          role: existingUser.Role,
        },
        accessToken,
        expiresIn,
      };
    } catch (error) {
      this.logger.error(
        `Login failed for user ${user?.Email}: ${error.message}`,
      );
      throw new UnauthorizedException(error.message || 'Login failed');
    }
  }

  async register(registerDto: RegisterDto) {
    try {
      // Check if user already exists
      const existingUser = await this.userRepository.findOne({
        where: { Email: registerDto.Email },
      });

      if (existingUser) {
        this.logger.warn(`Registration failed: Email already exists: ${registerDto.Email}`);
        throw new ConflictException('Email already exists');
      }

      // Create new user
      const newUser = new UserEntity();
      newUser.Email = registerDto.Email;
      newUser.FirstName = registerDto.FirstName;
      newUser.LastName = registerDto.LastName;
      newUser.Status = 'unverified';
      newUser.Role = 'user'; // Set default role to 'user'
      
      // Hash password
      const salt = await bcrypt.genSalt();
      newUser.Password = await bcrypt.hash(registerDto.Password, salt);

      // Save user
      const savedUser = await this.userRepository.save(newUser);
      this.logger.log(`User registered successfully: ${registerDto.Email}`);

      // Generate verification token
      const verificationToken = await this.createVerificationToken(savedUser.Id);
      
      // Send verification email
      await this.emailService.sendVerificationEmail(
        savedUser.Email,
        verificationToken.Token
      );

      return {
        success: true,
        message: 'Registration successful. Please check your email to verify your account.',
      };
    } catch (error) {
      this.logger.error(`Registration error: ${error.message}`, error.stack);
      if (error instanceof ConflictException) {
        throw error;
      }
      throw new InternalServerErrorException('Registration failed');
    }
  }

  async verifyEmail(verifyEmailDto: VerifyEmailDto): Promise<any> {
    try {
      // Find the verification token
      const verificationToken = await this.verificationTokenRepository.findOne({
        where: {
          Token: verifyEmailDto.token,
          Used: false,
          Type: 'email_verification',
        },
        relations: ['User'],
      });

      if (!verificationToken) {
        throw new NotFoundException('Invalid or expired verification token');
      }

      // Check if token is expired
      if (new Date() > verificationToken.ExpiresAt) {
        throw new BadRequestException('Verification token has expired');
      }

      // Mark token as used
      verificationToken.Used = true;
      await this.verificationTokenRepository.save(verificationToken);

      // Update user status
      const user = verificationToken.User;
      user.Status = 'active';
      await this.userRepository.save(user);

      this.logger.log(`Email verified for user: ${user.Email}`);

      return {
        success: true,
        message: 'Email verified successfully. You can now log in.',
      };
    } catch (error) {
      this.logger.error(`Email verification failed: ${error.message}`);

      if (
        error instanceof NotFoundException ||
        error instanceof BadRequestException
      ) {
        throw error;
      }

      throw new BadRequestException('Email verification failed');
    }
  }

  async resendVerificationEmail(email: string): Promise<any> {
    try {
      // Find user by email
      const user = await this.userRepository.findOne({
        where: { Email: email },
      });

      if (!user) {
        throw new NotFoundException('User not found');
      }

      if (user.Status === 'active') {
        throw new BadRequestException('User is already verified');
      }

      // Delete any existing verification tokens
      await this.verificationTokenRepository.delete({
        UserId: user.Id,
        Type: 'email_verification',
        Used: false,
      });

      // Generate new verification token
      const verificationToken = await this.createVerificationToken(user.Id.toString());

      // Send verification email
      await this.emailService.sendVerificationEmail(
        user.Email,
        verificationToken.Token,
      );

      this.logger.log(`Verification email resent to: ${email}`);

      return {
        success: true,
        message:
          'Verification email sent. Please check your email to verify your account.',
      };
    } catch (error) {
      this.logger.error(
        `Failed to resend verification email: ${error.message}`,
      );

      if (
        error instanceof NotFoundException ||
        error instanceof BadRequestException
      ) {
        throw error;
      }

      throw new BadRequestException('Failed to resend verification email');
    }
  }

  private async createVerificationToken(
    userId: string,
  ): Promise<VerificationTokenEntity> {
    // Generate a unique token
    const token = uuidv4();

    // Set expiration date (24 hours from now)
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + 24);

    // Create token entity
    const verificationToken = this.verificationTokenRepository.create({
      Token: token,
      UserId: userId,
      Type: 'email_verification',
      ExpiresAt: expiresAt,
    });

    // Save token to database
    return await this.verificationTokenRepository.save(verificationToken);
  }

  async validateToken(token: string) {
    try {
      // Check if token is blacklisted
      const isBlacklisted = await this.isTokenBlacklisted(token);
      if (isBlacklisted) {
        this.logger.warn('Attempt to use blacklisted token');
        throw new UnauthorizedException('Token has been revoked');
      }

      // Verify token
      const decoded = this.jwtService.verify(token, {
        secret: this.configService.get<string>('JWT_SECRET'),
      });
      return decoded;
    } catch (error) {
      this.logger.error(`Token validation failed: ${error.message}`);
      throw new UnauthorizedException('Invalid token');
    }
  }

  // For creating users
  async hashPassword(password: string): Promise<string> {
    const saltRounds = 10;
    return bcrypt.hash(password, saltRounds);
  }

  // Generate a 6-digit OTP
  private generateOtp(): string {
    // Generate a 6-digit OTP
    return Math.floor(100000 + Math.random() * 900000).toString();
  }

  async forgotPassword(forgotPasswordDto: ForgotPasswordDto): Promise<any> {
    try {
      const { Email } = forgotPasswordDto;

      // Check if user exists
      const user = await this.userRepository.findOne({ where: { Email } });
      if (!user) {
        // For security reasons, don't reveal if email exists
        return {
          success: true,
          message:
            'If your email exists in our system, you will receive a password reset OTP shortly.',
        };
      }

      // Generate OTP
      const otp = this.generateOtp();

      // Set expiration time (15 minutes from now)
      const expirationTime = new Date();
      expirationTime.setMinutes(expirationTime.getMinutes() + 15);

      // Save OTP to verification tokens
      const verificationToken = this.verificationTokenRepository.create({
        Token: otp,
        UserId: user.Id,
        Type: 'password_reset',
        Used: false,
        ExpiresAt: expirationTime,
      });

      await this.verificationTokenRepository.save(verificationToken);

      // Send OTP email
      await this.emailService.sendPasswordResetOtp(Email, otp);

      this.logger.log(`Password reset OTP sent to: ${Email}`);

      return {
        success: true,
        message:
          'If your email exists in our system, you will receive a password reset OTP shortly.',
      };
    } catch (error) {
      this.logger.error(`Forgot password request failed: ${error.message}`);
      throw new BadRequestException(
        'Failed to process forgot password request',
      );
    }
  }

  async verifyOtp(verifyOtpDto: VerifyOtpDto): Promise<any> {
    try {
      const { Email, Otp } = verifyOtpDto;

      // Check if user exists
      const user = await this.userRepository.findOne({ where: { Email } });
      if (!user) {
        throw new NotFoundException('User not found');
      }

      // Find the verification token
      const verificationToken = await this.verificationTokenRepository.findOne({
        where: {
          Token: Otp,
          UserId: user.Id,
          Used: false,
          Type: 'password_reset',
        },
      });

      if (!verificationToken) {
        throw new BadRequestException('Invalid or expired OTP');
      }

      // Check if token is expired
      if (new Date() > verificationToken.ExpiresAt) {
        throw new BadRequestException('OTP has expired');
      }

      return {
        success: true,
        message: 'OTP verified successfully',
        valid: true,
      };
    } catch (error) {
      this.logger.error(`OTP verification failed: ${error.message}`);

      if (
        error instanceof BadRequestException ||
        error instanceof NotFoundException
      ) {
        throw error;
      }

      throw new BadRequestException('OTP verification failed');
    }
  }

  async resetPassword(resetPasswordDto: ResetPasswordDto): Promise<any> {
    try {
      const { Email, Otp, Password, ConfirmPassword } = resetPasswordDto;

      // Check if passwords match
      if (Password !== ConfirmPassword) {
        throw new BadRequestException('Passwords do not match');
      }

      // Check if user exists
      const user = await this.userRepository.findOne({ where: { Email } });
      if (!user) {
        throw new NotFoundException('User not found');
      }

      // Find the verification token
      const verificationToken = await this.verificationTokenRepository.findOne({
        where: {
          Token: Otp,
          UserId: user.Id,
          Used: false,
          Type: 'password_reset',
        },
      });

      if (!verificationToken) {
        throw new BadRequestException('Invalid or expired OTP');
      }

      // Check if token is expired
      if (new Date() > verificationToken.ExpiresAt) {
        throw new BadRequestException('OTP has expired');
      }

      // Mark token as used
      verificationToken.Used = true;
      await this.verificationTokenRepository.save(verificationToken);

      // Update user password
      const hashedPassword = await this.hashPassword(Password);
      user.Password = hashedPassword;
      await this.userRepository.save(user);

      this.logger.log(`Password reset successful for user: ${Email}`);

      return {
        success: true,
        message: 'Password reset successful',
      };
    } catch (error) {
      this.logger.error(`Password reset failed: ${error.message}`);

      if (
        error instanceof BadRequestException ||
        error instanceof NotFoundException
      ) {
        throw error;
      }

      throw new BadRequestException('Password reset failed');
    }
  }

  async updateUserRole(userId: string, role: string): Promise<any> {
    try {
      // Find user by ID
      const user = await this.userRepository.findOne({
        where: { Id: userId },
      });

      if (!user) {
        this.logger.error(`User not found for role update: ${userId}`);
        throw new NotFoundException('User not found');
      }

      // Update user role
      user.Role = role;
      const updatedUser = await this.userRepository.save(user);
      
      this.logger.log(`Role updated for user ${userId} to ${role}`);

      // Remove password from response
      const { Password, ...result } = updatedUser;

      return {
        success: true,
        message: 'User role updated successfully',
        user: result,
      };
    } catch (error) {
      this.logger.error(`Failed to update user role: ${error.message}`, error.stack);
      
      if (error instanceof NotFoundException) {
        throw error;
      }
      
      throw new InternalServerErrorException('Failed to update user role');
    }
  }

  async getAllUsers(): Promise<any> {
    try {
      const users = await this.userRepository.find();
      
      // Remove passwords from user objects
      const safeUsers = users.map(user => {
        const { Password, ...userWithoutPassword } = user;
        return userWithoutPassword;
      });
      
      return {
        success: true,
        users: safeUsers,
      };
    } catch (error) {
      this.logger.error(`Failed to get all users: ${error.message}`, error.stack);
      throw new InternalServerErrorException('Failed to get users');
    }
  }

  shouldSetCookie(): boolean {
    return this.configService.get<string>('AUTH_COOKIE_ENABLED', 'true') === 'true';
  }

  /**
   * Logs out a user by blacklisting their token
   * @param token The JWT token to blacklist
   * @param userId The user ID associated with the token
   * @returns Success message
   */
  async logout(token: string, userId: string): Promise<any> {
    try {
      // Decode token to get expiration and JWT ID
      const decoded = this.jwtService.decode(token) as any;
      
      if (!decoded || !decoded.jti || !decoded.exp) {
        throw new BadRequestException('Invalid token format');
      }

      // Convert expiration timestamp to Date
      const expiresAt = new Date(decoded.exp * 1000);

      // Create blacklist entry
      const blacklistEntry = new TokenBlacklistEntity();
      blacklistEntry.Token = token;
      blacklistEntry.UserId = userId;
      blacklistEntry.JwtId = decoded.jti;
      blacklistEntry.ExpiresAt = expiresAt;

      await this.tokenBlacklistRepository.save(blacklistEntry);
      
      this.logger.log(`Token blacklisted for user: ${userId}`);
      
      return {
        success: true,
        message: 'Logged out successfully',
      };
    } catch (error) {
      this.logger.error(`Logout failed: ${error.message}`);
      if (error instanceof BadRequestException) {
        throw error;
      }
      throw new InternalServerErrorException('Logout failed');
    }
  }

  /**
   * Checks if a token is blacklisted
   * @param token The JWT token to check
   * @returns true if blacklisted, false otherwise
   */
  async isTokenBlacklisted(token: string): Promise<boolean> {
    try {
      // Optimize by first checking if token exists in blacklist
      const count = await this.tokenBlacklistRepository.count({
        where: { Token: token },
      });
      
      return count > 0;
    } catch (error) {
      this.logger.error(`Error checking token blacklist: ${error.message}`);
      return false;
    }
  }

  /**
   * Clean up expired blacklisted tokens
   * Runs daily at 1:00 AM
   */
  @Cron('0 1 * * *')
  async cleanupBlacklistedTokens() {
    try {
      const now = new Date();
      
      const result = await this.tokenBlacklistRepository
        .createQueryBuilder()
        .delete()
        .from(TokenBlacklistEntity)
        .where('ExpiresAt < :now', { now })
        .execute();
      
      this.logger.log(`Cleaned up ${result.affected} expired blacklisted tokens`);
    } catch (error) {
      this.logger.error(`Failed to clean up blacklisted tokens: ${error.message}`);
    }
  }

  /**
   * Get detailed user information for admin purposes
   */
  async getUserDetails(userId: string) {
    // Find the user
    const user = await this.userRepository.findOne({
      where: { Id: userId },
    });

    if (!user) {
      throw new NotFoundException(`User with ID ${userId} not found`);
    }

    // Get user's active subscriptions
    const activeSubscriptions = await this.dataSource.query(`
      SELECT 
        us.*, 
        sp."Name" as "PlanName", 
        sp."Description" as "PlanDescription",
        sp."MaxTokens" as "PlanMaxTokens"
      FROM 
        "UserSubscriptions" us
      JOIN 
        "Subscriptions" sp ON us."SubscriptionPlanId" = sp."Id"
      WHERE 
        us."UserId" = $1 
        AND us."Status" = 'active'
    `, [userId]);

    // Get user's API keys
    const apiKeys = await this.dataSource.query(`
      SELECT 
        "Id", "Name", "Key", "Status", "ExpiresAt", "UsageLimit", "CurrentUsage", "CreatedAt", "UpdatedAt"
      FROM 
        "ApiKeys"
      WHERE 
        "UserId" = $1
    `, [userId]);

    // Get user's transaction history
    const transactions = await this.dataSource.query(`
      SELECT 
        "Id", "TransactionId", "Amount", "Currency", "PaymentMethod", "Status", "Type", "Description", "CreatedAt"
      FROM 
        "Transactions"
      WHERE 
        "UserId" = $1
      ORDER BY
        "CreatedAt" DESC
      LIMIT 10
    `, [userId]);

    // Mask sensitive information and format the response
    const { Password, ...userInfo } = user;

    return {
      success: true,
      user: userInfo,
      subscriptions: activeSubscriptions,
      apiKeys: apiKeys.map(key => ({
        ...key,
        Key: key.Key ? `${key.Key.substring(0, 10)}*********************` : null,
      })),
      recentTransactions: transactions,
    };
  }
}
