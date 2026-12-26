// Member 2 - Email Notifications: reminder for new accounts, and the screen they see instead of pages that need a verified email
import { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Button, Card, ErrorBox, Notice } from '../../components/ui';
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

/** Accounts created before email verification existed have no value here and count as verified. */
export const needsVerification = (user) => Boolean(user && user.emailVerified === false);

/** Shown by RequireRole instead of the page. The API refuses the same requests. */
export function VerifyEmailRequired() {
  const { user, logout, refreshUser } = useAuth();
  const [checked, setChecked] = useState(false);

  // the link may have been opened in another tab or on a phone; once verified, RequireRole shows the page
  async function check() {
    await refreshUser();
    setChecked(true);
  }

  return (
    <div className="mx-auto max-w-xl px-4 py-10">
      <Card title="Verify your email first">
        <div className="space-y-4">
          <p>We sent a link to <b>{user.email}</b>. Open it to start using your account. If nothing arrives, check your spam folder.</p>
          {checked && <Notice title="Not verified yet">Open the link in the email, then try again.</Notice>}
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" size="sm" onClick={check}>I have verified my email</Button>
            <ResendButton />
          </div>
          <p className="text-sm text-slate-500">
            Wrong address? <button type="button" className="font-semibold text-brand-700" onClick={logout}>Log out</button> and create an account with the right one.
          </p>
        </div>
      </Card>
    </div>
  );
}

export default function VerifyEmailNotice() {
  const { user } = useAuth();
  if (!needsVerification(user)) return null;
  return (
    <Notice className="mb-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span>Please verify your email to use your account. We sent a link to <b>{user.email}</b>.</span>
        <ResendButton />
      </div>
    </Notice>
  );
}
