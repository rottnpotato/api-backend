import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module';
import * as bodyParser from 'body-parser';
import * as cors from 'cors';
import helmet from 'helmet';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

async function bootstrap() {
  // Create logger instance
  const logger = new Logger('Bootstrap');

  try {
    const app = await NestFactory.create(AppModule, {
      // In production, use error and warn only to reduce log volume
      logger:
        process.env.NODE_ENV === 'production'
          ? ['error', 'warn', 'log']
          : ['error', 'warn', 'log', 'debug', 'verbose'],
    });

    // Get config service
    const configService = app.get(ConfigService);

    // Get environment variables
    const port = configService.get<number>('port', 3000);
    const allowedOrigins = configService.get<string[]>('allowedOrigins', [
      'http://localhost',
      '*',
    ]);
    const nodeEnv = configService.get<string>('nodeEnv', 'development');
    const isProduction = nodeEnv === 'production';

    logger.log(`Application running in ${nodeEnv.toUpperCase()} mode`);
    logger.log(`Allowed origins: ${allowedOrigins.join(', ')}`);

    // Apply security headers with Helmet in production
    if (isProduction) {
      app.use(helmet());
      logger.log('Security headers enabled with Helmet');
    }

    // Configure CORS with allowed origins from config
    app.use(
      cors({
        origin: (origin, callback) => {
          if (
            !origin ||
            allowedOrigins.includes(origin) ||
            allowedOrigins.includes('*')
          ) {
            callback(null, true);
          } else {
            logger.warn(`Blocked request from disallowed origin: ${origin}`);
            callback(new Error(`Origin ${origin} not allowed by CORS policy`));
          }
        },
        methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization', 'Stripe-Signature'],
        credentials: true,
      }),
    );

    // Set up validation pipe with detailed error messages
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true, // Strip properties not defined in DTOs
        forbidNonWhitelisted: true, // Throw error on unknown properties
        transform: true, // Transform payloads to DTO instances
        transformOptions: { enableImplicitConversion: true },
        // Enhanced error handling for validation errors
        exceptionFactory: (errors) => {
          const formattedErrors = errors.map((error) => {
            const constraints = error.constraints
              ? Object.values(error.constraints)
              : ['Unknown validation error'];
            return {
              property: error.property,
              errors: constraints,
              value: error.value,
            };
          });

          logger.error(`Validation failed: ${JSON.stringify(formattedErrors)}`);

          return {
            message: 'Validation failed',
            statusCode: 400,
            errors: formattedErrors,
          };
        },
      }),
    );

    // Set up body parser with limits - more restrictive in production
    const bodyParserLimit = isProduction ? '2mb' : '5mb';

    // Apply raw body parser for Stripe webhook before JSON parser
    app.use(
      '/api/stripe/webhook',
      bodyParser.raw({ type: 'application/json', limit: bodyParserLimit }),
    );

    app.use(bodyParser.json({ limit: bodyParserLimit }));
    app.use(bodyParser.urlencoded({ extended: true, limit: bodyParserLimit }));

    // Set up Swagger API documentation (disabled in production)
    if (!isProduction) {
      const config = new DocumentBuilder()
        .setTitle('API Handler')
        .setDescription('The API Handler API description')
        .setVersion('1.0')
        .addBearerAuth()
        .build();
      const document = SwaggerModule.createDocument(app, config);
      SwaggerModule.setup('api/docs', app, document);
      logger.log('Swagger API documentation available at /api/docs');
    }

    // Handle shutdown signals for graceful termination
    const signals = ['SIGTERM', 'SIGINT'];
    for (const signal of signals) {
      process.on(signal, async () => {
        logger.log(`Received ${signal} signal, shutting down gracefully...`);
        await app.close();
        logger.log('Application terminated gracefully');
        process.exit(0);
      });
    }

    // Start the server
    await app.listen(port);
    logger.log(`Application is running on port ${port}`);
  } catch (error) {
    logger.error(`Failed to start application: ${error.message}`, error.stack);
    process.exit(1);
  }
}

bootstrap();
