import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { prisma, publicUserSelect } from '../db.js';
import { HttpError } from '../lib/errors.js';
import { signToken } from '../lib/tokens.js';
import { memberInclude, serializeMember } from '../lib/serializers.js';
import { requireAuth } from '../middleware/auth.js';
import { emitToProject, emitToUser } from '../realtime.js';
import { logActivity } from '../services/activity.js';

const router = Router();

const AVATAR_COLORS = ['#0e6b5b', '#b4472e', '#3f5bb5', '#8a4fa3', '#b07a12', '#2f7d9c', '#a33b63', '#4f7a35'];
const BCRYPT_ROUNDS = 10;

// Compared against when an email is unknown, so both login failures take the same time.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', BCRYPT_ROUNDS);

// Successful sign-ins don't count, so only guessing is slowed down.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many attempts. Please try again in a few minutes.' },
});

const email = z.string().trim().toLowerCase().email('Enter a valid email address.');

const registerSchema = z.object({
  name: z.string().trim().min(1, 'Enter your name.').max(80, 'Name is too long.'),
  email,
  // bcrypt only reads the first 72 bytes.
  password: z.string().min(8, 'Password must be at least 8 characters.').max(72, 'Password is too long.'),
});

const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Enter your password.'),
});

/** Turns any invitations waiting for this email address into memberships. */
async function acceptPendingInvites(user) {
  const invites = await prisma.projectInvite.findMany({ where: { email: user.email } });

  for (const invite of invites) {
    const [member] = await prisma.$transaction([
      prisma.projectMember.create({
        data: { projectId: invite.projectId, userId: user.id },
        include: memberInclude,
      }),
      prisma.projectInvite.delete({ where: { id: invite.id } }),
    ]);
    emitToProject(invite.projectId, 'member:added', { member: serializeMember(member) });
    emitToProject(invite.projectId, 'invite:removed', { inviteId: invite.id });
    await logActivity({ projectId: invite.projectId, actorId: user.id, message: 'joined the project' });
    emitToUser(invite.invitedById, 'projects:changed', {});
  }
}

router.post('/register', authLimiter, async (req, res) => {
  const input = registerSchema.parse(req.body);

  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) throw new HttpError(409, 'An account with that email already exists.');

  const user = await prisma.user.create({
    data: {
      name: input.name,
      email: input.email,
      passwordHash: await bcrypt.hash(input.password, BCRYPT_ROUNDS),
      avatarColor: AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)],
    },
    select: publicUserSelect,
  });

  await acceptPendingInvites(user);
  res.status(201).json({ token: signToken(user.id), user });
});

router.post('/login', authLimiter, async (req, res) => {
  const input = loginSchema.parse(req.body);

  const record = await prisma.user.findUnique({ where: { email: input.email } });
  const passwordMatches = await bcrypt.compare(input.password, record?.passwordHash ?? DUMMY_HASH);
  if (!record || !passwordMatches) throw new HttpError(401, 'Incorrect email or password.');

  const { passwordHash: _omitted, createdAt: _c, updatedAt: _u, ...user } = record;
  res.json({ token: signToken(user.id), user });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

export default router;
