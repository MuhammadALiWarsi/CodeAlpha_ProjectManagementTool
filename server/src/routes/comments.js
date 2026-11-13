import { Router } from 'express';
import { z } from 'zod';
import { prisma, publicUserSelect } from '../db.js';
import { HttpError } from '../lib/errors.js';
import { findMentionedUserIds } from '../lib/mentions.js';
import { commentInclude, serializeTask, taskInclude } from '../lib/serializers.js';
import { emitToProject } from '../realtime.js';
import { logActivity } from '../services/activity.js';
import { notify } from '../services/notifications.js';

const router = Router({ mergeParams: true });

const commentSchema = z.object({
  body: z.string().trim().min(1, 'Write something first.').max(5000, 'Comment is too long.'),
});

async function loadTask(projectId, taskId) {
  const task = await prisma.task.findFirst({ where: { id: taskId, projectId }, include: taskInclude });
  if (!task) throw new HttpError(404, 'Card not found.');
  return task;
}

async function loadComment(taskId, commentId) {
  const comment = await prisma.comment.findFirst({ where: { id: commentId, taskId }, include: commentInclude });
  if (!comment) throw new HttpError(404, 'Comment not found.');
  return comment;
}

async function memberUsers(projectId) {
  const members = await prisma.projectMember.findMany({
    where: { projectId },
    include: { user: { select: publicUserSelect } },
  });
  return members.map((m) => m.user);
}

function notifyMentioned(userIds, { actorId, task, projectId }) {
  return Promise.all(
    userIds.map((userId) =>
      notify({
        userId,
        actorId,
        type: 'MENTIONED',
        message: `mentioned you on "${task.title}"`,
        projectId,
        taskId: task.id,
      }),
    ),
  );
}

router.get('/', async (req, res) => {
  const task = await loadTask(req.project.id, req.params.taskId);
  const comments = await prisma.comment.findMany({
    where: { taskId: task.id },
    include: commentInclude,
    orderBy: { createdAt: 'asc' },
  });
  res.json({ comments });
});

router.post('/', async (req, res) => {
  const { body } = commentSchema.parse(req.body);
  const projectId = req.project.id;
  const actorId = req.user.id;
  const task = await loadTask(projectId, req.params.taskId);

  const comment = await prisma.comment.create({
    data: { taskId: task.id, authorId: actorId, body },
    include: commentInclude,
  });

  emitToProject(projectId, 'comment:created', { taskId: task.id, comment });
  emitToProject(projectId, 'task:upserted', { task: serializeTask(await loadTask(projectId, task.id)) });
  await logActivity({ projectId, actorId, taskId: task.id, message: `commented on "${task.title}"` });

  const mentioned = findMentionedUserIds(body, await memberUsers(projectId));
  await notifyMentioned(mentioned, { actorId, task, projectId });

  res.status(201).json({ comment });
});

router.patch('/:commentId', async (req, res) => {
  const { body } = commentSchema.parse(req.body);
  const projectId = req.project.id;
  const task = await loadTask(projectId, req.params.taskId);
  const before = await loadComment(task.id, req.params.commentId);
  if (before.authorId !== req.user.id) throw new HttpError(403, 'You can only edit your own comments.');

  const comment = await prisma.comment.update({
    where: { id: before.id },
    data: { body, editedAt: new Date() },
    include: commentInclude,
  });
  emitToProject(projectId, 'comment:updated', { taskId: task.id, comment });

  // Only people newly mentioned by this edit hear about it.
  const members = await memberUsers(projectId);
  const alreadyMentioned = new Set(findMentionedUserIds(before.body, members));
  const newlyMentioned = findMentionedUserIds(body, members).filter((id) => !alreadyMentioned.has(id));
  await notifyMentioned(newlyMentioned, { actorId: req.user.id, task, projectId });

  res.json({ comment });
});

router.delete('/:commentId', async (req, res) => {
  const projectId = req.project.id;
  const task = await loadTask(projectId, req.params.taskId);
  const comment = await loadComment(task.id, req.params.commentId);
  if (comment.authorId !== req.user.id && req.membership.role !== 'OWNER') {
    throw new HttpError(403, 'You can only delete your own comments.');
  }

  await prisma.comment.delete({ where: { id: comment.id } });
  emitToProject(projectId, 'comment:deleted', { taskId: task.id, commentId: comment.id });
  emitToProject(projectId, 'task:upserted', { task: serializeTask(await loadTask(projectId, task.id)) });
  res.status(204).end();
});

export default router;
