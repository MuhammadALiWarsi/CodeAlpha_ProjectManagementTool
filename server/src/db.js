import { PrismaClient } from '@prisma/client';

export const prisma = new PrismaClient();

/** The user fields that are safe to send to other clients. */
export const publicUserSelect = {
  id: true,
  name: true,
  email: true,
  avatarColor: true,
  avatarUrl: true,
  status: true,
};
