export default () => ({
  port: parseInt(process.env.PORT!, 10) || 3000,
  openRouterApiKey: process.env.OPENROUTER_API_KEY,
  openRouterApiUrl: 'https://openrouter.ai/api/v1/chat/completions',
  GEMINI_API_KEY: process.env.GEMINI_API_KEY,
  defaultAiProvider: 'gemini',
  allowedOrigins: process.env.ALLOWED_WP_ORIGINS
    ? process.env.ALLOWED_WP_ORIGINS.split(',')
    : ['http://localhost'],
  defaultModel:
    process.env.DEFAULT_MODEL || 'deepseek/deepseek-chat-v3-0324:free',
  multimodalModels: [
    'google/gemini-pro-vision',
    'google/gemini-1.5-flash',
    'google/gemini-1.5-pro',
    'google/gemini-2.5-pro-exp-03-25:free',
  ],
  nodeEnv: process.env.NODE_ENV || 'development',
  jwtSecret: process.env.JWT_SECRET || 'ecommerce_ai_api_secret',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '24h',
});
