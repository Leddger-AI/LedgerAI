import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { changePassword } from '../supabaseAuth';
import { Button, toast } from '../ui';
import { PASSWORD_LENGTH, signInProblem } from '../utils/signInProblem.js';
import AccountCard from './AccountCard.jsx';
import PasswordField from './PasswordField.jsx';

/** Where the link in a "reset password" email ends. The link has already signed the person in. */
export default function NewPassword({ user, authReady }) {
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [problem, setProblem] = useState(null);
  const [busy, setBusy] = useState(false);
  if (!authReady) return null;
  if (!user) {
    return (
      <AccountCard title="Choose a new password" problem="This link has expired or was used before.">
        <Button kind="primary" to="/login?reset">Ask for a new link</Button>
      </AccountCard>
    );
  }
  const save = async (e) => {
    e.preventDefault();
    if (password.length < PASSWORD_LENGTH) { setProblem(`Use at least ${PASSWORD_LENGTH} characters.`); return; }
    setBusy(true);
    setProblem(null);
    try {
      await changePassword(password);
      toast('Your password was changed.');
      navigate('/dashboard', { replace: true });
    } catch (error) { setProblem(signInProblem(error)); setBusy(false); }
  };
  return (
    <AccountCard title="Choose a new password" text={`For ${user.email}.`} problem={problem}>
      <form onSubmit={save} noValidate>
        <input type="email" hidden readOnly autoComplete="username" value={user.email} />
        <PasswordField label="New password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} hint={`At least ${PASSWORD_LENGTH} characters. A few words in a row are easy to remember.`} autoFocus />
        <Button type="submit" kind="primary" busy={busy}>Save password</Button>
      </form>
    </AccountCard>
  );
}
