import { prisma, publicUserSelect } from '../db.js';
import { emitToUser } from '../realtime.js';

export const notificationInclude = {
  actor: { select: publicUserSelect },
  project: { select: { id: true, name: true } },
};

/** Stores a notification and pushes it to the recipient. People aren't notified of their own actions. */
export async function notify({ userId, actorId, type, message, projectId, taskId = null }) {
  if (userId === actorId) return null;
  const notification = await prisma.notification.create({
    data: { userId, actorId, type, message, projectId, taskId },
    include: notificationInclude,
  });
  emitToUser(userId, 'notification:created', notification);
  return notification;
}
