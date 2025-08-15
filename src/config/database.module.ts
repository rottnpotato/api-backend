import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        type: 'postgres',
        host: configService.get('POSTGRES_HOST', 'localhost'),
        port: configService.get('POSTGRES_PORT', 5432),
        username: configService.get('POSTGRES_USER', 'postgres'),
        password: configService.get('POSTGRES_PASSWORD', 'postgres'),
        database: configService.get('POSTGRES_DB', 'ecommerce_ai_api'),
        entities: [__dirname + '/../**/*.entity{.ts,.js}'],
        synchronize: false, // Set to false for production to prevent automatic schema changes
        logging: configService.get('NODE_ENV') === 'development',
        entitySkipConstructor: true,
      }),
    }),
  ],
})
export class DatabaseModule {}
