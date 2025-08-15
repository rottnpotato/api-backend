import { Injectable, UnauthorizedException, Logger, BadRequestException } from '@nestjs/common';
import { OAuth2Client } from 'google-auth-library';
import { ConfigService } from '@nestjs/config';
import { AuthService } from './auth.service';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UserEntity } from './entities/user.entity';

@Injectable()
export class GoogleAuthService {
  private client: OAuth2Client;
  private readonly logger = new Logger(GoogleAuthService.name);

  constructor(
    private configService: ConfigService,
    private authService: AuthService,
    @InjectRepository(UserEntity)
    private userRepository: Repository<UserEntity>,
  ) {
    this.client = new OAuth2Client(
      this.configService.get<string>('GOOGLE_CLIENT_ID'),
    );
  }

  async validateGoogleToken(idToken: string) {
    try {
      const ticket = await this.client.verifyIdToken({
        idToken,
        audience: this.configService.get<string>('GOOGLE_CLIENT_ID'),
      });
      
      const payload = ticket.getPayload();
      if (!payload) {
        this.logger.error('Invalid Google token: No payload');
        throw new UnauthorizedException('Invalid Google token');
      }

      const { sub: GoogleId, email, name, picture } = payload;
      this.logger.log(`Google ID: ${GoogleId}, Email: ${email}, Name: ${name}, Picture: ${picture}`);
      // Validate required fields
      if (!email) {
        this.logger.error('Google account missing email');
        throw new BadRequestException('Google account must have an email address');
      }
      
      // Check if the user already exists
      let user = await this.userRepository.findOne({
        where: [
          { Email: email },
          { GoogleId },
        ],
      });

      if (user) {
        // Update Google ID if it's not set
        if (!user.GoogleId) {
          user.GoogleId = GoogleId;
          await this.userRepository.save(user);
          this.logger.log(`Updated Google ID for existing user: ${email}`);
        }
        
        // Ensure the user is always marked as active when using Google authentication
        if (user.Status !== 'active') {
          user.Status = 'active';
          await this.userRepository.save(user);
          this.logger.log(`Updated status to active for Google user: ${email}`);
        }
      } else {
        // Create new user
        const names = name ? name.split(' ') : ['Google', 'User'];
        const firstName = names[0];
        const lastName = names.length > 1 ? names.slice(1).join(' ') : '';
        
        user = new UserEntity();
        user.Email = email; // email is now guaranteed to be defined
        user.FirstName = firstName;
        user.LastName = lastName;
        user.GoogleId = GoogleId;
        user.Status = 'active'; // Google users are automatically verified
        user.Role = 'user';
        user.Password = await this.authService.hashPassword(Math.random().toString(36)); // Random password
        
        user = await this.userRepository.save(user);
        this.logger.log(`Created new user via Google auth: ${email}`);
      }

      // Create a user object without sensitive data
      const { Password: _, ...result } = user;
      return result;
    } catch (error) {
      this.logger.error(`Google token validation failed: ${error.message}`, error.stack);
      throw new UnauthorizedException('Google authentication failed');
    }
  }
} 