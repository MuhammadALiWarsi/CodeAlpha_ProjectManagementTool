import { prisma } from '../db.js';
import { HttpError } from '../lib/errors.js';
import { userFromToken } from '../lib/tokens.js';

export async function requireAuth(req, _res, next) {
  const header = req.get('authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  const user = await userFromToken(token);
  if (!user) throw new HttpError(401, 'Please sign in to continue.');
  req.user = user;
  next();
}

/** Non-members get a 404 so a project's existence isn't revealed to outsiders. */
export async function requireMember(req, _res, next) {
  const membership = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId: req.params.projectId, userId: req.user.id } },
    include: { project: true },
  });
  if (!membership) throw new HttpError(404, 'Project not found.');
  req.project = membership.project;
  req.membership = membership;
  next();
}

export function requireOwner(req, _res, next) {
  if (req.membership.role !== 'OWNER') {
    throw new HttpError(403, 'Only the project owner can do that.');
  }
  next();
}
