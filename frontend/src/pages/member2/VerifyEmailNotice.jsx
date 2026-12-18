// Member 2 - Email Notifications: small reminder for new accounts. It never blocks the page.
import { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Button, ErrorBox, Notice } from '../../components/ui';
import { api } from '../../lib/api';

export function ResendButton() {
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState(null);
  const [error, setError] = useState(null);

  async function resend() {
    setBusy(true);
    setError(null);
    try {
      setSentTo((await api('/auth/resend-verification', { method: 'POST' })).email);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  if (sentTo) return <span className="text-sm font-medium">A new link was sent to {sentTo}.</span>;
  return (
    <span className="flex flex-wrap items-center gap-3">
      <Button type="button" size="sm" variant="secondary" loading={busy} onClick={resend}>Resend email</Button>
      <ErrorBox error={error} />
    </span>
  );
}

export default function VerifyEmailNotice() {
  const { user } = useAuth();
  // accounts created before email verification existed have no value here and see nothing
  if (!user || user.emailVerified !== false) return null;
  return (
    <Notice className="mb-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span>Please verify your email. We sent a link to <b>{user.email}</b>.</span>
        <ResendButton />
      </div>
    </Notice>
  );
}
