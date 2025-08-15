import { registerAs } from '@nestjs/config';

export default registerAs('throttler', () => ({
  ttl: parseInt(process.env.THROTTLE_TTL || '60', 10), // Time-to-live (seconds)
  limit: parseInt(process.env.THROTTLE_LIMIT || '10', 10), // Request limit per TTL
  authLimit: parseInt(process.env.THROTTLE_AUTH_LIMIT || '5', 10), // Lower limit for auth endpoints
}));
