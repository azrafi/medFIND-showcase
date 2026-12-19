// Member 2 - Email Notifications: ask for a password reset link
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, ErrorBox, Field, Input, Notice } from '../../components/ui';
import { api } from '../../lib/api';
import { Shell } from '../common/Auth';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState(null);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api('/auth/forgot-password', { method: 'POST', body: { email } });
      setSent(true);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell title="Forgot your password?" subtitle="Enter your email and we will send you a link to choose a new one.">
      {sent ? (
        <Notice tone="teal" title="Check your inbox">
          If an account uses {email}, we have sent a link to reset the password. The link works for 30 minutes. If nothing arrives, check your spam folder.
        </Notice>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <Field label="Email"><Input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <ErrorBox error={error} />
          <Button type="submit" className="w-full" loading={busy}>Send reset link</Button>
        </form>
      )}
      <p className="mt-5 text-center text-sm text-slate-500"><Link to="/login" className="font-semibold text-brand-700">Back to log in</Link></p>
    </Shell>
  );
}
