import * as Joi from 'joi';

export const validationSchema = Joi.object({
  PORT: Joi.number().default(3000),
  OPENROUTER_API_KEY: Joi.string().optional(),
  GEMINI_API_KEY: Joi.string().optional(),
  DEFAULT_AI_PROVIDER: Joi.string()
    .valid('openrouter', 'gemini')
    .default('openrouter'),
  ALLOWED_WP_ORIGINS: Joi.string().optional(),
  DEFAULT_MODEL: Joi.string().optional(),
  NODE_ENV: Joi.string()
    .valid('development', 'production', 'test')
    .default('development'),
  JWT_SECRET: Joi.string().optional().default('ecommerce_ai_api_secret'),
  JWT_EXPIRES_IN: Joi.string().optional().default('24h'),

  // Rate limiting configuration
  THROTTLE_TTL: Joi.number().optional().default(60),
  THROTTLE_LIMIT: Joi.number().optional().default(10),
  THROTTLE_AUTH_LIMIT: Joi.number().optional().default(5),
});
