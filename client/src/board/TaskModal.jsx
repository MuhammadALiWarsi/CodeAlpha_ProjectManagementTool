import { useEffect, useRef, useState } from 'react';
import { Check, Trash2 } from 'lucide-react';
import Avatar from '../components/Avatar.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import Modal from '../components/Modal.jsx';
import { PRIORITIES } from '../lib/constants.js';
import CommentThread from './CommentThread.jsx';

/**
 * Text that saves itself when focus leaves or the modal closes. A teammate's
 * remote change is shown unless this person is in the middle of typing.
 */
function AutoSavedText({ value, onSave, multiline = false, allowEmpty = false, ...inputProps }) {
  const [draft, setDraft] = useState(value);
  const focusedRef = useRef(false);
  const latest = useRef({ draft, value, onSave });

  useEffect(() => {
    latest.current = { draft, value, onSave };
  });

  useEffect(() => {
    if (!focusedRef.current) setDraft(value);
  }, [value]);

  const commit = (text, saved, save) => {
    const next = text.trim();
    if (next === saved.trim() || (!next && !allowEmpty)) return false;
    save(next);
    return true;
  };

  useEffect(
    () => () => {
      commit(latest.current.draft, latest.current.value, latest.current.onSave);
    },
    [], // eslint-disable-line react-hooks/exhaustive-deps -- flushes unsaved typing on unmount only
  );

  const Tag = multiline ? 'textarea' : 'input';
  return (
    <Tag
      {...inputProps}
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onFocus={() => {
        focusedRef.current = true;
      }}
      onBlur={() => {
        focusedRef.current = false;
        if (!commit(draft, value, onSave) && !draft.trim() && !allowEmpty) setDraft(value);
      }}
      onKeyDown={(event) => {
        if (!multiline && event.key === 'Enter') event.target.blur();
      }}
    />
  );
}

export default function TaskModal({ task, board, isOwner, actions, onClose }) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const assigneeIds = task.assignees.map((a) => a.id);

  const update = (changes) => actions.updateTask(task.id, changes);

  const toggleAssignee = (userId) => {
    const next = assigneeIds.includes(userId) ? assigneeIds.filter((id) => id !== userId) : [...assigneeIds, userId];
    update({ assigneeIds: next });
  };

  return (
    <Modal title="Card details" onClose={onClose} wide>
      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_15rem]">
        <div className="min-w-0 space-y-5">
          <AutoSavedText
            className="w-full rounded-lg border border-transparent bg-transparent px-2 py-1 -mx-2 font-display text-xl font-semibold hover:border-line focus:border-accent focus:outline-none"
            aria-label="Title"
            maxLength={200}
            value={task.title}
            onSave={(title) => update({ title })}
          />

          <div>
            <label className="label" htmlFor="task-description">Description</label>
            <AutoSavedText
              id="task-description"
              multiline
              allowEmpty
              rows={4}
              className="input resize-y"
              placeholder="Add more detail…"
              maxLength={10000}
              value={task.description}
              onSave={(description) => update({ description })}
            />
          </div>

          <CommentThread projectId={board.project.id} taskId={task.id} members={board.members} isOwner={isOwner} />
        </div>

        <aside className="space-y-4">
          <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm font-medium">
            <input
              type="checkbox"
              className="size-4 accent-accent"
              checked={task.completed}
              onChange={(event) => update({ completed: event.target.checked })}
            />
            Completed
          </label>

          <div>
            <label className="label" htmlFor="task-status">Status</label>
            <select
              id="task-status"
              className="input"
              value={task.columnId}
              onChange={(event) => {
                const columnId = event.target.value;
                actions.moveTask(task.id, columnId, board.order[columnId]?.length ?? 0);
              }}
            >
              {board.columns.map((column) => (
                <option key={column.id} value={column.id}>{column.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="label" htmlFor="task-priority">Priority</label>
            <select id="task-priority" className="input" value={task.priority} onChange={(event) => update({ priority: event.target.value })}>
              {Object.entries(PRIORITIES).map(([value, { label }]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="label" htmlFor="task-due">Due date</label>
            <input
              id="task-due"
              type="date"
              className="input"
              value={task.dueDate ?? ''}
              onChange={(event) => update({ dueDate: event.target.value || null })}
            />
          </div>

          <fieldset>
            <legend className="label">Assignees</legend>
            <ul className="space-y-0.5">
              {board.members.map((member) => {
                const assigned = assigneeIds.includes(member.id);
                return (
                  <li key={member.id}>
                    <button
                      type="button"
                      aria-pressed={assigned}
                      className={`menu-item ${assigned ? 'bg-accent-soft' : ''}`}
                      onClick={() => toggleAssignee(member.id)}
                    >
                      <Avatar user={member} size="xs" />
                      <span className="min-w-0 flex-1 truncate">{member.name}</span>
                      {assigned && <Check className="size-4 text-accent" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          </fieldset>

          <div className="border-t border-line pt-3">
            <p className="text-xs text-muted">Created by {task.creator.name}</p>
            <button type="button" className="btn btn-ghost mt-2 w-full justify-start hover:text-danger!" onClick={() => setConfirmingDelete(true)}>
              <Trash2 className="size-4" /> Delete card
            </button>
          </div>
        </aside>
      </div>

      {confirmingDelete && (
        <ConfirmDialog
          title="Delete this card?"
          message={`"${task.title}" and its comments will be permanently deleted.`}
          confirmLabel="Delete card"
          onConfirm={async () => {
            await actions.deleteTask(task.id);
            onClose();
          }}
          onClose={() => setConfirmingDelete(false)}
        />
      )}
    </Modal>
  );
}
