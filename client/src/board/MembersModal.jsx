import { useState } from 'react';
import { Mail, X } from 'lucide-react';
import Avatar from '../components/Avatar.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import Modal from '../components/Modal.jsx';

export default function MembersModal({ board, isOwner, actions, onClose }) {
  const [email, setEmail] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState(null);

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const result = await actions.invite(email);
      setFeedback({
        tone: 'ok',
        text:
          result.status === 'added'
            ? `${result.member.name} now has access to this board.`
            : `Invitation saved. ${email} will join automatically after signing up with that address.`,
      });
      setEmail('');
    } catch (error) {
      setFeedback({ tone: 'error', text: error.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Team members" onClose={onClose}>
      {isOwner && (
        <form onSubmit={submit} className="mb-4">
          <label className="label" htmlFor="invite-email">Invite by email</label>
          <div className="flex gap-2">
            <input
              id="invite-email"
              type="email"
              className="input"
              placeholder="teammate@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              data-autofocus
            />
            <button type="submit" className="btn btn-primary" disabled={busy}>Invite</button>
          </div>
          {feedback && (
            <p className={`mt-1.5 text-xs ${feedback.tone === 'error' ? 'text-danger' : 'text-accent-dark'}`} role="status">
              {feedback.text}
            </p>
          )}
        </form>
      )}

      <ul className="space-y-1">
        {board.members.map((member) => (
          <li key={member.id} className="flex items-center gap-2.5 rounded-lg py-1">
            <Avatar user={member} size="md" showStatus />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{member.name}</p>
              <p className="truncate text-xs text-muted">{member.email}</p>
            </div>
            {member.role === 'OWNER' ? (
              <span className="text-xs font-medium text-muted">Owner</span>
            ) : (
              isOwner && (
                <button type="button" className="icon-btn" aria-label={`Remove ${member.name}`} onClick={() => setRemoving(member)}>
                  <X className="size-4" />
                </button>
              )
            )}
          </li>
        ))}
      </ul>

      {board.invites.length > 0 && (
        <>
          <h3 className="mt-4 mb-1 font-sans text-xs font-semibold text-muted">Pending invitations</h3>
          <ul className="space-y-1">
            {board.invites.map((invite) => (
              <li key={invite.id} className="flex items-center gap-2.5 py-1">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-lane text-muted">
                  <Mail className="size-4" />
                </span>
                <p className="min-w-0 flex-1 truncate text-sm">{invite.email}</p>
                {isOwner && (
                  <button type="button" className="icon-btn" aria-label={`Cancel invitation for ${invite.email}`} onClick={() => actions.cancelInvite(invite.id)}>
                    <X className="size-4" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        </>
      )}

      {removing && (
        <ConfirmDialog
          title={`Remove ${removing.name}?`}
          message="They'll lose access to this board and be unassigned from its cards."
          confirmLabel="Remove"
          onConfirm={() => actions.removeMember(removing.id)}
          onClose={() => setRemoving(null)}
        />
      )}
    </Modal>
  );
}
