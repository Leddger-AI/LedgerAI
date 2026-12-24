import { useState } from 'react';
import { MailPlus } from 'lucide-react';
import { Badge, Button, Dialog, EmptyState, Field, toast } from '../ui';
import { api } from '../utils/api.js';
import './email.css';

const PLAIN = { smtpHost: 'smtp.gmail.com', smtpPort: '587', appPassword: '' };
const GOOGLE = { clientId: '', clientSecret: '', refreshToken: '' };

/** Asks for what the server can really send with: an app password, or Google's own API where mail ports are blocked. */
function AddSender({ appPasswords, onDone, onClose }) {
  const [form, setForm] = useState({ email: '', ...(appPasswords ? PLAIN : GOOGLE) });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const add = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { account } = await api('/email/accounts', { method: 'POST', body: { ...form, email: form.email.trim(), ...(appPasswords ? { smtpPort: Number(form.smtpPort), authMethod: 'app_password' } : { authMethod: 'oauth2' }) } });
      toast(`${account.email} was added.`);
      onDone(account);
    } catch (err) { setError(err.message); setBusy(false); }
  };
  return (
    <Dialog title="Add a sender" onClose={onClose} busy={busy} error={error}>
      <form className="ui-stack" onSubmit={add}>
        <Field label="Email address" type="email" required autoComplete="email" value={form.email} onChange={set('email')} data-autofocus />
        {appPasswords ? (<><Field
          label="App password" type="password" required autoComplete="off" value={form.appPassword} onChange={set('appPassword')}
          hint="Not your normal password. Google makes one for you at myaccount.google.com/apppasswords. It is stored encrypted."
        />
        <details>
          <summary>Not a Gmail address</summary>
          <div className="ui-stack" style={{ paddingTop: 'var(--space-3)' }}>
            <Field label="Mail server" required value={form.smtpHost} onChange={set('smtpHost')} />
            <Field label="Port" required inputMode="numeric" pattern="[0-9]+" value={form.smtpPort} onChange={set('smtpPort')} hint="587 or 465 for most servers." />
          </div>
        </details></>) : (
          <>
            <p className="ui-note">This server sends Gmail through Google itself, so an app password does not work here. You need a client of your own Google Cloud project, and a refresh token with the permission gmail.send. <a className="ui-link" href="https://developers.google.com/oauthplayground" target="_blank" rel="noreferrer">Google&apos;s OAuth Playground</a> makes the token.</p>
            <Field label="Client ID" required autoComplete="off" value={form.clientId} onChange={set('clientId')} />
            <Field label="Client secret" type="password" required autoComplete="off" value={form.clientSecret} onChange={set('clientSecret')} />
            <Field label="Refresh token" type="password" required autoComplete="off" value={form.refreshToken} onChange={set('refreshToken')} hint="The secret and the token are stored encrypted." />
          </>
        )}
        <div className="ui-dialog-actions">
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" kind="primary" busy={busy}>Add sender</Button>
        </div>
      </form>
    </Dialog>
  );
}

/** Whose address the emails come from. */
export default function SenderStep({ accounts, appPasswords, chosen, onChoose, onAdded }) {
  const [adding, setAdding] = useState(false);
  const add = <Button kind={accounts.length ? 'secondary' : 'primary'} icon={MailPlus} onClick={() => setAdding(true)}>Add a sender</Button>;
  return (
    <div className="ui-stack">
      {accounts.length ? (
        <fieldset className="em-choices">
          <legend>Who are the emails from?</legend>
          {accounts.map((a) => (
            <label key={a.id} className="em-choice">
              <input type="radio" name="sender" checked={a.id === chosen?.id} onChange={() => onChoose(a.id)} />
              <span><strong>{a.email}</strong>{!a.canSend ? <span className="ui-note ui-note-bad">Uses an app password, which this server cannot send with.</span> : a.label && <span className="ui-note">{a.label}</span>}</span>
              {a.isDefault && <Badge>Default</Badge>}
            </label>
          ))}
        </fieldset>
      ) : (
        <EmptyState icon={MailPlus} title="First, connect the address you send from" action={add}>
          Emails go out from your own mailbox, and answers come back to it.
        </EmptyState>
      )}
      {accounts.length > 0 && <div className="ui-row">{add}<Button kind="quiet" to="/dashboard/settings/email">Manage senders in Settings</Button></div>}
      {adding && <AddSender appPasswords={appPasswords} onDone={(account) => { setAdding(false); onAdded(account); }} onClose={() => setAdding(false)} />}
    </div>
  );
}
