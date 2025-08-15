import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { AuthService } from './auth.service';
import { GoogleAuthService } from './google-auth.service';
import { AuthController } from './auth.controller';
import { JwtStrategy } from './strategies/jwt.strategy';
import { LocalStrategy } from './strategies/local.strategy';
import { UserEntity } from './entities/user.entity';
import { VerificationTokenEntity } from './entities/verification-token.entity';
import { TokenBlacklistEntity } from './entities/token-blacklist.entity';
import { EmailModule } from '../email/email.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([UserEntity, VerificationTokenEntity, TokenBlacklistEntity]),
    PassportModule,
    EmailModule,
    ScheduleModule.forRoot(),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: async (configService: ConfigService) => ({
        secret: configService.get<string>('JWT_SECRET', 'ecommerce_ai_api_secret'),
        signOptions: { 
          expiresIn: configService.get<string>('JWT_EXPIRES_IN_SECONDS', '86400') + 's',
        },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy, LocalStrategy, GoogleAuthService],
  exports: [AuthService, GoogleAuthService],
})
export class AuthModule {}
