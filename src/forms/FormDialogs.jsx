import { useEffect, useState } from 'react';
import { ExternalLink, Link2 } from 'lucide-react';
import { Button, Dialog, Field, Select, toast } from '../ui';
import { api, timeZone } from '../utils/api.js';
import { dayKey } from '../app/meetingTime.js';
import { problemsOf, readForm } from './formModel.js';
import { answersText, copyLink, datesOf, linkOf, moment, stateOf } from './formState.js';
import './forms.css';

const pad = (n) => String(n).padStart(2, '0');
/** A date as a datetime-local field writes it, in the time zone of this device. */
const local = (date) => `${dayKey(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
const inDays = (days, hours, minutes = 0) => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days, hours, minutes); };

/** Opens a form now or later, opens an ended one again, or moves the end of a live one. */
export function PublishDialog({ form, onDone, onClose }) {
  const live = stateOf(form) === 'live';
  const [open, setOpen] = useState('now');
  const [from, setFrom] = useState(() => local(inDays(1, 9)));
  const [until, setUntil] = useState(() => local(live ? new Date(form.expiresAt) : inDays(7, 23, 59)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [published, setPublished] = useState(null);
  const problems = live ? [] : problemsOf(readForm(form).blocks);
  const later = open === 'later';

  const publish = async (e) => {
    e.preventDefault();
    const [starts, ends] = [later ? new Date(from) : new Date(), new Date(until)];
    if ([starts, ends].some((d) => Number.isNaN(d.getTime()))) { setError('Choose a date and a time.'); return; }
    if (later && starts <= new Date()) { setError('The opening time has passed. Choose a later one, or open the form now.'); return; }
    if (ends <= starts) { setError(later ? 'The form has to close after it opens.' : 'The closing time has passed. Choose a later one.'); return; }
    setBusy(true);
    setError(null);
    try {
      const { draft } = await api(`/drafts/${form.draftId}/${later ? 'schedule' : 'activate'}`, {
        method: 'PUT', body: { expiresAt: ends.toISOString(), ...(later && { goesLiveAt: starts.toISOString() }) },
      });
      onDone(draft);
      if (live) { toast(`${draft.title} now closes ${moment(draft.expiresAt)}.`); onClose(); } else setPublished(draft);
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  };

  if (published) {
    return (
      <Dialog
        title={later ? 'Your form is scheduled' : 'Your form is live'} onClose={onClose}
        actions={<><Button href={linkOf(published)} icon={ExternalLink}>Open the form</Button><Button kind="primary" icon={Link2} data-autofocus onClick={() => copyLink(published)}>Copy link</Button></>}
      >
        <p>{datesOf(published)}. {later ? 'Until then, the link says when it opens.' : 'Everyone with this link can answer:'}</p>
        <p><strong>{linkOf(published)}</strong></p>
      </Dialog>
    );
  }
  if (problems.length) {
    return (
      <Dialog title="Not ready to publish yet" onClose={onClose} actions={<Button kind="primary" data-autofocus onClick={onClose}>OK</Button>}>
        <ul className="fb-problems">{problems.map((p) => <li key={p}>{p}</li>)}</ul>
      </Dialog>
    );
  }
  return (
    <Dialog title={live ? 'When should it close?' : `Publish “${form.title}”`} onClose={onClose} busy={busy} error={error}>
      <form className="ui-stack" onSubmit={publish}>
        {!live && <p>Questions cannot be changed while people can answer them.</p>}
        {!live && <Select label="Opens" options={[{ value: 'now', label: 'Now' }, { value: 'later', label: 'At a date and time' }]} value={open} onChange={(e) => setOpen(e.target.value)} data-autofocus />}
        {later && <Field label="Opening time" type="datetime-local" required value={from} onChange={(e) => setFrom(e.target.value)} />}
        <Field label="Closing time" type="datetime-local" required value={until} onChange={(e) => setUntil(e.target.value)} hint={`Time zone: ${timeZone().replace(/_/g, ' ')}`} />
        <div className="ui-dialog-actions">
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" kind="primary" busy={busy}>{live ? 'Save' : later ? 'Schedule' : 'Publish'}</Button>
        </div>
      </form>
    </Dialog>
  );
}

/** Asks before something that people outside will notice. */
function Confirm({ title, children, action, run, onClose }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const go = async () => {
    setBusy(true);
    setError(null);
    try { await run(); onClose(); } catch (e) { setError(e.message); setBusy(false); }
  };
  return (
    <Dialog
      title={title} onClose={onClose} busy={busy} error={error}
      actions={<><Button data-autofocus onClick={onClose} disabled={busy}>Cancel</Button><Button kind="danger" busy={busy} onClick={go}>{action}</Button></>}
    >
      {children}
    </Dialog>
  );
}

export function EndDialog({ form, onDone, onClose }) {
  return (
    <Confirm
      title={`Close “${form.title}” now?`} action="Close form" onClose={onClose}
      run={async () => { onDone((await api(`/drafts/${form.draftId}/end`, { method: 'PUT' })).draft); toast(`${form.title} is closed.`); }}
    >
      <p>The link stops taking answers at once, also for people who are filling it in. Answers you already have stay, and you can publish the form again.</p>
    </Confirm>
  );
}

export function DeleteDialog({ form, onDone, onClose }) {
  const [count, setCount] = useState(null);
  useEffect(() => { api('/drafts/answers').then(({ answers }) => setCount(answers[form.draftId]?.count || 0), () => setCount(undefined)); }, [form.draftId]);
  return (
    <Confirm
      title={`Delete “${form.title}”?`} action="Delete form" onClose={onClose}
      run={async () => { await api(`/drafts/${form.draftId}`, { method: 'DELETE' }); toast(`Deleted ${form.title}.`); onDone(); }}
    >
      <p>{['live', 'scheduled'].includes(stateOf(form)) ? 'The form is deleted and its link stops working. ' : 'The form is deleted. '}This cannot be undone.</p>
      {count !== 0 && <p>{count ? `It has ${answersText(count)}. They leave` : 'Its answers leave'} Form analytics. What people sent stays readable in Sourcing.</p>}
    </Confirm>
  );
}
