import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarClock, PenLine } from 'lucide-react';
import { Button, Confirm, Dialog, EmptyState, Field, PageHeader, Skeleton, toast } from '../ui';
import { api, timeZone } from '../utils/api.js';
import { kept } from '../utils/server.js';
import { local } from '../app/localTime.js';
import { dayKey } from '../app/meetingTime.js';
import { dayAndTime } from '../app/hiring.js';
import { emails, people as count } from '../email/emailModel.js';
import './time.css';
import '../email/email.css';

const going = (c) => c.total - c.skipped;
const nameOf = (c) => c.subject || c.name || 'No subject';
const clock = (time) => new Date(time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
function dayName(time) {
  const [day, now] = [new Date(time), new Date()];
  const text = day.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long', ...(day.getFullYear() !== now.getFullYear() && { year: 'numeric' }) });
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return dayKey(day) === dayKey(now) ? `Today, ${text}` : dayKey(day) === dayKey(tomorrow) ? `Tomorrow, ${text}` : text;
}

function MoveDialog({ item, onDone, onClose }) {
  const [at, setAt] = useState(() => local(new Date(item.scheduledAt)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const save = async (e) => {
    e.preventDefault();
    const time = new Date(at);
    if (Number.isNaN(time.getTime())) { setError('Choose a date and a time.'); return; }
    if (time <= new Date()) { setError('That time has passed. Choose a later one.'); return; }
    setBusy(true);
    setError(null);
    try {
      const { scheduledAt } = await api(`/email/schedule/${item._id}`, { method: 'PUT', body: { scheduledAt: time.toISOString() } });
      toast(`${nameOf(item)} is now sent ${dayAndTime(scheduledAt)}.`);
      onDone(scheduledAt);
    } catch (err) { setError(err.message); setBusy(false); }
  };
  return (
    <Dialog title={`When should “${nameOf(item)}” go out?`} onClose={onClose} busy={busy} error={error}>
      <form className="ui-stack" onSubmit={save} noValidate>
        <Field label="Date and time" type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} hint={`Time zone: ${timeZone().replace(/_/g, ' ')}`} data-autofocus />
        <div className="ui-dialog-actions"><Button onClick={onClose} disabled={busy}>Cancel</Button><Button type="submit" kind="primary" busy={busy}>Save</Button></div>
      </form>
    </Dialog>
  );
}

/** What goes out later, by day. */
export default function ScheduledPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState(() => kept('/email/scheduled')?.campaigns || null);
  const [failed, setFailed] = useState(null);
  const [dialog, setDialog] = useState(null);
  const load = useCallback(() => api('/email/scheduled').then((r) => { setItems(r.campaigns); setFailed(null); }, (e) => setFailed(e.message)), []);
  useEffect(() => {
    load();
    const t = setInterval(load, 30_000); // what was sent meanwhile goes from the list
    return () => clearInterval(t);
  }, [load]);

  const write = <Button kind="primary" icon={PenLine} to="/dashboard/email?draft=new">New email</Button>;
  const close = () => setDialog(null);
  const remove = (item) => setItems((all) => all.filter((c) => c._id !== item._id));
  let content;
  if (failed && !items) content = <EmptyState tone="bad" title="Your scheduled emails could not be loaded" action={<Button onClick={load}>Try again</Button>}>{failed}</EmptyState>;
  else if (!items) content = <Skeleton label="Loading scheduled emails" />;
  else if (!items.length) content = <EmptyState icon={CalendarClock} title="Nothing is scheduled" action={write}>In the last step of an email you can choose the date and time at which it is sent.</EmptyState>;
  else {
    const days = Map.groupBy ? Map.groupBy(items, (c) => dayKey(new Date(c.scheduledAt))) : items.reduce((map, c) => { const k = dayKey(new Date(c.scheduledAt)); return map.set(k, [...(map.get(k) || []), c]); }, new Map());
    content = (
      <div className="em-days">
        {[...days].map(([day, list]) => (
          <section key={day} className="em-day" aria-labelledby={`day-${day}`}>
            <h2 id={`day-${day}`} className="em-title">{dayName(list[0].scheduledAt)}</h2>
            <ul className="em-plan">
              {list.map((c) => (
                <li key={c._id}>
                  <time dateTime={c.scheduledAt}>{clock(c.scheduledAt)}</time>
                  <span className="time-row-text"><strong>{nameOf(c)}</strong><span>{count(going(c))}{c.senderEmail && `, from ${c.senderEmail}`}</span></span>
                  {new Date(c.scheduledAt) <= new Date() ? <span className="ui-note">Starting…</span> : (
                    <span className="ui-row">
                      <Button kind="quiet" aria-label={`Change the time of ${nameOf(c)}`} onClick={() => setDialog({ move: c })}>Change time</Button>
                      <Button kind="quiet" aria-label={`Edit ${nameOf(c)}`} onClick={() => setDialog({ edit: c })}>Edit</Button>
                      <Button kind="quiet" aria-label={`Cancel ${nameOf(c)}`} onClick={() => setDialog({ cancel: c })}>Cancel</Button>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    );
  }
  return (
    <div className="ui-stack">
      <PageHeader title="Scheduled emails" description={items?.length ? `${emails(items.reduce((sum, c) => sum + going(c), 0))} waiting. Times are in ${timeZone().replace(/_/g, ' ')}.` : 'Emails that go out later.'} actions={items?.length > 0 && write} />
      {content}
      {dialog?.move && <MoveDialog item={dialog.move} onClose={close} onDone={(scheduledAt) => { setItems((all) => all.map((c) => (c === dialog.move ? { ...c, scheduledAt } : c)).sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt))); close(); }} />}
      {dialog?.edit && (
        <Confirm
          title={`Edit “${nameOf(dialog.edit)}”?`} action="Edit" kind="primary" onClose={close}
          run={async () => { const { draftId } = await api(`/email/schedule/${dialog.edit._id}/edit`, { method: 'POST' }); navigate(`/dashboard/email?draft=${draftId}&people=${dialog.edit._id}&step=message`); }}
        >
          <p>It is taken off the schedule while you edit. The message and the {count(going(dialog.edit))} stay chosen, and nothing is sent until you schedule it again.</p>
        </Confirm>
      )}
      {dialog?.cancel && (
        <Confirm
          title={`Do not send “${nameOf(dialog.cancel)}”?`} action="Do not send" keep="Keep it scheduled" onClose={close}
          run={async () => { await api(`/email/schedule/${dialog.cancel._id}`, { method: 'DELETE' }); remove(dialog.cancel); toast('Cancelled. Nobody gets this email.'); }}
        >
          <p>{count(going(dialog.cancel))} will not get this email. The message stays under Emails.</p>
        </Confirm>
      )}
    </div>
  );
}
