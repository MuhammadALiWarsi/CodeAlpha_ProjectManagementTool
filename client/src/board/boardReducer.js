export const initialBoard = {
  status: 'loading',
  error: '',
  project: null,
  role: null,
  members: [],
  invites: [],
  columns: [],
  tasks: {},
  /** columnId -> ordered task ids. */
  order: {},
  activity: [],
  hasMoreActivity: false,
  onlineUserIds: [],
};

function buildOrder(columns, tasks) {
  const order = Object.fromEntries(columns.map((column) => [column.id, []]));
  for (const task of tasks) order[task.columnId]?.push(task.id);
  return order;
}

/** Inserts or replaces a card. Safe to apply twice, as the author gets both the API reply and the socket event. */
function upsertTask(state, task) {
  const previous = state.tasks[task.id];
  const order = { ...state.order };
  if (previous && previous.columnId !== task.columnId) {
    order[previous.columnId] = (order[previous.columnId] ?? []).filter((id) => id !== task.id);
  }
  const list = order[task.columnId] ?? [];
  if (!list.includes(task.id)) order[task.columnId] = [...list, task.id];
  return { ...state, tasks: { ...state.tasks, [task.id]: task }, order };
}

function mapTasks(tasks, transform) {
  return Object.fromEntries(Object.entries(tasks).map(([id, task]) => [id, transform(task)]));
}

export function boardReducer(state, action) {
  switch (action.type) {
    case 'reset':
      return initialBoard;

    case 'loaded': {
      const { project, role, members, invites, columns, tasks, activity, hasMoreActivity } = action.data;
      return {
        ...state,
        status: 'ready',
        error: '',
        project,
        role,
        members,
        invites,
        columns,
        tasks: Object.fromEntries(tasks.map((task) => [task.id, task])),
        order: buildOrder(columns, tasks),
        activity,
        hasMoreActivity,
      };
    }

    case 'failed':
      return { ...state, status: 'error', error: action.error };

    case 'presence':
      return { ...state, onlineUserIds: action.userIds };

    case 'projectUpdated':
      return { ...state, project: { ...state.project, ...action.project } };

    case 'memberAdded':
      if (state.members.some((m) => m.id === action.member.id)) return state;
      return { ...state, members: [...state.members, action.member] };

    case 'memberRemoved':
      return {
        ...state,
        members: state.members.filter((m) => m.id !== action.userId),
        tasks: mapTasks(state.tasks, (task) =>
          task.assignees.some((a) => a.id === action.userId)
            ? { ...task, assignees: task.assignees.filter((a) => a.id !== action.userId) }
            : task,
        ),
      };

    case 'memberUpdated': {
      const { user } = action;
      return {
        ...state,
        members: state.members.map((m) => (m.id === user.id ? { ...m, ...user } : m)),
        tasks: mapTasks(state.tasks, (task) => ({
          ...task,
          assignees: task.assignees.map((a) => (a.id === user.id ? user : a)),
          creator: task.creator?.id === user.id ? user : task.creator,
        })),
      };
    }

    case 'inviteAdded':
      if (state.invites.some((i) => i.id === action.invite.id)) return state;
      return { ...state, invites: [...state.invites, action.invite] };

    case 'inviteRemoved':
      return { ...state, invites: state.invites.filter((i) => i.id !== action.inviteId) };

    case 'columnUpserted': {
      const exists = state.columns.some((c) => c.id === action.column.id);
      return {
        ...state,
        columns: exists
          ? state.columns.map((c) => (c.id === action.column.id ? action.column : c))
          : [...state.columns, action.column],
        order: { ...state.order, [action.column.id]: state.order[action.column.id] ?? [] },
      };
    }

    case 'columnDeleted': {
      const removedIds = new Set(state.order[action.columnId] ?? []);
      const order = { ...state.order };
      delete order[action.columnId];
      return {
        ...state,
        columns: state.columns.filter((c) => c.id !== action.columnId),
        tasks: Object.fromEntries(Object.entries(state.tasks).filter(([id]) => !removedIds.has(id))),
        order,
      };
    }

    case 'columnsReordered': {
      const byId = new Map(state.columns.map((c) => [c.id, c]));
      const columns = action.columnIds.map((id) => byId.get(id)).filter(Boolean);
      // If this user's board is out of step, keep what they have until the next sync.
      return columns.length === state.columns.length ? { ...state, columns } : state;
    }

    case 'taskUpserted':
      return upsertTask(state, action.task);

    case 'taskMoved': {
      // The server's order is authoritative, so every client converges on it.
      const next = upsertTask(state, action.task);
      return { ...next, order: { ...next.order, ...action.order } };
    }

    case 'taskMovedLocally': {
      const { taskId, toColumnId, index } = action;
      const task = state.tasks[taskId];
      if (!task) return state;
      const order = { ...state.order };
      order[task.columnId] = order[task.columnId].filter((id) => id !== taskId);
      const destination = [...(order[toColumnId] ?? [])];
      destination.splice(index, 0, taskId);
      order[toColumnId] = destination;
      return { ...state, tasks: { ...state.tasks, [taskId]: { ...task, columnId: toColumnId } }, order };
    }

    case 'taskDeleted': {
      const task = state.tasks[action.taskId];
      if (!task) return state;
      const tasks = { ...state.tasks };
      delete tasks[action.taskId];
      return {
        ...state,
        tasks,
        order: { ...state.order, [task.columnId]: state.order[task.columnId].filter((id) => id !== action.taskId) },
      };
    }

    case 'activityCreated':
      if (state.activity.some((a) => a.id === action.activity.id)) return state;
      return { ...state, activity: [action.activity, ...state.activity] };

    case 'activityLoadedMore': {
      const known = new Set(state.activity.map((a) => a.id));
      return {
        ...state,
        activity: [...state.activity, ...action.activity.filter((a) => !known.has(a.id))],
        hasMoreActivity: action.hasMore,
      };
    }

    default:
      return state;
  }
}
