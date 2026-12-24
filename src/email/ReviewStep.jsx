import { useCallback, useEffect, useState } from 'react';
import { CalendarClock, FlaskConical, Send } from 'lucide-react';
import { Badge, Button, Card, EmptyState, Field, Select, Skeleton, Table, toast } from '../ui';
import { api, timeZone } from '../utils/api.js';
import { inDays, local } from '../app/localTime.js';
import { dayAndTime } from '../app/hiring.js';
import EmailFrame from './EmailFrame.jsx';
import { SKIPPED, forServer } from './people.js';
import { REASONS, emails, people as count, wordsOf } from './emailModel.js';
import './email.css';

const FEW = 10;
const names = ({ people, count: n }) => `${people.join(', ')}${n > people.length ? ` and ${n - people.length} more` : ''}`;

function Skipped({ rows }) {
  const [all, setAll] = useState(false);
  return (
    <section className="ui-stack" aria-labelledby="em-skipped">
      <h2 id="em-skipped" className="em-title">Skipped: {rows.length}</h2>
      <Table
        caption="People who do not get this email" rows={all ? rows : rows.slice(0, FEW)} getKey={(r) => r.id}
        columns={[{ key: 'email', label: 'Person', render: (r) => r.email }, { key: 'why', label: 'Why', tight: true, render: (r) => <Badge>{r.why}</Badge> }]}
      />
      {!all && rows.length > FEW && <div><Button onClick={() => setAll(true)}>Show all {rows.length}</Button></div>}
    </section>
  );
}

/**
 * The real emails, made by the server with the code that sends them. Sending
 * needs the `review` value of what is on screen, so a change made since, even
 * in another tab, is refused and shown again.
 */
export default function ReviewStep({ accountId, checked, missing, goTo, store, onSent }) {
  const [state, setState] = useState({ loading: true });
  const [when, setWhen] = useState('now');
  const [at, setAt] = useState(() => local(inDays(1, 9)));
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const ready = !missing.length;

  const load = useCallback(async () => {
    setState({ loading: true });
    try {
      const draft = await store();
      const mailing = { draftId: draft._id, accountId, recipients: forServer(checked.people) };
      // One id per review: a second click, or a retry after a lost answer, cannot send twice.
      setState({ mailing, preview: await api('/email/preview', { method: 'POST', body: mailing }), requestId: crypto.randomUUID() });
    } catch (e) { setState({ failed: e.message }); }
  }, [store, accountId, checked]);
  useEffect(() => { if (ready) load(); }, [ready, load]);

  if (!ready) {
    return (
      <EmptyState title="Almost ready" action={<Button kind="primary" onClick={() => goTo(missing[0].step)}>{missing[0].action}</Button>}>
        {missing.map((m) => m.text).join(' ')}
      </EmptyState>
    );
  }
  if (state.failed) return <EmptyState tone="bad" title="The emails could not be prepared" action={<Button onClick={load}>Try again</Button>}>{state.failed}</EmptyState>;
  if (state.loading) return <Skeleton label="Preparing the emails" lines={8} />;

  const { mailing, preview, requestId } = state;
  const { willSend } = preview;
  // Rows that were never asked about (no address, twice, left out), and those the server skips.
  const skipped = [
    ...preview.skipped.map((s) => ({ id: s.email, email: s.email, why: REASONS[s.reason] || s.reason })),
    ...checked.people.filter((p) => p.skip && p.skip !== 'stopped').map((p) => ({ id: p.id, email: p.email || p.name || `Row ${p.id + 1}`, why: SKIPPED[p.skip] })),
  ];
  const later = when === 'later';
  const tooMany = !later && willSend > preview.leftToday;

  const test = async () => {
    setBusy('test');
    try {
      const { to } = await api('/email/test', { method: 'POST', body: { ...mailing, recipients: mailing.recipients.filter((r) => r.email === preview.emails[0].to) } });
      toast(`A test was sent to ${to}. Look in that mailbox.`);
    } catch (e) { toast(`The test was not sent. ${e.message}`, { tone: 'bad' }); }
    setBusy(null);
  };
  const send = async (e) => {
    e.preventDefault();
    const time = new Date(at);
    if (later && Number.isNaN(time.getTime())) { setError('Choose a date and a time.'); return; }
    if (later && time <= new Date()) { setError('That time has passed. Choose a later one, or send now.'); return; }
    setBusy('send');
    setError(null);
    try {
      const { campaignId } = await api(later ? '/email/schedule' : '/email/send', {
        method: 'POST', body: { ...mailing, review: preview.review, requestId, ...(later && { scheduledAt: time.toISOString() }) },
      });
      toast(later ? `${emails(willSend)} will be sent ${dayAndTime(time)}.` : `Sending ${emails(willSend)}.`);
      onSent(later ? null : campaignId);
    } catch (err) {
      setBusy(null);
      setError(err.message);
      if (err.status === 409) load();
    }
  };

  return (
    <div className="ui-stack">
      <Card>
        <dl className="em-answers">
          <div><dt>From</dt><dd><span>{preview.from}</span><Button kind="quiet" aria-label="Change the sender" onClick={() => goTo('sender')}>Change</Button></dd></div>
          <div><dt>Subject</dt><dd><span>{preview.subject}</span><Button kind="quiet" aria-label="Change the message" onClick={() => goTo('message')}>Change</Button></dd></div>
          <div>
            <dt>People</dt>
            <dd><span><strong>{count(willSend)} {willSend === 1 ? 'gets' : 'get'} this email.</strong> {skipped.length > 0 && `${skipped.length} skipped, listed below.`}</span><Button kind="quiet" aria-label="Change the people" onClick={() => goTo('people')}>Change</Button></dd>
          </div>
        </dl>
      </Card>
      {preview.missing.map((m) => (
        <div key={m.variable} role="alert" className="em-notice em-notice-bad"><span><strong>{wordsOf(m.variable)}</strong> is in your message, but nothing fills it.</span><Button onClick={() => goTo('people')}>Choose a column</Button></div>
      ))}
      {preview.blank.map((b) => (
        <div key={b.variable} className="em-notice"><span><strong>{wordsOf(b.variable)}</strong> is empty for {count(b.count)}, so their email has a gap there: {names(b)}.</span><Button onClick={() => goTo('people')}>Look at the list</Button></div>
      ))}
      {preview.emails.length > 0 && (
        <section className="ui-stack" aria-labelledby="em-first">
          <h2 id="em-first" className="em-title">{willSend > 3 ? `The first 3 of ${emails(willSend)}` : willSend === 1 ? 'The email' : `The ${emails(willSend)}`}, exactly as {willSend === 1 ? 'it is' : 'they are'} sent</h2>
          <ul className="em-emails">{preview.emails.map((email) => <li key={email.to}><EmailFrame email={email} /></li>)}</ul>
        </section>
      )}
      {skipped.length > 0 && <Skipped rows={skipped} />}
      {willSend === 0 ? <div className="em-notice"><span>Everybody on this list is skipped, so there is nothing to send.</span><Button onClick={() => goTo('people')}>Choose other people</Button></div> : preview.emails.length > 0 && (
        <Card title="Send">
          <form className="em-send" onSubmit={send} noValidate>
            <Select label="When" value={when} onChange={(e) => { setWhen(e.target.value); setError(null); }} options={[{ value: 'now', label: 'Now' }, { value: 'later', label: 'At a date and time' }]} />
            {later && <Field label="Date and time" type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} />}
            <Button type="submit" kind="primary" icon={later ? CalendarClock : Send} busy={busy === 'send'} disabled={tooMany || busy === 'test'}>{later ? 'Schedule' : 'Send'} {emails(willSend)}</Button>
            <Button icon={FlaskConical} busy={busy === 'test'} disabled={busy === 'send'} onClick={test}>Send a test to me</Button>
          </form>
          {tooMany && <p role="alert" className="ui-note ui-note-bad" style={{ marginTop: 'var(--space-3)' }}>You can send {preview.leftToday.toLocaleString('en-US')} more today. Schedule these for tomorrow, or choose fewer people.</p>}
          {error && <p role="alert" className="ui-note ui-note-bad" style={{ marginTop: 'var(--space-3)' }}>{error}</p>}
          <p className="ui-note" style={{ marginTop: 'var(--space-3)' }}>{later ? `Time zone: ${timeZone().replace(/_/g, ' ')}. Until then you can change the time, edit or cancel it under Scheduled emails.` : 'Emails that are sent cannot be called back.'} The test goes to {preview.from} only.</p>
        </Card>
      )}
    </div>
  );
}
