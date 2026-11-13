import { useState } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../context/AuthContext.jsx';
import AuthShell from './AuthShell.jsx';

export default function RegisterPage() {
  const { register } = useAuth();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const change = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setFieldErrors({});
    try {
      await register(form);
    } catch (err) {
      setFieldErrors(err.fields);
      if (Object.keys(err.fields).length === 0) setError(err.message);
      setBusy(false);
    }
  };

  const fieldError = (field) => fieldErrors[field] && <p className="mt-1 text-xs text-danger">{fieldErrors[field]}</p>;

  return (
    <AuthShell
      title="Create your account"
      subtitle="Set up a board and bring your team along."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-accent hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="label" htmlFor="name">Name</label>
          <input id="name" className="input" autoComplete="name" value={form.name} onChange={change('name')} required autoFocus />
          {fieldError('name')}
        </div>
        <div>
          <label className="label" htmlFor="email">Email</label>
          <input id="email" type="email" className="input" autoComplete="email" value={form.email} onChange={change('email')} required />
          {fieldError('email')}
        </div>
        <div>
          <label className="label" htmlFor="password">Password</label>
          <input id="password" type="password" className="input" autoComplete="new-password" minLength={8} value={form.password} onChange={change('password')} required />
          {fieldError('password') || <p className="mt-1 text-xs text-muted">At least 8 characters.</p>}
        </div>
        {error && <p className="text-sm text-danger" role="alert">{error}</p>}
        <button type="submit" className="btn btn-primary w-full py-2" disabled={busy}>
          {busy ? 'Creating account…' : 'Create account'}
        </button>
      </form>
    </AuthShell>
  );
}
