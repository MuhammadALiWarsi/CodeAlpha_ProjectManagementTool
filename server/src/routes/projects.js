import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db.js';
import { HttpError } from '../lib/errors.js';
import { activityInclude, memberInclude, serializeMember, serializeTask, taskInclude } from '../lib/serializers.js';
import { requireAuth, requireMember, requireOwner } from '../middleware/auth.js';
import {
  closeProjectRoom,
  emitToProject,
  emitToUser,
  emitToUsers,
  removeUserFromProjectRoom,
} from '../realtime.js';
import { logActivity } from '../services/activity.js';
import { notify } from '../services/notifications.js';
import columnsRouter from './columns.js';
import tasksRouter from './tasks.js';

const router = Router();
router.use(requireAuth);

const DEFAULT_COLUMNS = [
  { name: 'To Do', isDone: false },
  { name: 'In Progress', isDone: false },
  { name: 'Review', isDone: false },
  { name: 'Done', isDone: true },
];
const ACTIVITY_PAGE_SIZE = 30;

const projectFields = {
  name: z.string().trim().min(1, 'Give the project a name.').max(100, 'Name is too long.'),
  description: z.string().trim().max(1000, 'Description is too long.'),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Choose a valid colour.'),
};
const createSchema = z.object({
  name: projectFields.name,
  description: projectFields.description.default(''),
  color: projectFields.color.optional(),
});
const updateSchema = z.object(projectFields).partial();
const inviteSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address.'),
});
const activityQuerySchema = z.object({ before: z.string().min(1).optional() });

async function memberIdsOf(projectId) {
  const members = await prisma.projectMember.findMany({ where: { projectId }, select: { userId: true } });
  return members.map((m) => m.userId);
}

router.get('/', async (req, res) => {
  const memberships = await prisma.projectMember.findMany({
    where: { userId: req.user.id },
    include: {
      project: {
        include: {
          members: { include: memberInclude, orderBy: { joinedAt: 'asc' } },
          _count: { select: { tasks: true } },
        },
      },
    },
    orderBy: { project: { updatedAt: 'desc' } },
  });

  const projectIds = memberships.map((m) => m.projectId);
  const completedCounts = await prisma.task.groupBy({
    by: ['projectId'],
    where: { projectId: { in: projectIds }, completed: true },
    _count: { _all: true },
  });
  const completedByProject = new Map(completedCounts.map((row) => [row.projectId, row._count._all]));

  res.json({
    projects: memberships.map(({ project, role }) => {
      const { members, _count, ...fields } = project;
      return {
        ...fields,
        role,
        members: members.map(serializeMember),
        taskCount: _count.tasks,
        completedCount: completedByProject.get(project.id) ?? 0,
      };
    }),
  });
});

router.post('/', async (req, res) => {
  const input = createSchema.parse(req.body);
  const project = await prisma.project.create({
    data: {
      ...input,
      ownerId: req.user.id,
      members: { create: { userId: req.user.id, role: 'OWNER' } },
      columns: { create: DEFAULT_COLUMNS.map((column, position) => ({ ...column, position })) },
    },
  });
  await logActivity({ projectId: project.id, actorId: req.user.id, message: `created the project "${project.name}"` });
  emitToUser(req.user.id, 'projects:changed', {});
  res.status(201).json({ project });
});

router.get('/:projectId', requireMember, async (req, res) => {
  const { projectId } = req.params;
  const [members, invites, columns, tasks, activity] = await Promise.all([
    prisma.projectMember.findMany({ where: { projectId }, include: memberInclude, orderBy: { joinedAt: 'asc' } }),
    prisma.projectInvite.findMany({ where: { projectId }, orderBy: { createdAt: 'asc' } }),
    prisma.column.findMany({ where: { projectId }, orderBy: { position: 'asc' } }),
    prisma.task.findMany({ where: { projectId }, include: taskInclude, orderBy: { position: 'asc' } }),
    prisma.activity.findMany({
      where: { projectId },
      include: activityInclude,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: ACTIVITY_PAGE_SIZE,
    }),
  ]);

  res.json({
    project: req.project,
    role: req.membership.role,
    members: members.map(serializeMember),
    invites,
    columns,
    tasks: tasks.map(serializeTask),
    activity,
    hasMoreActivity: activity.length === ACTIVITY_PAGE_SIZE,
  });
});

router.patch('/:projectId', requireMember, requireOwner, async (req, res) => {
  const input = updateSchema.parse(req.body);
  const project = await prisma.project.update({ where: { id: req.project.id }, data: input });

  emitToProject(project.id, 'project:updated', { project });
  emitToUsers(await memberIdsOf(project.id), 'projects:changed', {});
  if (input.name && input.name !== req.project.name) {
    await logActivity({ projectId: project.id, actorId: req.user.id, message: `renamed the project to "${project.name}"` });
  } else {
    await logActivity({ projectId: project.id, actorId: req.user.id, message: 'updated the project details' });
  }
  res.json({ project });
});

router.delete('/:projectId', requireMember, requireOwner, async (req, res) => {
  const projectId = req.project.id;
  const memberIds = await memberIdsOf(projectId);
  await prisma.project.delete({ where: { id: projectId } });

  emitToProject(projectId, 'project:deleted', { projectId, name: req.project.name });
  closeProjectRoom(projectId);
  emitToUsers(memberIds, 'projects:changed', {});
  res.status(204).end();
});

router.get('/:projectId/activity', requireMember, async (req, res) => {
  const { before } = activityQuerySchema.parse(req.query);
  const activity = await prisma.activity.findMany({
    where: { projectId: req.project.id },
    include: activityInclude,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: ACTIVITY_PAGE_SIZE,
    ...(before && { cursor: { id: before }, skip: 1 }),
  });
  res.json({ activity, hasMore: activity.length === ACTIVITY_PAGE_SIZE });
});

router.post('/:projectId/members', requireMember, requireOwner, async (req, res) => {
  const { email } = inviteSchema.parse(req.body);
  const projectId = req.project.id;
  const user = await prisma.user.findUnique({ where: { email } });

  if (!user) {
    const existingInvite = await prisma.projectInvite.findUnique({
      where: { projectId_email: { projectId, email } },
    });
    if (existingInvite) throw new HttpError(409, `${email} has already been invited.`);

    const invite = await prisma.projectInvite.create({ data: { projectId, email, invitedById: req.user.id } });
    emitToProject(projectId, 'invite:created', { invite });
    await logActivity({ projectId, actorId: req.user.id, message: `invited ${email}` });
    return res.status(201).json({ status: 'invited', invite });
  }

  const existing = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId, userId: user.id } },
  });
  if (existing) throw new HttpError(409, `${user.name} is already on this project.`);

  const member = serializeMember(
    await prisma.projectMember.create({ data: { projectId, userId: user.id }, include: memberInclude }),
  );
  emitToProject(projectId, 'member:added', { member });
  await logActivity({ projectId, actorId: req.user.id, message: `added ${member.name} to the project` });
  await notify({
    userId: user.id,
    actorId: req.user.id,
    type: 'INVITED',
    message: `added you to "${req.project.name}"`,
    projectId,
  });
  emitToUser(user.id, 'projects:changed', {});
  res.status(201).json({ status: 'added', member });
});

router.delete('/:projectId/members/:userId', requireMember, async (req, res) => {
  const projectId = req.project.id;
  const { userId } = req.params;
  const isSelf = userId === req.user.id;
  if (!isSelf && req.membership.role !== 'OWNER') {
    throw new HttpError(403, 'Only the project owner can remove members.');
  }

  const target = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId, userId } },
    include: memberInclude,
  });
  if (!target) throw new HttpError(404, 'That person is not on this project.');
  if (target.role === 'OWNER') throw new HttpError(400, 'The project owner cannot be removed.');

  await prisma.$transaction([
    prisma.taskAssignee.deleteMany({ where: { userId, task: { projectId } } }),
    prisma.projectMember.delete({ where: { projectId_userId: { projectId, userId } } }),
  ]);

  await removeUserFromProjectRoom(userId, projectId);
  emitToProject(projectId, 'member:removed', { userId });
  emitToUser(userId, 'project:removed', { projectId, name: req.project.name, self: isSelf });
  emitToUser(userId, 'projects:changed', {});
  await logActivity({
    projectId,
    actorId: req.user.id,
    message: isSelf ? 'left the project' : `removed ${target.user.name} from the project`,
  });
  res.status(204).end();
});

router.delete('/:projectId/invites/:inviteId', requireMember, requireOwner, async (req, res) => {
  const { count } = await prisma.projectInvite.deleteMany({
    where: { id: req.params.inviteId, projectId: req.project.id },
  });
  if (count === 0) throw new HttpError(404, 'Invitation not found.');
  emitToProject(req.project.id, 'invite:removed', { inviteId: req.params.inviteId });
  res.status(204).end();
});

router.use('/:projectId/columns', requireMember, columnsRouter);
router.use('/:projectId/tasks', requireMember, tasksRouter);

export default router;
