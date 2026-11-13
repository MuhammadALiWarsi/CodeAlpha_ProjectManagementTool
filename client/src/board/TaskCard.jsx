import { Draggable } from '@hello-pangea/dnd';
import { CalendarDays, CircleCheck, MessageSquare } from 'lucide-react';
import { AvatarStack } from '../components/Avatar.jsx';
import { PRIORITIES } from '../lib/constants.js';
import { formatDueDate, isOverdue } from '../lib/format.js';

export default function TaskCard({ task, index, onOpen }) {
  const priority = PRIORITIES[task.priority];
  const overdue = isOverdue(task);

  return (
    <Draggable draggableId={task.id} index={index}>
      {(provided, snapshot) => (
        <div
          ref={provided.innerRef}
          {...provided.draggableProps}
          {...provided.dragHandleProps}
          onClick={() => onOpen(task.id)}
          onKeyDown={(event) => {
            provided.dragHandleProps?.onKeyDown?.(event);
            if (event.key === 'Enter' && !event.defaultPrevented) onOpen(task.id);
          }}
          aria-label={`Open card: ${task.title}`}
          data-testid="task-card"
          className={`mb-2 cursor-pointer rounded-xl border bg-white p-3 ${
            snapshot.isDragging ? 'border-accent shadow-lift' : 'border-transparent shadow-card hover:border-line'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${priority.badge}`}>{priority.label}</span>
            {task.completed && <CircleCheck className="size-4 text-accent" aria-label="Completed" />}
          </div>

          <p className={`mt-2 text-sm leading-snug font-medium break-words ${task.completed ? 'text-muted line-through' : ''}`}>{task.title}</p>

          {(task.dueDate || task.commentCount > 0 || task.assignees.length > 0) && (
            <div className="mt-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 text-xs text-muted">
                {task.dueDate && (
                  <span className={`inline-flex items-center gap-1 ${overdue ? 'font-semibold text-danger' : ''}`}>
                    <CalendarDays className="size-3.5" />
                    {formatDueDate(task.dueDate)}
                  </span>
                )}
                {task.commentCount > 0 && (
                  <span className="inline-flex items-center gap-1" aria-label={`${task.commentCount} comments`}>
                    <MessageSquare className="size-3.5" />
                    {task.commentCount}
                  </span>
                )}
              </div>
              <AvatarStack users={task.assignees} max={3} />
            </div>
          )}
        </div>
      )}
    </Draggable>
  );
}
