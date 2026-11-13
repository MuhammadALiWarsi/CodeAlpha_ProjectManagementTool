import { publicUserSelect } from '../db.js';

export const taskInclude = {
  assignees: {
    include: { user: { select: publicUserSelect } },
    orderBy: { assignedAt: 'asc' },
  },
  creator: { select: publicUserSelect },
  _count: { select: { comments: true } },
};

export function serializeTask(task) {
  const { assignees, _count, ...rest } = task;
  return { ...rest, assignees: assignees.map((a) => a.user), commentCount: _count.comments };
}

export const memberInclude = { user: { select: publicUserSelect } };

export function serializeMember(member) {
  return { ...member.user, role: member.role, joinedAt: member.joinedAt };
}

export const commentInclude = { author: { select: publicUserSelect } };

export const activityInclude = { actor: { select: publicUserSelect } };
