import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db.js';
import { HttpError } from '../lib/errors.js';
import { emitToProject } from '../realtime.js';
import { logActivity } from '../services/activity.js';

const router = Router({ mergeParams: true });

const name = z.string().trim().min(1, 'Give the column a name.').max(60, 'Name is too long.');
const createSchema = z.object({ name });
const updateSchema = z.object({ name, isDone: z.boolean() }).partial();
const reorderSchema = z.object({ columnIds: z.array(z.string()).min(1) });

async function getColumn(projectId, columnId) {
  const column = await prisma.column.findFirst({ where: { id: columnId, projectId } });
  if (!column) throw new HttpError(404, 'Column not found.');
  return column;
}

router.post('/', async (req, res) => {
  const input = createSchema.parse(req.body);
  const projectId = req.project.id;
  const last = await prisma.column.findFirst({ where: { projectId }, orderBy: { position: 'desc' } });
  const column = await prisma.column.create({
    data: { projectId, name: input.name, position: (last?.position ?? -1) + 1 },
  });

  emitToProject(projectId, 'column:upserted', { column });
  await logActivity({ projectId, actorId: req.user.id, message: `added the column ${column.name}` });
  res.status(201).json({ column });
});

// Takes the complete new order, so the board can't end up with gaps or duplicates.
router.put('/order', async (req, res) => {
  const { columnIds } = reorderSchema.parse(req.body);
  const projectId = req.project.id;
  const existing = await prisma.column.findMany({ where: { projectId }, select: { id: true } });

  const expected = new Set(existing.map((c) => c.id));
  const received = new Set(columnIds);
  const sameColumns =
    columnIds.length === expected.size &&
    received.size === expected.size &&
    columnIds.every((id) => expected.has(id));
  if (!sameColumns) throw new HttpError(400, 'The board has changed. Please refresh and try again.');

  await prisma.$transaction(
    columnIds.map((id, position) => prisma.column.update({ where: { id }, data: { position } })),
  );

  emitToProject(projectId, 'columns:reordered', { columnIds });
  await logActivity({ projectId, actorId: req.user.id, message: 'rearranged the board columns' });
  res.json({ columnIds });
});

router.patch('/:columnId', async (req, res) => {
  const input = updateSchema.parse(req.body);
  const projectId = req.project.id;
  const before = await getColumn(projectId, req.params.columnId);
  const column = await prisma.column.update({ where: { id: before.id }, data: input });

  emitToProject(projectId, 'column:upserted', { column });
  if (input.name && input.name !== before.name) {
    await logActivity({
      projectId,
      actorId: req.user.id,
      message: `renamed the column ${before.name} to ${column.name}`,
    });
  }
  res.json({ column });
});

router.delete('/:columnId', async (req, res) => {
  const projectId = req.project.id;
  const column = await getColumn(projectId, req.params.columnId);

  const columnCount = await prisma.column.count({ where: { projectId } });
  if (columnCount === 1) throw new HttpError(400, 'A board needs at least one column.');

  const taskCount = await prisma.task.count({ where: { columnId: column.id } });
  await prisma.column.delete({ where: { id: column.id } });

  emitToProject(projectId, 'column:deleted', { columnId: column.id });
  const suffix = taskCount > 0 ? ` and its ${taskCount} ${taskCount === 1 ? 'card' : 'cards'}` : '';
  await logActivity({ projectId, actorId: req.user.id, message: `deleted the column ${column.name}${suffix}` });
  res.status(204).end();
});

export default router;
