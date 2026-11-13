import { useState } from 'react';
import { Draggable, Droppable } from '@hello-pangea/dnd';
import { CircleCheck, Ellipsis, Pencil, Plus, Trash2, X } from 'lucide-react';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import Menu from '../components/Menu.jsx';
import TaskCard from './TaskCard.jsx';

function AddCard({ onAdd }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');

  const submit = () => {
    const trimmed = title.trim();
    if (trimmed) onAdd(trimmed);
    setTitle('');
  };

  if (!open) {
    return (
      <button type="button" className="btn btn-ghost w-full justify-start" onClick={() => setOpen(true)}>
        <Plus className="size-4" /> Add card
      </button>
    );
  }

  return (
    <div>
      <textarea
        autoFocus
        rows={2}
        className="input resize-none"
        placeholder="What needs doing?"
        maxLength={200}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            submit();
          } else if (e.key === 'Escape') {
            setOpen(false);
          }
        }}
      />
      <div className="mt-1.5 flex items-center gap-1">
        <button type="button" className="btn btn-primary" onClick={submit}>Add card</button>
        <button type="button" className="icon-btn" onClick={() => setOpen(false)} aria-label="Cancel">
          <X className="size-4" />
        </button>
      </div>
    </div>
  );
}

function ColumnTitle({ name, editing, onSubmit, onCancel, dragHandleProps }) {
  const [draft, setDraft] = useState(name);

  if (!editing) {
    return (
      <h3 {...dragHandleProps} className="min-w-0 flex-1 truncate font-sans text-sm font-semibold" title={name}>
        {name}
      </h3>
    );
  }

  const commit = () => {
    const trimmed = draft.trim();
    if (trimmed && trimmed !== name) onSubmit(trimmed);
    else onCancel();
  };

  return (
    <input
      autoFocus
      className="input min-w-0 flex-1 px-2 py-1"
      aria-label="Column name"
      maxLength={60}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit();
        else if (e.key === 'Escape') onCancel();
      }}
    />
  );
}

export default function BoardColumn({ column, index, taskIds, tasks, actions, onOpenTask, canDelete }) {
  const [renaming, setRenaming] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  return (
    <Draggable draggableId={`column-${column.id}`} index={index}>
      {(provided, snapshot) => (
        <section
          ref={provided.innerRef}
          {...provided.draggableProps}
          data-testid="board-column"
          aria-label={column.name}
          className={`mr-3 flex w-72 shrink-0 flex-col self-start rounded-2xl bg-lane ${snapshot.isDragging ? 'shadow-lift' : ''}`}
        >
          <div className="sticky top-0 z-10 flex items-center gap-1.5 rounded-t-2xl bg-lane px-3 pt-2.5 pb-1.5">
            <ColumnTitle
              key={column.name}
              name={column.name}
              editing={renaming}
              dragHandleProps={provided.dragHandleProps}
              onCancel={() => setRenaming(false)}
              onSubmit={(name) => {
                setRenaming(false);
                actions.updateColumn(column.id, { name });
              }}
            />
            {column.isDone && <CircleCheck className="size-4 shrink-0 text-accent" aria-label="Done column" />}
            <span className="rounded-full bg-white/70 px-1.5 text-xs font-semibold text-muted">{taskIds.length}</span>
            <Menu label={`${column.name} options`} button={<Ellipsis className="size-4" />}>
              {(close) => (
                <>
                  <button
                    type="button"
                    className="menu-item"
                    onClick={() => {
                      close();
                      setRenaming(true);
                    }}
                  >
                    <Pencil className="size-4" /> Rename
                  </button>
                  <button
                    type="button"
                    className="menu-item"
                    onClick={() => {
                      close();
                      actions.updateColumn(column.id, { isDone: !column.isDone });
                    }}
                  >
                    <CircleCheck className="size-4" /> {column.isDone ? 'Unmark as done column' : 'Mark as done column'}
                  </button>
                  {canDelete && (
                    <button
                      type="button"
                      className="menu-item text-danger!"
                      onClick={() => {
                        close();
                        setConfirmingDelete(true);
                      }}
                    >
                      <Trash2 className="size-4" /> Delete column
                    </button>
                  )}
                </>
              )}
            </Menu>
          </div>

          <Droppable droppableId={column.id} type="TASK">
            {(dropProvided, dropSnapshot) => (
              <div
                ref={dropProvided.innerRef}
                {...dropProvided.droppableProps}
                className={`min-h-3 px-2 pt-1 transition-colors ${dropSnapshot.isDraggingOver ? 'bg-accent-soft/70' : ''}`}
              >
                {taskIds.map((taskId, taskIndex) =>
                  tasks[taskId] ? <TaskCard key={taskId} task={tasks[taskId]} index={taskIndex} onOpen={onOpenTask} /> : null,
                )}
                {dropProvided.placeholder}
              </div>
            )}
          </Droppable>

          <div className="px-2 pt-0.5 pb-2">
            <AddCard onAdd={(title) => actions.createTask(column.id, title)} />
          </div>

          {confirmingDelete && (
            <ConfirmDialog
              title={`Delete ${column.name}?`}
              message={
                taskIds.length
                  ? `This also deletes the ${taskIds.length} ${taskIds.length === 1 ? 'card' : 'cards'} in this column. This can't be undone.`
                  : "This column is empty. This can't be undone."
              }
              confirmLabel="Delete column"
              onConfirm={() => actions.deleteColumn(column.id)}
              onClose={() => setConfirmingDelete(false)}
            />
          )}
        </section>
      )}
    </Draggable>
  );
}
