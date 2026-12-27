import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { requestPasswordReset, resendConfirmation } from '../supabaseAuth';
import { Button, Field, GitHub, Google } from '../ui';
import { fetchOpening } from '../app/signingIn.js';
import { wakeServer } from '../utils/server.js';
import { PASSWORD_LENGTH, signInProblem } from '../utils/signInProblem.js';
import AccountCard from './AccountCard.jsx';
import PasswordField from './PasswordField.jsx';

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
            <Button icon={Google} disabled={off} onClick={onGoogle}>Continue with Google</Button>
            <Button icon={GitHub} disabled={off} onClick={onGitHub}>Continue with GitHub</Button>
          </div>
        </>
      )}
    </AccountCard>
  );
}
