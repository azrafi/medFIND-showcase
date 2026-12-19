// Member 2 - Email Notifications: opened from the link in the "Verify your email" message
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { homeFor, useAuth } from '../../context/AuthContext';
import { ErrorBox, LinkButton, Loading, Notice } from '../../components/ui';
import { api } from '../../lib/api';
import { Shell } from '../common/Auth';
import { ResendButton } from './VerifyEmailNotice';

export default function VerifyEmail() {
  const { user, refreshUser } = useAuth();
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const [state, setState] = useState({ busy: true });
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return; // the link works only once, so never send it twice
    started.current = true;
    api('/auth/verify-email', { method: 'POST', body: { token } })
      .then((d) => {
        setState({ email: d.email });
        refreshUser();
      })
      .catch((error) => setState({ error }));
  }, [token, refreshUser]);

  const verified = state.email || (user && user.emailVerified);
  return (
    <Shell title="Verify your email" subtitle="Confirming that this email address is yours.">
      {state.busy ? <Loading label="Checking your link..." /> : (
        <div className="space-y-4">
          {verified
            ? <Notice tone="green" title="Your email is verified">{state.email || user.email}</Notice>
            : <ErrorBox error={state.error} />}
          {!verified && user && <ResendButton />}
          {!verified && !user && <p className="text-sm text-slate-500">Log in to ask for a new verification email.</p>}
          <LinkButton to={user ? homeFor(user.role) : '/login'} className="w-full">{user ? 'Continue' : 'Log in'}</LinkButton>
        </div>
      )}
    </Shell>
  );
}
