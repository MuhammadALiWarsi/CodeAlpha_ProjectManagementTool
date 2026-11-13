import { useState } from 'react';
import { Check } from 'lucide-react';
import Avatar from '../components/Avatar.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { COLOR_SWATCHES, USER_STATUSES } from '../lib/constants.js';

export default function ProfilePage() {
  const { user, updateProfile } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState({
    name: user.name,
    email: user.email,
    status: user.status,
    avatarColor: user.avatarColor,
    avatarUrl: user.avatarUrl ?? '',
  });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const set = (field, value) => setForm((current) => ({ ...current, [field]: value }));

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      await updateProfile({ ...form, avatarUrl: form.avatarUrl.trim() || null });
      toast.info('Profile saved.');
    } catch (err) {
      setErrors(err.fields);
      if (Object.keys(err.fields).length === 0) toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const preview = { ...user, ...form, name: form.name || user.name, avatarUrl: form.avatarUrl.trim() || null };
  const fieldError = (field) => errors[field] && <p className="mt-1 text-xs text-danger">{errors[field]}</p>;

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-xl px-4 py-8 sm:px-6">
        <h1 className="text-3xl font-semibold tracking-tight">Your profile</h1>
        <form onSubmit={submit} className="mt-6 space-y-5 rounded-2xl border border-line bg-white p-6 shadow-card">
          <div className="flex items-center gap-4">
            <Avatar key={preview.avatarUrl ?? 'initials'} user={preview} size="lg" />
            <div className="min-w-0">
              <p className="truncate font-display text-xl font-semibold">{preview.name}</p>
              <p className="text-sm text-muted">{USER_STATUSES[form.status].label}</p>
            </div>
          </div>

          <div>
            <label className="label" htmlFor="profile-name">Name</label>
            <input id="profile-name" className="input" value={form.name} onChange={(e) => set('name', e.target.value)} maxLength={80} required />
            {fieldError('name')}
          </div>

          <div>
            <label className="label" htmlFor="profile-email">Email</label>
            <input id="profile-email" type="email" className="input" value={form.email} onChange={(e) => set('email', e.target.value)} required />
            {fieldError('email')}
          </div>

          <fieldset>
            <legend className="label">Status</legend>
            <div className="flex flex-wrap gap-2">
              {Object.entries(USER_STATUSES).map(([value, { label, dot }]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={form.status === value}
                  onClick={() => set('status', value)}
                  className={`btn border ${form.status === value ? 'border-accent bg-accent-soft text-ink' : 'border-line bg-white text-muted hover:bg-paper'}`}
                >
                  <span className={`size-2 rounded-full ${dot}`} /> {label}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="label">Avatar colour</legend>
            <div className="flex flex-wrap gap-2">
              {COLOR_SWATCHES.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  className="flex size-7 cursor-pointer items-center justify-center rounded-full text-white"
                  style={{ backgroundColor: swatch }}
                  onClick={() => set('avatarColor', swatch)}
                  aria-label={`Use colour ${swatch}`}
                  aria-pressed={form.avatarColor === swatch}
                >
                  {form.avatarColor === swatch && <Check className="size-4" />}
                </button>
              ))}
            </div>
          </fieldset>

          <div>
            <label className="label" htmlFor="profile-avatar">Avatar image URL (optional)</label>
            <input
              id="profile-avatar"
              type="url"
              className="input"
              placeholder="https://…"
              value={form.avatarUrl}
              onChange={(e) => set('avatarUrl', e.target.value)}
            />
            {fieldError('avatarUrl') || <p className="mt-1 text-xs text-muted">Leave blank to show your initials.</p>}
          </div>

          <div className="flex justify-end">
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
