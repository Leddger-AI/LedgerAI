import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { requestPasswordReset, resendConfirmation } from '../supabaseAuth';
import { Button, Field } from '../ui';
import { fetchOpening } from '../app/signingIn.js';
import { wakeServer } from '../utils/server.js';
import { PASSWORD_LENGTH, signInProblem } from '../utils/signInProblem.js';
import AccountCard from './AccountCard.jsx';
import PasswordField from './PasswordField.jsx';

const GOOGLE = (
  <svg width="18" height="18" aria-hidden="true" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
    </svg>
);
const GITHUB = (
  <svg width="18" height="18" aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
    <path fillRule="evenodd" clipRule="evenodd" d="M12 2C6.477 2 2 6.477 2 12c0 4.42 2.865 8.166 6.839 9.489.5.092.682-.217.682-.482 0-.237-.008-.866-.013-1.699-2.782.604-3.369-1.34-3.369-1.34-.454-1.156-1.11-1.463-1.11-1.463-.908-.62.069-.608.069-.608 1.003.07 1.531 1.03 1.531 1.03.892 1.529 2.341 1.087 2.91.831.092-.646.35-1.086.636-1.336-2.22-.253-4.555-1.11-4.555-4.943 0-1.091.39-1.984 1.029-2.683-.103-.253-.446-1.27.098-2.647 0 0 .84-.269 2.75 1.025A9.578 9.578 0 0112 6.836c.85.004 1.705.114 2.504.336 1.909-1.294 2.747-1.025 2.747-1.025.546 1.377.203 2.394.1 2.647.64.699 1.028 1.592 1.028 2.683 0 3.842-2.339 4.687-4.566 4.935.359.309.678.919.678 1.852 0 1.336-.012 2.415-.012 2.743 0 .267.18.578.688.48C19.138 20.161 22 16.416 22 12c0-5.523-4.477-10-10-10z" />
    </svg>
);

const WORDS = {
  in: { title: 'Sign in', action: 'Sign in' },
  up: { title: 'Create an account', action: 'Create account', text: 'You start with an empty workspace. Only you can see what you put in it.' },
  reset: { title: 'Reset your password', action: 'Send the link', text: 'We send a link to your email address. It lets you choose a new password.' },
};

/** Sign in, create an account, or ask for a link to choose a new password. */
export default function SignIn({ onGoogle, onGitHub, onSignIn, onSignUp, onClearError, loading, error }) {
  const [params, setParams] = useSearchParams();
  const mode = params.has('reset') ? 'reset' : params.has('new') ? 'up' : 'in';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [problem, setProblem] = useState(null);
  const [note, setNote] = useState(null);
  const [unconfirmed, setUnconfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { wakeServer(); fetchOpening(); }, []); // so that both are here once somebody has signed in

  const show = (next) => {
    setProblem(null); setNote(null); setUnconfirmed(false); setPassword(''); onClearError();
    setParams(next === 'reset' ? { reset: '' } : next === 'up' ? { new: '' } : {});
  };
  const run = async (work) => {
    setBusy(true); setProblem(null); setNote(null); onClearError();
    try { await work(); } catch (err) {
      setUnconfirmed(err.code === 'email_not_confirmed');
      setProblem(signInProblem(err));
    } finally { setBusy(false); }
  };
  const submit = (e) => {
    e.preventDefault();
    const address = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(address)) { setProblem('Enter your email address.'); return; }
    if (mode !== 'reset' && !password) { setProblem('Enter your password.'); return; }
    if (mode === 'up' && password.length < PASSWORD_LENGTH) { setProblem(`Use at least ${PASSWORD_LENGTH} characters for the password.`); return; }
    run(async () => {
      if (mode === 'in') await onSignIn(address, password);
      else if (mode === 'up') {
        const { needsConfirmation } = await onSignUp(address, password);
        if (needsConfirmation) { show('in'); setNote(`We sent an email to ${address}. Open the link in it to finish, then sign in here.`); }
      } else {
        await requestPasswordReset(address);
        // The same answer for every address, so nobody can find out who has an account.
        setNote(`If ${address} has an account, a link is on its way. Look in your spam folder too.`);
      }
    });
  };
  const sendAgain = () => run(async () => {
    await resendConfirmation(email.trim());
    setUnconfirmed(false);
    setNote(`We sent the email to ${email.trim()} again.`);
  });

  const { title, action, text } = WORDS[mode];
  const off = loading || busy;
  return (
    <AccountCard
      title={title} text={text} problem={problem || error} note={note}
      foot={mode !== 'reset' && <>{mode === 'up' ? 'By creating an account' : 'By signing in'}, you agree to the <a className="ui-link" href="/terms">Terms</a> and the <a className="ui-link" href="/privacy">Privacy policy</a>.</>}
    >
      {unconfirmed && <Button busy={busy} onClick={sendAgain}>Send the email again</Button>}
      <form onSubmit={submit} noValidate>
        <Field label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        {mode !== 'reset' && (
          <PasswordField
            label="Password" value={password} onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === 'up' ? 'new-password' : 'current-password'}
            hint={mode === 'up' ? `At least ${PASSWORD_LENGTH} characters.` : undefined}
          />
        )}
        <Button type="submit" kind="primary" busy={busy} disabled={loading}>{action}</Button>
        <div className="account-row">
          {mode === 'in' && <button type="button" className="account-word ui-link" onClick={() => show('reset')}>Forgot your password?</button>}
          <button type="button" className="account-word ui-link" onClick={() => show(mode === 'in' ? 'up' : 'in')}>{mode === 'in' ? 'Create an account' : 'Back to sign in'}</button>
        </div>
      </form>
      {mode !== 'reset' && (
        <>
          <div className="account-or">or</div>
          <div className="account-others">
            <Button disabled={off} onClick={onGoogle}>{GOOGLE} Continue with Google</Button>
            <Button disabled={off} onClick={onGitHub}>{GITHUB} Continue with GitHub</Button>
          </div>
        </>
      )}
    </AccountCard>
  );
}
