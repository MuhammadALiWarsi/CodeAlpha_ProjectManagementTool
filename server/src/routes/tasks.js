import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db.js';
import { HttpError } from '../lib/errors.js';
import { serializeTask, taskInclude } from '../lib/serializers.js';
import { emitToProject } from '../realtime.js';
import { logActivity } from '../services/activity.js';
import { notify } from '../services/notifications.js';
import commentsRouter from './comments.js';

const router = Router({ mergeParams: true });

const PRIORITY_LABELS = { LOW: 'Low', MEDIUM: 'Medium', HIGH: 'High' };

const title = z.string().trim().min(1, 'Give the card a title.').max(200, 'Title is too long.');
const description = z.string().max(10000, 'Description is too long.');
const priority = z.enum(['LOW', 'MEDIUM', 'HIGH']);
const dueDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Due date must be YYYY-MM-DD.')
  .refine((value) => {
    const parsed = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  }, 'That date does not exist.')
  .nullable();
const assigneeIds = z
  .array(z.string())
  .max(50)
  .transform((ids) => [...new Set(ids)]);

const createSchema = z.object({
  columnId: z.string(),
  title,
  description: description.default(''),
  priority: priority.default('MEDIUM'),
  dueDate: dueDate.optional(),
  assigneeIds: assigneeIds.default([]),
});
const updateSchema = z
  .object({ title, description, priority, dueDate, completed: z.boolean(), assigneeIds })
  .partial();
const moveSchema = z.object({
  columnId: z.string(),
  index: z.number().int().min(0),
});

function formatList(names) {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

async function projectMembersById(projectId) {
  const members = await prisma.projectMember.findMany({
    where: { projectId },
    include: { user: { select: { id: true, name: true } } },
  });
  return new Map(members.map((m) => [m.userId, m.user]));
}

function assertAllMembers(userIds, membersById) {
  if (!userIds.every((id) => membersById.has(id))) {
    throw new HttpError(400, 'Cards can only be assigned to project members.');
  }
}

async function getTask(projectId, taskId) {
  const task = await prisma.task.findFirst({ where: { id: taskId, projectId }, include: taskInclude });
  if (!task) throw new HttpError(404, 'Card not found.');
  return task;
}

async function notifyAssigned(userIds, { actorId, task, projectId }) {
  for (const userId of userIds) {
    await notify({
      userId,
      actorId,
      type: 'ASSIGNED',
      message: `assigned you to "${task.title}"`,
      projectId,
      taskId: task.id,
    });
  }
}

router.post('/', async (req, res) => {
  const input = createSchema.parse(req.body);
  const projectId = req.project.id;

  const column = await prisma.column.findFirst({ where: { id: input.columnId, projectId } });
  if (!column) throw new HttpError(400, 'That column is not on this board.');

  const membersById = await projectMembersById(projectId);
  assertAllMembers(input.assigneeIds, membersById);

  const last = await prisma.task.findFirst({ where: { columnId: column.id }, orderBy: { position: 'desc' } });
  const { assigneeIds: ids, ...fields } = input;
  const created = await prisma.task.create({
    data: {
      ...fields,
      projectId,
      creatorId: req.user.id,
      position: (last?.position ?? -1) + 1,
      completed: column.isDone,
      assignees: { create: ids.map((userId) => ({ userId })) },
    },
    include: taskInclude,
  });

  const task = serializeTask(created);
  emitToProject(projectId, 'task:upserted', { task });
  await logActivity({
    projectId,
    actorId: req.user.id,
    taskId: task.id,
    message: `added "${task.title}" to ${column.name}`,
  });
  await notifyAssigned(ids, { actorId: req.user.id, task, projectId });
  res.status(201).json({ task });
});

router.get('/:taskId', async (req, res) => {
  res.json({ task: serializeTask(await getTask(req.project.id, req.params.taskId)) });
});

router.patch('/:taskId', async (req, res) => {
  const input = updateSchema.parse(req.body);
  const projectId = req.project.id;
  const actorId = req.user.id;
  const before = await getTask(projectId, req.params.taskId);
  const membersById = await projectMembersById(projectId);

  const { assigneeIds: nextIds, ...fields } = input;
  const previousIds = before.assignees.map((a) => a.userId);
  let added = [];
  let removed = [];
  if (nextIds) {
    assertAllMembers(nextIds, membersById);
    added = nextIds.filter((id) => !previousIds.includes(id));
    removed = previousIds.filter((id) => !nextIds.includes(id));
  }

  const updated = await prisma.task.update({
    where: { id: before.id },
    data: {
      ...fields,
      ...(nextIds && { assignees: { deleteMany: {}, create: nextIds.map((userId) => ({ userId })) } }),
    },
    include: taskInclude,
  });

  const task = serializeTask(updated);
  emitToProject(projectId, 'task:upserted', { task });

  // One history line per meaningful change, so the feed reads like a log.
  const messages = [];
  if (input.title !== undefined && input.title !== before.title) {
    messages.push(`renamed "${before.title}" to "${task.title}"`);
  }
  if (input.completed !== undefined && input.completed !== before.completed) {
    messages.push(`${task.completed ? 'completed' : 'reopened'} "${task.title}"`);
  }
  if (input.priority !== undefined && input.priority !== before.priority) {
    messages.push(`set the priority of "${task.title}" to ${PRIORITY_LABELS[task.priority]}`);
  }
  if (input.dueDate !== undefined && input.dueDate !== before.dueDate) {
    messages.push(task.dueDate ? `set "${task.title}" due ${task.dueDate}` : `cleared the due date of "${task.title}"`);
  }
  if (input.description !== undefined && input.description !== before.description) {
    messages.push(`updated the description of "${task.title}"`);
  }
  if (added.length) {
    messages.push(`assigned "${task.title}" to ${formatList(added.map((id) => membersById.get(id).name))}`);
  }
  if (removed.length) {
    // A former assignee may have left the project, so their name can be missing here.
    const names = removed.map((id) => membersById.get(id)?.name ?? 'a former member');
    messages.push(`unassigned ${formatList(names)} from "${task.title}"`);
  }
  for (const message of messages) {
    await logActivity({ projectId, actorId, taskId: task.id, message });
  }

  await notifyAssigned(added, { actorId, task, projectId });
  res.json({ task });
});

router.post('/:taskId/move', async (req, res) => {
  const { columnId, index } = moveSchema.parse(req.body);
  const projectId = req.project.id;
  const taskId = req.params.taskId;

  // Every read and write here goes through `tx`: the single SQLite connection is
  // held by this transaction, so using `prisma` inside it would deadlock.
  const result = await prisma.$transaction(async (tx) => {
    const current = await tx.task.findFirst({ where: { id: taskId, projectId }, include: { column: true } });
    if (!current) throw new HttpError(404, 'Card not found.');
    const destination = await tx.column.findFirst({ where: { id: columnId, projectId } });
    if (!destination) throw new HttpError(400, 'That column is not on this board.');

    const siblings = await tx.task.findMany({
      where: { columnId, id: { not: taskId } },
      orderBy: { position: 'asc' },
      select: { id: true, position: true },
    });

    const destinationOrder = siblings.map((s) => s.id);
    destinationOrder.splice(Math.min(index, destinationOrder.length), 0, taskId);

    const previousPositions = new Map(siblings.map((s) => [s.id, s.position]));
    for (const [position, id] of destinationOrder.entries()) {
      if (id !== taskId && previousPositions.get(id) !== position) {
        await tx.task.update({ where: { id }, data: { position } });
      }
    }

    // `completed` follows the card only when it crosses a done-column boundary,
    // so a manually completed card isn't reset by a move between normal columns.
    const crossedDone = current.column.isDone !== destination.isDone;
    const updated = await tx.task.update({
      where: { id: taskId },
      data: {
        columnId,
        position: destinationOrder.indexOf(taskId),
        ...(crossedDone && { completed: destination.isDone }),
      },
      include: taskInclude,
    });

    const order = { [columnId]: destinationOrder };
    if (current.columnId !== columnId) {
      const remaining = await tx.task.findMany({
        where: { columnId: current.columnId },
        orderBy: { position: 'asc' },
        select: { id: true },
      });
      order[current.columnId] = remaining.map((t) => t.id);
    }

    return { task: serializeTask(updated), order, from: current.column, to: destination };
  });

  emitToProject(projectId, 'task:moved', { task: result.task, order: result.order });
  if (result.from.id !== result.to.id) {
    await logActivity({
      projectId,
      actorId: req.user.id,
      taskId,
      message: `moved "${result.task.title}" to ${result.to.name}`,
    });
  }
  res.json({ task: result.task, order: result.order });
});

router.delete('/:taskId', async (req, res) => {
  const projectId = req.project.id;
  const task = await getTask(projectId, req.params.taskId);
  await prisma.task.delete({ where: { id: task.id } });

  emitToProject(projectId, 'task:deleted', { taskId: task.id });
  await logActivity({ projectId, actorId: req.user.id, message: `deleted "${task.title}"` });
  res.status(204).end();
});

router.use('/:taskId/comments', commentsRouter);

export default router;
