const PLACEHOLDER_SECRET = 'change-me-to-a-long-random-string';

const jwtSecret = process.env.JWT_SECRET;

if (!jwtSecret) {
  throw new Error('JWT_SECRET is not set. Run `npm run setup` or copy server/.env.example to server/.env.');
}
if (process.env.NODE_ENV === 'production' && jwtSecret === PLACEHOLDER_SECRET) {
  throw new Error('JWT_SECRET is still the placeholder value. Set a long random secret before running in production.');
}

export const config = {
  port: Number(process.env.PORT) || 4080,
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
};
