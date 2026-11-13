import { X } from 'lucide-react';
import Avatar from '../components/Avatar.jsx';
import { timeAgo } from '../lib/format.js';

export default function ActivityPanel({ activity, hasMore, onLoadMore, onOpenTask, taskExists, onClose }) {
  return (
    <aside
      aria-label="Project activity"
      className="fixed inset-y-0 right-0 z-30 flex w-80 max-w-full flex-col border-l border-line bg-white shadow-lift md:static md:z-auto md:shadow-none"
    >
      <div className="flex items-center justify-between px-4 py-3">
        <h2 className="text-base font-semibold">Activity</h2>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close activity">
          <X className="size-4" />
        </button>
      </div>
      <ol className="flex-1 space-y-3.5 overflow-y-auto px-4 pb-4" data-testid="activity-feed">
        {activity.map((entry) => {
          const linked = entry.taskId && taskExists(entry.taskId);
          const content = (
            <>
              <span className="font-semibold">{entry.actor.name}</span> {entry.message}
              <span className="mt-0.5 block text-xs text-muted">{timeAgo(entry.createdAt)}</span>
            </>
          );
          return (
            <li key={entry.id} className="flex gap-2.5">
              <Avatar user={entry.actor} size="xs" />
              {linked ? (
                <button type="button" className="min-w-0 flex-1 cursor-pointer text-left text-sm break-words hover:underline" onClick={() => onOpenTask(entry.taskId)}>
                  {content}
                </button>
              ) : (
                <p className="min-w-0 flex-1 text-sm break-words">{content}</p>
              )}
            </li>
          );
        })}
        {hasMore && (
          <li>
            <button type="button" className="btn btn-secondary w-full" onClick={onLoadMore}>
              Load older activity
            </button>
          </li>
        )}
      </ol>
    </aside>
  );
}
