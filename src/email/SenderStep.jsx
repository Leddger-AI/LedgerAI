import { useState } from 'react';
import { MailPlus } from 'lucide-react';
import { Badge, Button, Dialog, EmptyState, Field, toast } from '../ui';
import { api } from '../utils/api.js';
import './email.css';

const PLAIN = { smtpHost: 'smtp.gmail.com', smtpPort: '587', appPassword: '' };
const GOOGLE = { clientId: '', clientSecret: '', refreshToken: '' };

/**
 * Asks for what the server can really send with: an app password, or Google's own API where mail ports are blocked.
 * With `account`, changes that sender: empty secret fields keep what is saved.
 */
export function SenderDialog({ appPasswords, account, onDone, onClose }) {
  const plain = account ? account.authMethod === 'app_password' : appPasswords;
  const [form, setForm] = useState({
    email: account?.email || '', label: account?.label || '', ...(plain ? PLAIN : GOOGLE),
    ...(account && (plain ? { smtpHost: account.smtpHost, smtpPort: String(account.smtpPort) } : { clientId: account.clientId })),
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const field = (key) => ({ value: form[key], onChange: (e) => setForm({ ...form, [key]: e.target.value }) });
  const secret = (key) => ({ ...field(key), type: 'password', autoComplete: 'off', required: !account, placeholder: account ? 'Leave empty to keep it' : undefined });
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { email, ...rest } = form;
    const body = { ...rest, ...(plain && { smtpPort: Number(form.smtpPort) }) };
    // Only what was changed, so that a new label does not forget the last test.
    if (account) for (const key of Object.keys(body)) if (key !== 'label' && (!body[key] || body[key] === account[key])) delete body[key];
    try {
      const { account: saved } = account
        ? await api(`/email/accounts/${account.id}`, { method: 'PUT', body })
        : await api('/email/accounts', { method: 'POST', body: { ...body, email: email.trim(), authMethod: plain ? 'app_password' : 'oauth2' } });
      toast(account ? `${saved.email} was changed.` : `${saved.email} was added.`);
      onDone(saved);
    } catch (err) { setError(err.message); setBusy(false); }
  };
  return (
    <Dialog title={account ? `Change ${account.email}` : 'Add a sender'} onClose={onClose} busy={busy} error={error}>
      <form className="ui-stack" onSubmit={save}>
        {!account && <Field label="Email address" type="email" required autoComplete="email" {...field('email')} data-autofocus />}
        <Field label="Label" {...field('label')} maxLength={40} hint="Optional. Helps you tell your senders apart; nobody else sees it." />
        {account?.google ? null : plain ? (<><Field
          label="App password" {...secret('appPassword')}
          hint={<>Not your normal password. <a className="ui-link" href="https://myaccount.google.com/apppasswords" target="_blank" rel="noreferrer">Google makes one for you</a>. It is stored encrypted.</>}
        />
        <details>
          <summary>Not a Gmail address</summary>
          <div className="ui-stack" style={{ paddingTop: 'var(--space-3)' }}>
            <Field label="Mail server" required {...field('smtpHost')} />
            <Field label="Port" required inputMode="numeric" pattern="[0-9]+" {...field('smtpPort')} hint="587 or 465 for most servers." />
          </div>
        </details></>) : (
          <>
            <p className="ui-note">This server sends Gmail through Google itself, so an app password does not work here. You need a client of your own Google Cloud project, and a refresh token with the permission gmail.send. <a className="ui-link" href="https://developers.google.com/oauthplayground" target="_blank" rel="noreferrer">Google&apos;s OAuth Playground</a> makes the token.</p>
            <Field label="Client ID" required autoComplete="off" {...field('clientId')} />
            <Field label="Client secret" {...secret('clientSecret')} />
            <Field label="Refresh token" {...secret('refreshToken')} hint="The secret and the token are stored encrypted." />
          </>
        )}
        <div className="ui-dialog-actions">
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" kind="primary" busy={busy}>{account ? 'Save' : 'Add sender'}</Button>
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
      {adding && <SenderDialog appPasswords={appPasswords} onDone={(account) => { setAdding(false); onAdded(account); }} onClose={() => setAdding(false)} />}
    </div>
  );
}
