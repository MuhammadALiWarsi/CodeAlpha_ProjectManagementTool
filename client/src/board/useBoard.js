import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react';
import { useNavigate } from 'react-router';
import { useSocket } from '../context/SocketContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { api } from '../lib/api.js';
import { boardReducer, initialBoard } from './boardReducer.js';

/** Loads a project's board, keeps it live over the socket and exposes its mutations. */
export function useBoard(projectId) {
  const { socket } = useSocket();
  const toast = useToast();
  const navigate = useNavigate();
  const [board, dispatch] = useReducer(boardReducer, initialBoard);

  const boardRef = useRef(board);
  useEffect(() => {
    boardRef.current = board;
  });

  // Rearranging the lists mid-drag would break the drag library's measurements,
  // so changes arriving during a drag wait until the card is dropped.
  const isDraggingRef = useRef(false);
  const queuedRef = useRef([]);

  const apply = useCallback((action) => {
    if (isDraggingRef.current) queuedRef.current.push(action);
    else dispatch(action);
  }, []);

  const dragStarted = useCallback(() => {
    isDraggingRef.current = true;
  }, []);

  const dragEnded = useCallback(() => {
    isDraggingRef.current = false;
    for (const action of queuedRef.current.splice(0)) dispatch(action);
  }, []);

  const base = `/projects/${projectId}`;

  const reload = useCallback(async () => {
    const data = await api(`/projects/${projectId}`);
    apply({ type: 'loaded', data });
  }, [projectId, apply]);

  useEffect(() => {
    dispatch({ type: 'reset' });
  }, [projectId]);

  useEffect(() => {
    let cancelled = false;

    const fetchBoard = async () => {
      try {
        const data = await api(`/projects/${projectId}`);
        if (!cancelled) apply({ type: 'loaded', data });
      } catch (error) {
        if (!cancelled) apply({ type: 'failed', error: error.message });
      }
    };

    // Joining before fetching means no update can fall between the snapshot and the
    // live stream. This also runs on every reconnect, to catch up on anything missed.
    const sync = () => {
      if (socket?.connected) socket.emit('project:join', projectId, () => !cancelled && fetchBoard());
      else fetchBoard();
    };

    sync();
    if (!socket) {
      return () => {
        cancelled = true;
      };
    }

    const leaveBoard = (message) => {
      toast.info(message);
      navigate('/', { replace: true });
    };

    const handlers = {
      connect: sync,
      'presence:updated': ({ projectId: id, userIds }) => {
        if (id === projectId) apply({ type: 'presence', userIds });
      },
      'project:updated': ({ project }) => {
        if (project.id === projectId) apply({ type: 'projectUpdated', project });
      },
      'project:deleted': ({ projectId: id, name }) => {
        if (id === projectId) leaveBoard(`"${name}" was deleted.`);
      },
      'project:removed': ({ projectId: id, name, self }) => {
        if (id === projectId) leaveBoard(self ? `You left "${name}".` : `You were removed from "${name}".`);
      },
      'member:added': ({ member }) => apply({ type: 'memberAdded', member }),
      'member:removed': ({ userId }) => apply({ type: 'memberRemoved', userId }),
      'member:updated': ({ user }) => apply({ type: 'memberUpdated', user }),
      'invite:created': ({ invite }) => apply({ type: 'inviteAdded', invite }),
      'invite:removed': ({ inviteId }) => apply({ type: 'inviteRemoved', inviteId }),
      'column:upserted': ({ column }) => apply({ type: 'columnUpserted', column }),
      'column:deleted': ({ columnId }) => apply({ type: 'columnDeleted', columnId }),
      'columns:reordered': ({ columnIds }) => apply({ type: 'columnsReordered', columnIds }),
      'task:upserted': ({ task }) => apply({ type: 'taskUpserted', task }),
      'task:moved': ({ task, order }) => apply({ type: 'taskMoved', task, order }),
      'task:deleted': ({ taskId }) => apply({ type: 'taskDeleted', taskId }),
      'activity:created': (activity) => apply({ type: 'activityCreated', activity }),
    };

    for (const [event, handler] of Object.entries(handlers)) socket.on(event, handler);

    return () => {
      cancelled = true;
      for (const [event, handler] of Object.entries(handlers)) socket.off(event, handler);
      socket.emit('project:leave', projectId);
    };
  }, [projectId, socket, apply, toast, navigate]);

  /** Runs a request; on failure shows the reason and restores the server's state. */
  const attempt = useCallback(
    async (request) => {
      try {
        return await request();
      } catch (error) {
        toast.error(error.message);
        reload().catch(() => {});
        return undefined;
      }
    },
    [toast, reload],
  );

  const actions = useMemo(
    () => ({
      dragStarted,
      dragEnded,

      createTask: (columnId, title) =>
        attempt(async () => {
          const { task } = await api(`${base}/tasks`, { method: 'POST', body: { columnId, title } });
          dispatch({ type: 'taskUpserted', task });
        }),

      updateTask: (taskId, changes) =>
        attempt(async () => {
          const current = boardRef.current;
          const task = current.tasks[taskId];
          if (task) {
            const { assigneeIds, ...fields } = changes;
            const assignees = assigneeIds ? current.members.filter((m) => assigneeIds.includes(m.id)) : task.assignees;
            dispatch({ type: 'taskUpserted', task: { ...task, ...fields, assignees } });
          }
          const { task: saved } = await api(`${base}/tasks/${taskId}`, { method: 'PATCH', body: changes });
          dispatch({ type: 'taskUpserted', task: saved });
        }),

      moveTask: (taskId, toColumnId, index) =>
        attempt(async () => {
          dispatch({ type: 'taskMovedLocally', taskId, toColumnId, index });
          const result = await api(`${base}/tasks/${taskId}/move`, {
            method: 'POST',
            body: { columnId: toColumnId, index },
          });
          dispatch({ type: 'taskMoved', task: result.task, order: result.order });
        }),

      deleteTask: (taskId) =>
        attempt(async () => {
          await api(`${base}/tasks/${taskId}`, { method: 'DELETE' });
          dispatch({ type: 'taskDeleted', taskId });
        }),

      createColumn: (name) =>
        attempt(async () => {
          const { column } = await api(`${base}/columns`, { method: 'POST', body: { name } });
          dispatch({ type: 'columnUpserted', column });
        }),

      updateColumn: (columnId, changes) =>
        attempt(async () => {
          const { column } = await api(`${base}/columns/${columnId}`, { method: 'PATCH', body: changes });
          dispatch({ type: 'columnUpserted', column });
        }),

      deleteColumn: (columnId) =>
        attempt(async () => {
          await api(`${base}/columns/${columnId}`, { method: 'DELETE' });
          dispatch({ type: 'columnDeleted', columnId });
        }),

      reorderColumns: (columnIds) =>
        attempt(async () => {
          dispatch({ type: 'columnsReordered', columnIds });
          await api(`${base}/columns/order`, { method: 'PUT', body: { columnIds } });
        }),

      updateProject: async (changes) => {
        const { project } = await api(base, { method: 'PATCH', body: changes });
        dispatch({ type: 'projectUpdated', project });
      },

      deleteProject: () =>
        attempt(async () => {
          await api(base, { method: 'DELETE' });
          navigate('/', { replace: true });
        }),

      invite: async (email) => {
        const result = await api(`${base}/members`, { method: 'POST', body: { email } });
        if (result.member) dispatch({ type: 'memberAdded', member: result.member });
        if (result.invite) dispatch({ type: 'inviteAdded', invite: result.invite });
        return result;
      },

      removeMember: (userId) =>
        attempt(async () => {
          await api(`${base}/members/${userId}`, { method: 'DELETE' });
          dispatch({ type: 'memberRemoved', userId });
        }),

      leaveProject: (userId) =>
        attempt(async () => {
          await api(`${base}/members/${userId}`, { method: 'DELETE' });
          navigate('/', { replace: true });
        }),

      cancelInvite: (inviteId) =>
        attempt(async () => {
          await api(`${base}/invites/${inviteId}`, { method: 'DELETE' });
          dispatch({ type: 'inviteRemoved', inviteId });
        }),

      loadMoreActivity: () =>
        attempt(async () => {
          const last = boardRef.current.activity.at(-1);
          if (!last) return;
          const data = await api(`${base}/activity?before=${encodeURIComponent(last.id)}`);
          dispatch({ type: 'activityLoadedMore', activity: data.activity, hasMore: data.hasMore });
        }),
    }),
    [base, attempt, navigate, dragStarted, dragEnded],
  );

  return { board, actions };
}
