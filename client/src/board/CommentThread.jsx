import { useCallback, useEffect, useState } from 'react';
import Avatar from '../components/Avatar.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import Spinner from '../components/Spinner.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useSocket } from '../context/SocketContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { api } from '../lib/api.js';
import { timeAgo } from '../lib/format.js';
import { splitMentions } from '../lib/mentions.js';
import CommentComposer from './CommentComposer.jsx';

function upsert(comments, comment) {
  return comments.some((c) => c.id === comment.id)
    ? comments.map((c) => (c.id === comment.id ? comment : c))
    : [...comments, comment];
}

function CommentBody({ body, members }) {
  return (
    <p className="mt-0.5 text-sm break-words whitespace-pre-wrap">
      {splitMentions(body, members).map((part, index) =>
        typeof part === 'string' ? (
          part
        ) : (
          <span key={index} className="rounded bg-accent-soft px-0.5 font-medium text-accent-dark">
            {part.mention}
          </span>
        ),
      )}
    </p>
  );
}

export default function CommentThread({ projectId, taskId, members, isOwner }) {
  const { user } = useAuth();
  const { socket } = useSocket();
  const toast = useToast();
  const [comments, setComments] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [deleting, setDeleting] = useState(null);

  const path = `/projects/${projectId}/tasks/${taskId}/comments`;

  const load = useCallback(async () => {
    try {
      const data = await api(path);
      setComments(data.comments);
    } catch (error) {
      if (error.status !== 404) toast.error(error.message);
    }
  }, [path, toast]);

  useEffect(() => {
    setComments(null);
    load();
  }, [load]);

  useEffect(() => {
    if (!socket) return undefined;
    const save = ({ taskId: id, comment }) => {
      if (id === taskId) setComments((current) => (current ? upsert(current, comment) : current));
    };
    const remove = ({ taskId: id, commentId }) => {
      if (id === taskId) setComments((current) => current?.filter((c) => c.id !== commentId) ?? current);
    };
    socket.on('comment:created', save);
    socket.on('comment:updated', save);
    socket.on('comment:deleted', remove);
    socket.on('connect', load);
    return () => {
      socket.off('comment:created', save);
      socket.off('comment:updated', save);
      socket.off('comment:deleted', remove);
      socket.off('connect', load);
    };
  }, [socket, taskId, load]);

  const addComment = async (body) => {
    try {
      const { comment } = await api(path, { method: 'POST', body: { body } });
      setComments((current) => upsert(current ?? [], comment));
      return true;
    } catch (error) {
      toast.error(error.message);
      return false;
    }
  };

  const editComment = async (commentId, body) => {
    try {
      const { comment } = await api(`${path}/${commentId}`, { method: 'PATCH', body: { body } });
      setComments((current) => upsert(current ?? [], comment));
      setEditingId(null);
      return true;
    } catch (error) {
      toast.error(error.message);
      return false;
    }
  };

  const deleteComment = async (commentId) => {
    try {
      await api(`${path}/${commentId}`, { method: 'DELETE' });
      setComments((current) => current?.filter((c) => c.id !== commentId) ?? current);
    } catch (error) {
      toast.error(error.message);
    }
  };

  return (
    <section aria-label="Comments">
      <h3 className="font-sans text-sm font-semibold">Comments{comments?.length ? ` (${comments.length})` : ''}</h3>

      <div className="mt-2.5">
        <CommentComposer members={members} submitLabel="Comment" onSubmit={addComment} />
      </div>

      {!comments && <Spinner />}
      {comments?.length === 0 && <p className="mt-4 text-sm text-muted">No comments yet.</p>}

      <ul className="mt-4 space-y-4">
        {comments &&
          [...comments].reverse().map((comment) => {
            const isAuthor = comment.authorId === user.id;
            return (
              <li key={comment.id} className="flex gap-2.5" data-testid="comment">
                <Avatar user={comment.author} />
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-muted">
                    <span className="text-sm font-semibold text-ink">{comment.author.name}</span> · {timeAgo(comment.createdAt)}
                    {comment.editedAt && ' · edited'}
                  </p>
                  {editingId === comment.id ? (
                    <div className="mt-1">
                      <CommentComposer
                        autoFocus
                        members={members}
                        initialValue={comment.body}
                        submitLabel="Save"
                        onSubmit={(body) => editComment(comment.id, body)}
                        onCancel={() => setEditingId(null)}
                      />
                    </div>
                  ) : (
                    <>
                      <CommentBody body={comment.body} members={members} />
                      {(isAuthor || isOwner) && (
                        <div className="mt-1 flex gap-3 text-xs font-medium text-muted">
                          {isAuthor && (
                            <button type="button" className="cursor-pointer hover:text-ink" onClick={() => setEditingId(comment.id)}>
                              Edit
                            </button>
                          )}
                          <button type="button" className="cursor-pointer hover:text-danger" onClick={() => setDeleting(comment)}>
                            Delete
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </li>
            );
          })}
      </ul>

      {deleting && (
        <ConfirmDialog
          title="Delete comment?"
          message="This can't be undone."
          onConfirm={() => deleteComment(deleting.id)}
          onClose={() => setDeleting(null)}
        />
      )}
    </section>
  );
}
