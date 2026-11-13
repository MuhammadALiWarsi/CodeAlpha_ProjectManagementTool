import { Router } from 'express';
import { z } from 'zod';
import { prisma, publicUserSelect } from '../db.js';
import { HttpError } from '../lib/errors.js';
import { requireAuth } from '../middleware/auth.js';
import { emitToProject } from '../realtime.js';

const router = Router();
router.use(requireAuth);

const httpUrl = z
  .string()
  .trim()
  .max(2000)
  .url('Enter a valid image URL.')
  .refine((value) => /^https?:\/\//i.test(value), 'Image URL must start with http:// or https://.');

const profileSchema = z
  .object({
    name: z.string().trim().min(1, 'Enter your name.').max(80, 'Name is too long.'),
    email: z.string().trim().toLowerCase().email('Enter a valid email address.'),
    avatarColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Choose a valid colour.'),
    avatarUrl: httpUrl.nullable(),
    status: z.enum(['AVAILABLE', 'BUSY', 'AWAY']),
  })
  .partial();

router.patch('/me', async (req, res) => {
  const input = profileSchema.parse(req.body);

  if (input.email && input.email !== req.user.email) {
    const taken = await prisma.user.findUnique({ where: { email: input.email } });
    if (taken) throw new HttpError(409, 'That email is already in use.');
  }

  const user = await prisma.user.update({
    where: { id: req.user.id },
    data: input,
    select: publicUserSelect,
  });

  // Avatars and names appear on every board this person belongs to.
  const memberships = await prisma.projectMember.findMany({
    where: { userId: user.id },
    select: { projectId: true },
  });
  for (const { projectId } of memberships) emitToProject(projectId, 'member:updated', { user });

  res.json({ user });
});

export default router;
