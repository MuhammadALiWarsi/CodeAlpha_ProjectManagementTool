import { Router } from 'express';
import { prisma } from '../db.js';
import { HttpError } from '../lib/errors.js';
import { requireAuth } from '../middleware/auth.js';
import { notificationInclude } from '../services/notifications.js';

const router = Router();
router.use(requireAuth);

const PAGE_SIZE = 40;

router.get('/', async (req, res) => {
  const [notifications, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where: { userId: req.user.id },
      include: notificationInclude,
      orderBy: { createdAt: 'desc' },
      take: PAGE_SIZE,
    }),
    prisma.notification.count({ where: { userId: req.user.id, read: false } }),
  ]);
  res.json({ notifications, unreadCount });
});

router.post('/read-all', async (req, res) => {
  await prisma.notification.updateMany({ where: { userId: req.user.id, read: false }, data: { read: true } });
  res.status(204).end();
});

router.post('/:notificationId/read', async (req, res) => {
  const { count } = await prisma.notification.updateMany({
    where: { id: req.params.notificationId, userId: req.user.id },
    data: { read: true },
  });
  if (count === 0) throw new HttpError(404, 'Notification not found.');
  res.status(204).end();
});

export default router;
