import { useState } from 'react';
import { Button, Field, Select, Switch } from '../ui';
import { api, timeZone } from '../utils/api.js';
import { dayKey } from '../app/meetingTime.js';
import { nameOf } from '../app/hiring.js';
import '../pages/hiring.css';

const tomorrow = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1); };

/**
 * Books a video interview. With `candidate` it is for that person; without,
 * one of `candidates` or anyone else can be chosen. onBooked gets the answer.
 */
export default function InterviewForm({ candidate, candidates = [], role = '', onBooked, onCancel }) {
  const [form, setForm] = useState({ who: '', name: '', email: '', role, date: dayKey(tomorrow()), time: '10:00', minutes: '45' });
  const [invite, setInvite] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const set = (k) => ({ value: form[k], onChange: (e) => setForm({ ...form, [k]: e.target.value }) });

  const chosen = candidate || candidates.find((c) => c.id === form.who);
  const email = (chosen ? chosen.email : form.email.trim()) || '';

  const submit = async (e) => {
    e.preventDefault();
    const start = new Date(`${form.date}T${form.time}`);
    if (Number.isNaN(start.getTime())) { setError('Choose a valid date and time.'); return; }
    if (start < new Date()) { setError('This time has passed. Choose a later one.'); return; }
    setBusy(true);
    setError(null);
    try {
      onBooked(await api('/interviews', {
        method: 'POST',
        body: {
          candidateId: chosen?.id, candidateName: chosen ? nameOf(chosen) : form.name.trim(), candidateEmail: email, role: form.role.trim() || undefined,
          scheduledAt: start.toISOString(), durationMinutes: Number(form.minutes), sendInvite: invite && Boolean(email), timeZone: timeZone(),
        },
      }));
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <form className="ui-stack hire-form" onSubmit={submit}>
      {!candidate && candidates.length > 0 && (
        <Select label="Candidate" options={[{ value: '', label: 'Someone who is not in Sourcing' }, ...candidates.map((c) => ({ value: c.id, label: nameOf(c) }))]} data-autofocus {...set('who')} />
      )}
      {!chosen && (
        <>
          <Field label="Name" required data-autofocus={candidates.length ? undefined : true} {...set('name')} />
          <Field label="Email (optional)" type="email" {...set('email')} />
        </>
      )}
      <Field label="Role" placeholder="e.g. Frontend engineer" autoFocus={Boolean(candidate)} {...set('role')} />
      <div className="hire-when">
        <Field label="Date" type="date" required {...set('date')} />
        <Field label="Start time" type="time" required {...set('time')} />
        <Field label="Length (minutes)" type="number" min="15" max="480" step="1" inputMode="numeric" required {...set('minutes')} />
      </div>
      <Switch
        label="Email an invitation" checked={invite && Boolean(email)} disabled={!email} onChange={setInvite}
        hint={email ? `To ${email}, from your own email account, with the video link and a calendar file.` : 'There is no email address to send it to.'}
      />
      {error && <p role="alert" className="ui-note ui-note-bad">{error}</p>}
      <div className="ui-dialog-actions">
        <Button onClick={onCancel} disabled={busy}>Cancel</Button>
        <Button type="submit" kind="primary" busy={busy}>Book interview</Button>
      </div>
    </form>
  );
}
