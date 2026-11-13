import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { prisma, publicUserSelect } from '../db.js';

export function signToken(userId) {
  return jwt.sign({}, config.jwtSecret, {
    subject: userId,
    expiresIn: config.jwtExpiresIn,
    algorithm: 'HS256',
  });
}

/** Resolves a token to its user, or null if the token or user is no longer valid. */
export async function userFromToken(token) {
  if (typeof token !== 'string' || !token) return null;
  try {
    const { sub } = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
    return await prisma.user.findUnique({ where: { id: sub }, select: publicUserSelect });
  } catch {
    return null;
  }
}
