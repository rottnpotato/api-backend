import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';
import { LicenseModule } from './modules/license/license.module';
import { AiProxyModule } from './modules/ai-proxy/ai-proxy.module';
import { AiFactoryModule } from './modules/ai-factory/ai-factory.module';
import { AuthModule } from './modules/auth/auth.module';
import { DatabaseModule } from './config/database.module';
import configuration from './config/configuration';
import throttlerConfig from './config/throttler.config';
import { validationSchema } from './config/validation.schema';
import { StripeModule } from './modules/stripe/stripe.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration, throttlerConfig],
      validationSchema,
    }),
    ThrottlerModule.forRoot([
      {
        ttl: 60,
        limit: 10,
      },
    ]),
    DatabaseModule,
    AuthModule,
    LicenseModule,
    AiProxyModule,
    AiFactoryModule,
    StripeModule,
  ],
  providers: [
    {
      provide: APP_FILTER,
      useClass: HttpExceptionFilter,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: LoggingInterceptor,
    },
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}
