import { Server } from 'socket.io';
import { prisma } from './db.js';
import { userFromToken } from './lib/tokens.js';

const projectRoom = (projectId) => `project:${projectId}`;
const userRoom = (userId) => `user:${userId}`;

let io = null;

async function broadcastPresence(projectId) {
  const sockets = await io.in(projectRoom(projectId)).fetchSockets();
  const userIds = [...new Set(sockets.map((s) => s.data.user.id))];
  io.to(projectRoom(projectId)).emit('presence:updated', { projectId, userIds });
}

export function initRealtime(httpServer) {
  io = new Server(httpServer);

  io.use(async (socket, next) => {
    const user = await userFromToken(socket.handshake.auth?.token).catch(() => null);
    if (!user) return next(new Error('unauthorized'));
    socket.data.user = user;
    next();
  });

  io.on('connection', (socket) => {
    const userId = socket.data.user.id;
    socket.join(userRoom(userId));

    socket.on('project:join', async (projectId, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {};
      try {
        if (typeof projectId !== 'string') return reply({ ok: false });
        const member = await prisma.projectMember.findUnique({
          where: { projectId_userId: { projectId, userId } },
        });
        if (!member) return reply({ ok: false });
        await socket.join(projectRoom(projectId));
        await broadcastPresence(projectId);
        reply({ ok: true });
      } catch (error) {
        console.error('project:join failed', error);
        reply({ ok: false });
      }
    });

    socket.on('project:leave', async (projectId) => {
      if (typeof projectId !== 'string' || !socket.rooms.has(projectRoom(projectId))) return;
      await socket.leave(projectRoom(projectId));
      broadcastPresence(projectId).catch(console.error);
    });

    // Rooms are already empty by the time 'disconnect' fires, so note them here.
    let lastProjectIds = [];
    socket.on('disconnecting', () => {
      lastProjectIds = [...socket.rooms]
        .filter((room) => room.startsWith('project:'))
        .map((room) => room.slice('project:'.length));
    });
    socket.on('disconnect', () => {
      for (const projectId of lastProjectIds) broadcastPresence(projectId).catch(console.error);
    });
  });

  return io;
}

export function emitToProject(projectId, event, payload) {
  io?.to(projectRoom(projectId)).emit(event, payload);
}

export function emitToUser(userId, event, payload) {
  io?.to(userRoom(userId)).emit(event, payload);
}

/** Immediately stops a removed member's open sessions from receiving board events. */
export async function removeUserFromProjectRoom(userId, projectId) {
  if (!io) return;
  io.in(userRoom(userId)).socketsLeave(projectRoom(projectId));
  await broadcastPresence(projectId);
}

/** Empties the room once a project no longer exists. */
export function closeProjectRoom(projectId) {
  io?.in(projectRoom(projectId)).socketsLeave(projectRoom(projectId));
}

export function emitToUsers(userIds, event, payload) {
  for (const userId of userIds) emitToUser(userId, event, payload);
}
