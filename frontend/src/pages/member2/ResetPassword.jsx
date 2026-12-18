// Member 2 - Email Notifications: opened from the link in the "Reset your password" message
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Button, ErrorBox, Field, Input, LinkButton, Notice } from '../../components/ui';
import { api } from '../../lib/api';
import { Shell } from '../common/Auth';

export default function ResetPassword() {
  const { logout } = useAuth();
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const [form, setForm] = useState({ password: '', again: '' });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState(null);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const mismatch = form.again && form.password !== form.again;

  async function submit(e) {
    e.preventDefault();
    if (form.password !== form.again) return;
    setBusy(true);
    setError(null);
    try {
      await api('/auth/reset-password', { method: 'POST', body: { token, password: form.password } });
      logout(); // log in again with the new password
      setDone(true);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell title="Choose a new password" subtitle="You will use it the next time you log in.">
      {done ? (
        <div className="space-y-4">
          <Notice tone="green" title="Your password has been changed">You can log in with it now.</Notice>
          <LinkButton to="/login" className="w-full">Log in</LinkButton>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <Field label="New password" hint="At least 8 characters"><Input type="password" required minLength={8} maxLength={72} autoComplete="new-password" value={form.password} onChange={set('password')} /></Field>
          <Field label="Repeat the new password" error={mismatch && 'The passwords do not match'}><Input type="password" required autoComplete="new-password" value={form.again} onChange={set('again')} /></Field>
          <ErrorBox error={error} />
          <Button type="submit" className="w-full" loading={busy} disabled={busy || Boolean(mismatch)}>Change password</Button>
          <p className="text-center text-sm text-slate-500">Link not working? <Link to="/forgot-password" className="font-semibold text-brand-700">Ask for a new one</Link></p>
        </form>
      )}
    </Shell>
  );
}
