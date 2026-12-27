import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Ban, Eye, FileQuestion, PenLine, RotateCcw, Send, Trash2 } from 'lucide-react';
import { Badge, Button, Card, Confirm, Dialog, EmptyState, Field, PageHeader, SidePanel, Skeleton, Stat, Table, Tabs, toast } from '../ui';
import { api } from '../utils/api.js';
import { kept } from '../utils/server.js';
import { dayAndTime, shortDate } from '../app/hiring.js';
import EmailFrame from '../email/EmailFrame.jsx';
import { PERSON_STATES, REASONS, countPeople, emails, isDone, people as count, stateOf } from '../email/emailModel.js';
import './time.css';
import '../email/email.css';

const SENT = 'queued,sending,sent,partial,failed,needs_review';
const FEW = 100;

/** Asks again every few seconds while something is being sent. */
function useWatch(load, busy) {
  useEffect(() => {
    if (!busy) return undefined;
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [load, busy]);
}

function toWhom({ firstPeople, total }) {
  const rest = total - firstPeople.length;
  return `To ${firstPeople.join(', ')}${rest > 0 ? ` and ${rest.toLocaleString('en-US')} more` : ''}`;
}

function SentList() {
  const [rows, setRows] = useState(() => kept(`/email/campaigns?status=${SENT}`)?.campaigns || null);
  const [failed, setFailed] = useState(null);
  const load = useCallback(() => api(`/email/campaigns?status=${SENT}`).then((r) => { setRows(r.campaigns); setFailed(null); }, (e) => setFailed(e.message)), []);
  useEffect(() => { load(); }, [load]);
  useWatch(load, rows?.some((r) => !isDone(r)));

  if (failed && !rows) return <EmptyState tone="bad" title="Your sent emails could not be loaded" action={<Button onClick={load}>Try again</Button>}>{failed}</EmptyState>;
  if (!rows) return <Skeleton label="Loading sent emails" />;
  if (!rows.length) return <EmptyState icon={Send} title="Nothing sent yet" action={<Button kind="primary" icon={PenLine} to="/dashboard/email?draft=new">New email</Button>}>When you send emails, you see here who got them and who did not.</EmptyState>;
  return (
    <Table
      caption="Sent emails, newest first" rows={rows} getKey={(c) => c._id}
      columns={[
        { key: 'subject', label: 'Email', render: (c) => <span className="time-row-text"><span><Link className="ui-link" to={`/dashboard/sent?email=${c._id}`}>{c.subject || c.name || 'No subject'}</Link>{c.parentCampaignId && ' (sent again)'}</span><span className="time-under">{toWhom(c)}</span></span> },
        { key: 'state', label: 'Status', tight: true, render: (c) => { const s = stateOf(c); return <Badge tone={s.tone}>{s.label}</Badge>; } },
        { key: 'sent', label: 'Sent', number: true, phone: false, render: (c) => `${c.sent.toLocaleString('en-US')} of ${c.total.toLocaleString('en-US')}` },
        { key: 'when', label: 'When', tight: true, phone: false, render: (c) => dayAndTime(c.startedAt || c.createdAt) },
      ]}
    />
  );
}

function Stopped({ rows, setRows }) {
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState(null);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const add = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { suppression } = await api('/email/suppressions', { method: 'POST', body: { email: email.trim() } });
      setRows((all) => [suppression, ...all.filter((r) => r.email !== suppression.email)]);
      toast(`${suppression.email} gets no more emails.`);
      setAdding(false);
      setEmail('');
    } catch (err) { setError(err.message); }
    setBusy(false);
  };
  const open = <Button icon={Ban} onClick={() => { setError(null); setAdding(true); }}>Add a person</Button>;
  return (
    <div className="ui-stack">
      {rows.length ? (
        <>
          <div className="em-notice em-notice-quiet"><span>These people are skipped whenever you send. Everybody who uses the unsubscribe link in an email is added here.</span>{open}</div>
          <Table
            caption="People who get no emails" rows={rows} getKey={(r) => r.email}
            columns={[
              { key: 'email', label: 'Person', render: (r) => r.email },
              { key: 'why', label: 'Why', tight: true, render: (r) => REASONS[r.reason] || r.reason },
              { key: 'since', label: 'Since', tight: true, phone: false, render: (r) => shortDate(r.createdAt) },
              { key: 'actions', label: 'Actions', hideLabel: true, tight: true, render: (r) => r.reason === 'manual' && <span className="ui-row"><Button kind="quiet" icon={Trash2} iconOnly label={`Remove ${r.email}`} onClick={() => setRemoving(r)} /></span> },
            ]}
          />
        </>
      ) : <EmptyState icon={Ban} title="Nobody is on this list" action={open}>Each email has an unsubscribe link. People who use it are listed here and skipped from then on.</EmptyState>}
      {adding && (
        <Dialog title="Who should get no more emails?" onClose={() => setAdding(false)} busy={busy} error={error}>
          <form className="ui-stack" onSubmit={add}>
            <Field label="Email address" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} data-autofocus />
            <div className="ui-dialog-actions"><Button onClick={() => setAdding(false)} disabled={busy}>Cancel</Button><Button type="submit" kind="primary" busy={busy}>Add person</Button></div>
          </form>
        </Dialog>
      )}
      {removing && (
        <Confirm
          title="Email this person again?" action="Remove from the list" kind="primary" onClose={() => setRemoving(null)}
          run={async () => { await api(`/email/suppressions/${encodeURIComponent(removing.email)}`, { method: 'DELETE' }); setRows((all) => all.filter((r) => r !== removing)); toast(`${removing.email} can get emails again.`); }}
        >
          <p><strong>{removing.email}</strong> gets your emails again when you choose them.</p>
        </Confirm>
      )}
    </div>
  );
}

function Again({ id, failed, unclear, onDone, onClose }) {
  const [also, setAlso] = useState(!failed.length);
  const chosen = also ? [...failed, ...unclear] : failed;
  const [requestId] = useState(() => crypto.randomUUID());
  return (
    <Confirm
      title={`Send again to ${count(chosen.length)}?`} action={`Send ${emails(chosen.length)}`} kind="primary" onClose={onClose}
      run={async () => {
        const { campaignId } = await api(`/email/campaigns/${id}/retry`, { method: 'POST', body: { recipientIds: chosen.map((r) => r._id), includeUnknown: also, requestId } });
        toast(`Sending ${emails(chosen.length)} again.`);
        onDone(campaignId);
      }}
    >
      <p>They get the same email. People who already got it are not emailed again.</p>
      <p>{chosen.slice(0, 5).map((r) => r.email).join(', ')}{chosen.length > 5 && ` and ${chosen.length - 5} more`}</p>
      {unclear.length > 0 && (failed.length > 0
        ? <label className="ui-row"><input type="checkbox" checked={also} onChange={(e) => setAlso(e.target.checked)} /> Also the {unclear.length} unclear {unclear.length === 1 ? 'one, who' : 'ones, who'} may get it twice</label>
        : <p>The mail server did not confirm these, so some people may get the email twice. Look in your mailbox first if you can.</p>)}
    </Confirm>
  );
}

function OneEmail({ campaignId, person, onClose }) {
  const [state, setState] = useState(null);
  useEffect(() => { api(`/email/campaigns/${campaignId}/recipients/${person._id}`).then(setState, (e) => setState({ failed: e.message })); }, [campaignId, person]);
  return (
    <SidePanel title={person.name || person.email} onClose={onClose}>
      {!state && <Skeleton label="Loading the email" />}
      {state?.failed && <p role="alert">{state.failed}</p>}
      {state?.email && <EmailFrame email={state.email} />}
    </SidePanel>
  );
}

/** One mailing: what happened for each person, and sending again to those who did not get it. */
function SentOne({ id }) {
  const [, setParams] = useSearchParams();
  const [state, setState] = useState(null);
  const [failed, setFailed] = useState(null);
  const [show, setShow] = useState('all');
  const [all, setAll] = useState(false);
  const [dialog, setDialog] = useState(null);
  const load = useCallback(() => api(`/email/campaigns/${id}`).then((r) => { setState(r); setFailed(null); }, setFailed), [id]);
  useEffect(() => { load(); }, [load]);
  const campaign = state?.campaign;
  useWatch(load, campaign && ['queued', 'sending'].includes(campaign.status));

  const back = <Button kind="quiet" to="/dashboard/sent">All sent emails</Button>;
  if (!campaign && [400, 404].includes(failed?.status)) return <EmptyState level={1} icon={FileQuestion} title="This email does not exist" action={<Button to="/dashboard/sent">All sent emails</Button>}>It may belong to another account.</EmptyState>;
  if (!campaign && failed) return <EmptyState level={1} tone="bad" title="The email could not be loaded" action={<Button onClick={load}>Try again</Button>}>{failed.message}</EmptyState>;
  if (!campaign) return <div className="ui-stack"><PageHeader title="Sent email" description="Loading…" actions={back} /><Skeleton label="Loading the email" lines={6} /></div>;

  const { recipients } = campaign;
  const counts = countPeople(recipients);
  const status = stateOf({ status: campaign.status, ...counts });
  const done = isDone(campaign);
  const again = new Map(state.retries.flatMap((r) => r.people.map((p) => [p.toLowerCase(), r])));
  const open = done ? recipients.filter((r) => !again.has(r.email.toLowerCase())) : [];
  const notSent = open.filter((r) => ['failed', 'waiting'].includes(PERSON_STATES[r.status].group));
  const unclear = open.filter((r) => r.status === 'unknown');
  const group = (r) => (done && PERSON_STATES[r.status].group === 'waiting' ? 'failed' : PERSON_STATES[r.status].group);
  const tabs = [['all', 'All'], ['sent', 'Sent'], ['failed', 'Not sent'], ['unclear', 'Unclear'], ['skipped', 'Skipped'], ['waiting', 'Waiting']]
    .map(([key, label]) => ({ key, label, rows: key === 'all' ? recipients : recipients.filter((r) => group(r) === key) }))
    .filter((t) => t.key === 'all' || t.rows.length);
  const subject = campaign.snapshot?.subject || campaign.draftId?.subject || campaign.name || 'No subject';

  const table = (rows) => (
    <div className="ui-stack">
      <Table
        caption="People and delivery" rows={all ? rows : rows.slice(0, FEW)} getKey={(r) => r._id}
        columns={[
          {
            key: 'person', label: 'Person',
            render: (r) => {
              const retry = again.get(r.email.toLowerCase());
              const why = r.error || (r.status === 'suppressed' && 'Asked not to be emailed') || (group(r) === 'failed' && 'Sending stopped before this person.');
              return (
                <span className="time-row-text">
                  <span>{r.email}</span>
                  {r.name && <span className="time-under">{r.name}</span>}
                  {why && <span className="time-under">{why}</span>}
                  {retry && <span className="time-under"><Link className="ui-link" to={`/dashboard/sent?email=${retry._id}`}>Sent again {dayAndTime(retry.createdAt)}</Link></span>}
                </span>
              );
            },
          },
          { key: 'state', label: 'Status', tight: true, render: (r) => { const s = PERSON_STATES[group(r) === 'failed' ? 'failed' : r.status]; return <Badge tone={s.tone}>{s.label}</Badge>; } },
          { key: 'when', label: 'When', tight: true, phone: false, render: (r) => (r.sentAt ? dayAndTime(r.sentAt) : '–') },
          { key: 'view', label: 'View', hideLabel: true, tight: true, render: (r) => r.status !== 'suppressed' && <span className="ui-row"><Button kind="quiet" icon={Eye} iconOnly label={`Show the email to ${r.email}`} onClick={() => setDialog({ view: r })} /></span> },
        ]}
      />
      {!all && rows.length > FEW && <div><Button onClick={() => setAll(true)}>Show all {rows.length.toLocaleString('en-US')}</Button></div>}
    </div>
  );

  return (
    <div className="ui-stack">
      <PageHeader
        title={subject}
        description={<><span role="status"><Badge tone={status.tone}>{status.label}</Badge></span> <span>From {campaign.snapshot?.senderEmail || 'your default sender'}, {dayAndTime(campaign.startedAt || campaign.createdAt)}</span></>}
        actions={<>{back}{campaign.draftId?._id && <Button icon={PenLine} to={`/dashboard/email?draft=${campaign.draftId._id}`}>Use this message again</Button>}</>}
      />
      {campaign.status === 'queued' && <div className="em-notice em-notice-quiet"><span>Sending starts within half a minute. You can leave this page.</span></div>}
      {done && campaign.lastError && <div role="alert" className="em-notice em-notice-bad"><span>Sending stopped: {campaign.lastError}</span></div>}
      {notSent.length + unclear.length > 0 && (
        <div className={`em-notice ${notSent.length ? 'em-notice-bad' : ''}`}>
          <span>{notSent.length > 0 && <strong>{count(notSent.length)} did not get this email. </strong>}{unclear.length > 0 && `For ${count(unclear.length)} the mail server did not say whether it arrived.`}</span>
          <Button icon={RotateCcw} onClick={() => setDialog({ again: true })}>Send again</Button>
        </div>
      )}
      <Card>
        <div className="time-stats">
          <Stat label="Sent" value={counts.sent} note={`of ${count(counts.total)}`} />
          {tabs.filter((t) => !['all', 'sent'].includes(t.key)).map((t) => <Stat key={t.key} label={t.label} value={t.rows.length} />)}
        </div>
      </Card>
      <Tabs label="Show" value={show} onChange={(key) => { setShow(key); setAll(false); }} tabs={tabs.map((t) => ({ id: t.key, label: `${t.label} (${t.rows.length})`, content: table(t.rows) }))} />
      {dialog?.view && <OneEmail campaignId={id} person={dialog.view} onClose={() => setDialog(null)} />}
      {dialog?.again && <Again id={id} failed={notSent} unclear={unclear} onDone={(next) => setParams({ email: next })} onClose={() => setDialog(null)} />}
    </div>
  );
}

/** What was sent, and who gets nothing any more. ?email= opens one mailing. */
export default function SentPage() {
  const [params, setParams] = useSearchParams();
  const [stopped, setStopped] = useState(() => kept('/email/suppressions')?.suppressions || null);
  const id = params.get('email');
  useEffect(() => { if (!id) api('/email/suppressions').then((r) => setStopped(r.suppressions), (e) => setStopped({ failed: e.message })); }, [id]);
  if (id) return <SentOne key={id} id={id} />;
  return (
    <div className="ui-stack">
      <PageHeader title="Sent" description="What happened to each email you sent." />
      <Tabs
        label="Show" value={params.get('show') === 'stopped' ? 'stopped' : 'emails'} onChange={(key) => setParams(key === 'stopped' ? { show: key } : {}, { replace: true })}
        tabs={[
          { id: 'emails', label: 'Emails', content: <SentList /> },
          {
            id: 'stopped', label: `Do not email${Array.isArray(stopped) ? ` (${stopped.length})` : ''}`,
            content: Array.isArray(stopped) ? <Stopped rows={stopped} setRows={setStopped} /> : stopped ? <EmptyState tone="bad" title="The list could not be loaded">{stopped.failed}</EmptyState> : <Skeleton label="Loading the list" />,
          },
        ]}
      />
    </div>
  );
}
