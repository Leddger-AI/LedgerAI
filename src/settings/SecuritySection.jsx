import { useCallback, useEffect, useState } from 'react';
import { Download, LogOut } from 'lucide-react';
import PasswordField from '../account/PasswordField.jsx';
import { writeTimer } from '../app/timer.js';
import { changePassword, getUserIdentities, linkProvider, signOut, unlinkProvider } from '../supabaseAuth';
import { api, saveFile } from '../utils/api.js';
import { saveKey } from '../utils/geminiKey.js';
import { PASSWORD_LENGTH, signInProblem } from '../utils/signInProblem.js';
import { Badge, Button, Card, Confirm, Dialog, GitHub, Google, toast } from '../ui';
import ExampleData from '../components/ExampleData.jsx';
import DeleteDialog from './DeleteDialog.jsx';

const NAMES = { google: 'Google', github: 'GitHub' };
const LOGOS = { google: Google, github: GitHub };
const day = (time) => new Date(time).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });

function PasswordDialog({ isNew, onDone, onClose }) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const save = async (e) => {
    e.preventDefault();
    if (password.length < PASSWORD_LENGTH) { setError(`Use at least ${PASSWORD_LENGTH} characters.`); return; }
    setBusy(true);
    setError(null);
    try { await changePassword(password); onDone(); } catch (err) { setError(signInProblem(err)); setBusy(false); }
  };
  return (
    <Dialog title={isNew ? 'Set a password' : 'Change your password'} onClose={onClose} busy={busy} error={error}>
      <form className="ui-stack" onSubmit={save} noValidate>
        <PasswordField label="New password" autoComplete="new-password" value={password} onChange={(e) => { setPassword(e.target.value); setError(null); }} hint={`At least ${PASSWORD_LENGTH} characters. A few words in a row are easy to remember.`} data-autofocus />
        <div className="ui-dialog-actions"><Button onClick={onClose} disabled={busy}>Cancel</Button><Button type="submit" kind="primary" busy={busy}>Save password</Button></div>
      </form>
    </Dialog>
  );
}

/** Password, Google and GitHub: which of them open this account. */
function WaysIn() {
  const [ways, setWays] = useState(null);
  const [busy, setBusy] = useState(null);
  const [open, setOpen] = useState(null); // 'password' or the identity to remove
  const load = useCallback(() => getUserIdentities().then(setWays, () => setWays([])), []);
  useEffect(() => { load(); }, [load]);
  const has = (provider) => ways?.find((way) => way.provider === provider);
  const only = ways?.length === 1;
  const add = async (provider) => {
    setBusy(provider);
    try { await linkProvider(provider); } catch (error) {
      toast(error.code === 'manual_linking_disabled' ? `Adding ${NAMES[provider]} is turned off on this site.` : signInProblem(error, NAMES[provider]), { tone: 'bad' });
      setBusy(null);
    }
  };
  const row = (provider, name, control) => {
    const way = has(provider);
    const Logo = LOGOS[provider];
    return (
      <div className="set-row" key={provider}>
        <div>
          <span className="set-name">{Logo && <Logo size={20} />}<strong>{name}</strong>{way && <Badge tone="good">On</Badge>}</span>
          <p className="ui-note">{!ways ? 'Checking…' : way
            ? [way.identity_data?.email, way.last_sign_in_at && `Last used ${day(way.last_sign_in_at)}`, only && 'Your only way to sign in, so it stays'].filter(Boolean).join('. ')
            : 'Not used for this account.'}</p>
        </div>
        {ways && control(way)}
      </div>
    );
  };
  return (
    <Card title="Ways to sign in" className="set-card">
      <div className="ui-stack" style={{ gap: 'var(--space-4)' }}>
        {row('email', 'Password', (way) => <Button onClick={() => setOpen('password')}>{way ? 'Change password' : 'Set a password'}</Button>)}
        {Object.entries(NAMES).map(([provider, name]) => row(provider, name, (way) => (way
          ? <Button disabled={only} aria-label={`Remove ${name}`} onClick={() => setOpen(way)}>Remove</Button>
          : <Button busy={busy === provider} aria-label={`Add ${name}`} onClick={() => add(provider)}>Add</Button>)))}
      </div>
      {open === 'password' && <PasswordDialog isNew={!has('email')} onClose={() => setOpen(null)} onDone={() => { setOpen(null); toast('Your password was saved.'); load(); }} />}
      {open?.provider && (
        <Confirm
          title={`Remove ${NAMES[open.provider]}?`} action="Remove" kind="primary" onClose={() => setOpen(null)}
          run={async () => { const { error } = await unlinkProvider(open); if (error) throw new Error(signInProblem({ message: error })); toast(`${NAMES[open.provider]} was removed.`); load(); }}
        >
          <p className="set-text">You can no longer sign in to this account with {NAMES[open.provider]}. The other ways stay.</p>
        </Confirm>
      )}
    </Card>
  );
}

export default function SecuritySection({ user, onLogout, onMeetingsChanged }) {
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(null);
  const saveCopy = async () => {
    setBusy(true);
    try {
      const copy = await api('/user/export');
      saveFile(new Blob([JSON.stringify(copy, null, 2)], { type: 'application/json' }), `ledgerai-my-data-${new Date().toISOString().slice(0, 10)}.json`);
      if (copy.missing) toast(`Your copy was saved, but these parts are missing: ${copy.missing.join(', ')}. Try again in a minute.`, { tone: 'bad' });
      else toast('Your copy was saved. It holds everything except passwords, access keys and the resumes in private applications.');
    } catch (error) { toast(error.message, { tone: 'bad' }); } finally { setBusy(false); }
  };
  const everywhere = async () => {
    try { await signOut('global'); } catch (error) { throw new Error(signInProblem(error), { cause: error }); }
    onLogout();
  };
  // What this browser kept for the person. A recruiter's portal keys stay: they may belong to another account.
  const forget = () => { saveKey(''); writeTimer(user.id, null); };
  const copy = <Button icon={Download} busy={busy} onClick={saveCopy}>Download a copy</Button>;

  return (
    <>
      <WaysIn />
      <Card title="Sign out" className="set-card">
        <div className="set-row">
          <div><strong>On this device</strong><p className="ui-note">You are signed in as {user?.email}. Nothing is deleted.</p></div>
          <Button icon={LogOut} onClick={onLogout}>Sign out</Button>
        </div>
        <div className="set-row">
          <div><strong>On all your devices</strong><p className="ui-note">For a lost phone or a shared computer. It can take up to an hour until the others notice.</p></div>
          <Button onClick={() => setOpen('everywhere')}>Sign out everywhere</Button>
        </div>
      </Card>
      <Card title="Your data" className="set-card">
        <div className="set-row">
          <div><strong>Download a copy</strong><p className="ui-note">Everything LedgerAI keeps about you in one JSON file: meetings, projects, forms, answers, candidates, emails, documents and settings. Do this before you delete anything.</p></div>
          {copy}
        </div>
      </Card>
      <Card title="Example data" className="set-card"><ExampleData onChanged={onMeetingsChanged} /></Card>
      <Card title="Delete" className="set-card set-bad">
        <div className="set-row">
          <div><strong>Delete my data, keep my account</strong><p className="ui-note">Start again with an empty workspace. You can still sign in.</p></div>
          <Button onClick={() => setOpen('data')}>Delete my data…</Button>
        </div>
        <div className="set-row">
          <div><strong>Delete my account</strong><p className="ui-note">Your data and your sign-in are deleted. You cannot come back to this account.</p></div>
          <Button kind="danger" onClick={() => setOpen('account')}>Delete my account…</Button>
        </div>
      </Card>

      {open === 'everywhere' && (
        <Confirm title="Sign out on all your devices?" action="Sign out everywhere" kind="primary" run={everywhere} onClose={() => setOpen(null)}>
          <p className="set-text">This device too. You sign in again wherever you want to go on.</p>
        </Confirm>
      )}
      {open === 'data' && (
        <DeleteDialog
          title="Delete my data" action="Delete my data" path="/user/data" kind="delete_data" email={user.email} onClose={() => setOpen(null)}
          done={{ title: 'Your data was deleted', text: 'Your account is still here, with an empty workspace.', action: 'Go to Today' }}
          onDeleted={() => { forget(); window.location.assign('/dashboard'); }}
        >
          <p className="set-text">This deletes all of it, and it cannot be undone:</p>
          <ul className="set-list">
            <li>Meetings, projects, hours, budgets and people of your team</li>
            <li>Forms with every answer, candidates, notes and interviews</li>
            <li>Emails, senders, planned emails, files, documents and settings</li>
            <li>Access to Google Calendar and Google Drive</li>
          </ul>
          <p className="set-text">Your sign-in stays.</p>
          <span>{copy}</span>
        </DeleteDialog>
      )}
      {open === 'account' && (
        <DeleteDialog
          title="Delete my account" action="Delete my account" path="/user/account" kind="delete_account" email={user.email} onClose={() => setOpen(null)}
          done={{ title: 'Your account was deleted', text: 'Your data and your sign-in are gone. Thank you for trying LedgerAI.', action: 'Close' }}
          onDeleted={() => { forget(); onLogout(); }}
        >
          <p className="set-text">Your sign-in is deleted, and all of your data with it: meetings, projects, forms with every answer, candidates, emails, files, documents and settings. This cannot be undone.</p>
          <p className="set-text">Forms you have shared stop working for the people who have the link.</p>
          <span>{copy}</span>
        </DeleteDialog>
      )}
    </>
  );
}
