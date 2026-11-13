import { prisma } from '../db.js';
import { activityInclude } from '../lib/serializers.js';
import { emitToProject } from '../realtime.js';

/** Records an entry in the project's history and streams it to everyone on the board. */
export async function logActivity({ projectId, actorId, taskId = null, message }) {
  const activity = await prisma.activity.create({
    data: { projectId, actorId, taskId, message },
    include: activityInclude,
  });
  emitToProject(projectId, 'activity:created', activity);
  return activity;
}
