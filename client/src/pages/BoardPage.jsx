import { useCallback, useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { DragDropContext, Droppable } from '@hello-pangea/dnd';
import { Activity, Ellipsis, LogOut, Pencil, Plus, Trash2, UserPlus, X } from 'lucide-react';
import Avatar from '../components/Avatar.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import Menu from '../components/Menu.jsx';
import ProjectFormModal from '../components/ProjectFormModal.jsx';
import Spinner from '../components/Spinner.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import ActivityPanel from '../board/ActivityPanel.jsx';
import BoardColumn from '../board/BoardColumn.jsx';
import MembersModal from '../board/MembersModal.jsx';
import TaskModal from '../board/TaskModal.jsx';
import { useBoard } from '../board/useBoard.js';

const MAX_HEADER_AVATARS = 6;

// On a phone the next column starts close to the screen edge, so the default
// scroll zone would carry a card past it. A slim zone and a lower speed let
// someone rest on a column and release where they mean to.
const TOUCH_AUTO_SCROLL = window.matchMedia('(pointer: coarse)').matches
  ? { startFromPercentage: 0.12, maxScrollAtPercentage: 0.02, maxPixelScroll: 7 }
  : undefined;

function AddColumn({ onAdd }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');

  const submit = (event) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (trimmed) onAdd(trimmed);
    setName('');
    setOpen(false);
  };

  if (!open) {
    return (
      <button type="button" className="btn btn-ghost w-64 shrink-0 justify-start self-start border border-dashed border-line py-2.5" onClick={() => setOpen(true)}>
        <Plus className="size-4" /> Add column
      </button>
    );
  }

  return (
    <form onSubmit={submit} className="w-64 shrink-0 self-start rounded-2xl bg-lane p-2">
      <input
        autoFocus
        className="input"
        placeholder="Column name"
        aria-label="Column name"
        maxLength={60}
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
      />
      <div className="mt-1.5 flex items-center gap-1">
        <button type="submit" className="btn btn-primary">Add column</button>
        <button type="button" className="icon-btn" onClick={() => setOpen(false)} aria-label="Cancel">
          <X className="size-4" />
        </button>
      </div>
    </form>
  );
}

function OnlineMembers({ members, onlineUserIds }) {
  const sorted = [...members].sort((a, b) => onlineUserIds.includes(b.id) - onlineUserIds.includes(a.id));
  const visible = sorted.slice(0, MAX_HEADER_AVATARS);
  const onlineCount = members.filter((m) => onlineUserIds.includes(m.id)).length;

  return (
    <div className="flex items-center gap-2" data-testid="presence">
      <div className="hidden items-center -space-x-0.5 sm:inline-flex">
        {visible.map((member) => {
          const online = onlineUserIds.includes(member.id);
          return (
            <Avatar
              key={member.id}
              user={member}
              title={`${member.name} (${online ? 'on this board now' : 'not on this board'})`}
              className={`rounded-full ring-2 ${online ? 'ring-emerald-500' : 'opacity-50 ring-white'}`}
            />
          );
        })}
      </div>
      <span className="text-xs whitespace-nowrap text-muted">{onlineCount} online</span>
    </div>
  );
}

export default function BoardPage() {
  const { projectId } = useParams();
  const { user } = useAuth();
  const { board, actions } = useBoard(projectId);
  const [params, setParams] = useSearchParams();
  const [showActivity, setShowActivity] = useState(false);
  const [dialog, setDialog] = useState(null);

  const openTaskId = params.get('task');
  const openTask = openTaskId ? board.tasks[openTaskId] : null;
  const isOwner = board.role === 'OWNER';

  const openTaskById = useCallback((taskId) => setParams({ task: taskId }), [setParams]);
  const closeTask = useCallback(() => setParams({}, { replace: true }), [setParams]);

  // Covers a stale notification link, or a card deleted while someone has it open.
  useEffect(() => {
    if (board.status === 'ready' && openTaskId && !openTask) closeTask();
  }, [board.status, openTaskId, openTask, closeTask]);

  const onDragEnd = ({ source, destination, draggableId, type }) => {
    const moved = destination && (destination.droppableId !== source.droppableId || destination.index !== source.index);

    if (moved && type === 'COLUMN') {
      const columnIds = board.columns.map((c) => c.id);
      const [columnId] = columnIds.splice(source.index, 1);
      columnIds.splice(destination.index, 0, columnId);
      actions.reorderColumns(columnIds);
    } else if (moved) {
      actions.moveTask(draggableId, destination.droppableId, destination.index);
    }
    actions.dragEnded();
  };

  if (board.status === 'loading') return <Spinner fullScreen />;

  if (board.status === 'error') {
    return (
      <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
        <h1 className="text-2xl font-semibold">We couldn't open that board</h1>
        <p className="mt-1 text-sm text-muted">{board.error}</p>
        <Link to="/" className="btn btn-primary mt-4">Back to your projects</Link>
      </div>
    );
  }

  const { project } = board;

  return (
    <div className="flex min-h-0 flex-1">
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className="flex size-9 shrink-0 items-center justify-center rounded-xl font-display text-base font-bold text-white"
              style={{ backgroundColor: project.color }}
            >
              {project.name[0].toUpperCase()}
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-xl leading-tight font-semibold">{project.name}</h1>
              {project.description && <p className="max-w-xl truncate text-xs text-muted">{project.description}</p>}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <OnlineMembers members={board.members} onlineUserIds={board.onlineUserIds} />
            <button type="button" className="btn btn-secondary" onClick={() => setDialog('members')}>
              <UserPlus className="size-4" /> {isOwner ? 'Invite' : 'Team'}
            </button>
            <button type="button" className="btn btn-secondary" aria-pressed={showActivity} onClick={() => setShowActivity((v) => !v)}>
              <Activity className="size-4" /> Activity
            </button>
            <Menu label="Project options" button={<Ellipsis className="size-4.5" />}>
              {(close) =>
                isOwner ? (
                  <>
                    <button type="button" className="menu-item" onClick={() => { close(); setDialog('edit'); }}>
                      <Pencil className="size-4" /> Edit project
                    </button>
                    <button type="button" className="menu-item text-danger!" onClick={() => { close(); setDialog('delete'); }}>
                      <Trash2 className="size-4" /> Delete project
                    </button>
                  </>
                ) : (
                  <button type="button" className="menu-item" onClick={() => { close(); setDialog('leave'); }}>
                    <LogOut className="size-4" /> Leave project
                  </button>
                )
              }
            </Menu>
          </div>
        </div>

        {/* One scroll container for the whole board: the drag library can't auto-scroll nested ones. */}
        <div className="min-h-0 flex-1 overflow-auto px-4 pb-4">
          <DragDropContext onDragStart={actions.dragStarted} onDragEnd={onDragEnd} autoScrollerOptions={TOUCH_AUTO_SCROLL}>
            <div className="flex min-h-full w-max items-start">
              <Droppable droppableId="board" direction="horizontal" type="COLUMN">
                {(provided) => (
                  <div ref={provided.innerRef} {...provided.droppableProps} className="flex items-start">
                    {board.columns.map((column, index) => (
                      <BoardColumn
                        key={column.id}
                        column={column}
                        index={index}
                        taskIds={board.order[column.id] ?? []}
                        tasks={board.tasks}
                        actions={actions}
                        onOpenTask={openTaskById}
                        canDelete={board.columns.length > 1}
                      />
                    ))}
                    {provided.placeholder}
                  </div>
                )}
              </Droppable>
              <AddColumn onAdd={actions.createColumn} />
            </div>
          </DragDropContext>
        </div>
      </div>

      {showActivity && (
        <ActivityPanel
          activity={board.activity}
          hasMore={board.hasMoreActivity}
          onLoadMore={actions.loadMoreActivity}
          onOpenTask={openTaskById}
          taskExists={(taskId) => Boolean(board.tasks[taskId])}
          onClose={() => setShowActivity(false)}
        />
      )}

      {openTask && <TaskModal key={openTask.id} task={openTask} board={board} isOwner={isOwner} actions={actions} onClose={closeTask} />}
      {dialog === 'members' && <MembersModal board={board} isOwner={isOwner} actions={actions} onClose={() => setDialog(null)} />}
      {dialog === 'edit' && <ProjectFormModal project={project} onSubmit={actions.updateProject} onClose={() => setDialog(null)} />}
      {dialog === 'delete' && (
        <ConfirmDialog
          title={`Delete ${project.name}?`}
          message="All columns, cards, comments and history will be permanently deleted for everyone on this project."
          confirmLabel="Delete project"
          onConfirm={actions.deleteProject}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'leave' && (
        <ConfirmDialog
          title={`Leave ${project.name}?`}
          message="You'll lose access to this board and be unassigned from its cards."
          confirmLabel="Leave project"
          onConfirm={() => actions.leaveProject(user.id)}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}
