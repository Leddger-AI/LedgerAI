import { useEffect, useState } from 'react';
import { MailPlus, Send } from 'lucide-react';
import { ago } from '../utils/ago.js';
import { SenderDialog } from '../email/SenderStep.jsx';
import { api } from '../utils/api.js';
import { Badge, Button, Card, Confirm, EmptyState, Gmail, Google, Skeleton, toast } from '../ui';
import { useApi } from '../utils/useApi.js';

// What Google sent back, once: it is removed from the address straight away.
function takeAnswer() {
  const answer = new URLSearchParams(window.location.hash.slice(1));
  if (!answer.has('sender_grant')) return null;
  window.history.replaceState(window.history.state, '', window.location.pathname);
  return { code: answer.get('sender_grant'), state: answer.get('sender_state') };
}

function state({ canSend, checkedAt, checkError }) {
  if (!canSend) return ['bad', 'Cannot send', 'This server cannot send with an app password. Connect the address with Google instead.'];
  if (!checkedAt) return ['warn', 'Not tested', 'Send yourself a test email to see that it works.'];
  if (checkError) return ['bad', 'Does not work', `Tested ${ago(checkedAt)}. ${checkError}`];
  return ['good', 'Works', `Test email sent ${ago(checkedAt)}.`];
}

const HOW = (account) => (account.google ? 'Connected with Google' : account.authMethod === 'oauth2' ? 'Your own Google client' : `App password, ${account.smtpHost}`);

function Sender({ account, busy, onTest, onDefault, onEdit, onRemove }) {
  const [tone, word, text] = state(account);
  return (
    <div className="set-row">
      <div>
        <span className="set-name">{(account.google || /gmail/i.test(account.smtpHost)) && <Gmail size={20} />}<strong>{account.email}</strong><Badge tone={tone}>{word}</Badge>{account.isDefault && <Badge>Default</Badge>}</span>
        <p className="ui-note">{[account.label, HOW(account)].filter(Boolean).join(' · ')}</p>
        <p className={tone === 'bad' ? 'ui-note ui-note-bad' : 'ui-note'}>{text}</p>
      </div>
      <span className="ui-row">
        {account.canSend && <Button icon={Send} busy={busy === account.id} disabled={Boolean(busy) && busy !== account.id} aria-label={`Send a test email from ${account.email}`} onClick={onTest}>Send a test</Button>}
        {!account.isDefault && account.canSend && <Button kind="quiet" aria-label={`Make ${account.email} the default`} onClick={onDefault}>Make default</Button>}
        <Button kind="quiet" aria-label={`Change ${account.email}`} onClick={onEdit}>Change</Button>
        <Button kind="quiet" aria-label={`Remove ${account.email}`} onClick={onRemove}>Remove</Button>
      </span>
    </div>
  );
}

export default function EmailSection() {
  const { data, failed, reload } = useApi('/email/accounts');
  const [busy, setBusy] = useState(null);
  const [open, setOpen] = useState(null); // { add } or { edit: account } or { remove: account }
  const run = async (kind, work) => {
    setBusy(kind);
    try { await work(); } catch (error) { toast(error.message, { tone: 'bad' }); } finally { reload(); setBusy(null); }
  };

  useEffect(() => {
    const answer = takeAnswer();
    if (answer && !answer.code) toast('No address was connected. You can try again at any time.', { tone: 'bad' });
    if (answer?.code) {
      run('connect', async () => {
        const { email } = await api('/email/google/connect', { method: 'POST', body: answer });
        toast(`${email} is connected. Send a test email next.`);
      });
    }
    // Google's answer is there only when the page first opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const connect = async () => {
    setBusy('connect');
    try { window.location.href = (await api('/email/google/auth')).authUrl; } catch (error) { toast(error.message, { tone: 'bad' }); setBusy(null); }
  };
  const test = (account) => run(account.id, async () => {
    const { to } = await api(`/email/accounts/${account.id}/test`, { method: 'POST' });
    toast(`Test email sent. Look in the inbox of ${to}.`);
  });
  const makeDefault = (account, before) => run('default', async () => {
    await api(`/email/accounts/${account.id}/default`, { method: 'PUT' });
    toast(`${account.email} is now the default.`, before && { undo: () => makeDefault(before) });
  });

  if (failed && !data) return <EmptyState tone="bad" title="Your senders could not be loaded" action={<Button onClick={reload}>Try again</Button>}>{failed}</EmptyState>;
  if (!data) return <Skeleton label="Loading your senders" lines={6} />;
  const { accounts, appPasswords, google } = data;
  const byHand = <Button icon={google ? undefined : MailPlus} kind={google || accounts.length ? 'secondary' : 'primary'} onClick={() => setOpen({ add: true })}>{google ? (appPasswords ? 'Use an app password' : 'Use your own Google client') : 'Add a sender'}</Button>;
  const adding = (
    <span className="ui-row">
      {google && <Button kind={accounts.length ? 'secondary' : 'primary'} icon={Google} busy={busy === 'connect'} onClick={connect}>Connect with Google</Button>}
      {byHand}
    </span>
  );
  return (
    <>
      {accounts.length ? (
        <Card title={accounts.length === 1 ? 'Your sender' : 'Your senders'} className="set-card">
          {accounts.map((account) => (
            <Sender
              key={account.id} account={account} busy={busy} onTest={() => test(account)}
              onDefault={() => makeDefault(account, accounts.find((a) => a.isDefault))}
              onEdit={() => setOpen({ edit: account })} onRemove={() => setOpen({ remove: account })}
            />
          ))}
        </Card>
      ) : null}
      <Card title={accounts.length ? 'Add another address' : 'Connect the address you send from'} className="set-card">
        {!accounts.length && (
          <ol className="set-steps">
            <li><strong>Choose the address.</strong> {google ? 'With Google, you sign in there and allow sending. LedgerAI cannot read your emails.' : 'You need an app password, which your mail provider makes for you.'}</li>
            <li><strong>Send yourself a test.</strong> One email from the address to itself, so you know it works before others get one.</li>
            <li><strong>Write to people.</strong> Emails go out from your own mailbox, and answers come back to it.</li>
          </ol>
        )}
        {adding}
      </Card>
      {(open?.add || open?.edit) && <SenderDialog appPasswords={appPasswords} account={open.edit} onClose={() => setOpen(null)} onDone={() => { setOpen(null); reload(); }} />}
      {open?.remove && (
        <Confirm
          title={`Remove ${open.remove.email}?`} action="Remove sender" onClose={() => setOpen(null)}
          run={async () => { await api(`/email/accounts/${open.remove.id}`, { method: 'DELETE' }); toast(`${open.remove.email} was removed.`); reload(); }}
        >
          <p className="set-text">Its saved password or access key is deleted. Emails planned from this address will not be sent. Emails already sent stay in your list.</p>
        </Confirm>
      )}
    </>
  );
}
