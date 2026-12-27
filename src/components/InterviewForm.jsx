import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Video } from 'lucide-react';
import { Button, Field, Select, Switch } from '../ui';
import { api, timeZone } from '../utils/api.js';
import { useApi } from '../utils/useApi.js';
import { dayKey } from '../app/meetingTime.js';
import { connectMeet } from '../app/meet.js';
import { nameOf } from '../app/hiring.js';
import { syncRecorder } from '../app/recorder.js';
import '../pages/hiring.css';

const tomorrow = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1); };
const GROUP_LIMIT = 60; // minutes, for three people or more

/**
 * Books a video interview. With `candidate` it is for that person; without,
 * one of `candidates` or anyone else can be chosen. onBooked gets the answer.
 */
export default function InterviewForm({ candidate, candidates = [], role = '', onBooked, onCancel }) {
  const { pathname, search } = useLocation();
  const { data: meet, failed: meetFailed, reload } = useApi('/google-meet/status');
  const [form, setForm] = useState({ who: '', name: '', email: '', role, date: dayKey(tomorrow()), time: '10:00', minutes: '45', where: 'meet', link: '' });
  const [invite, setInvite] = useState(true);
  const [mayRecord, setMayRecord] = useState(false);
  const [busy, setBusy] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState(null);
  const set = (k) => ({ value: form[k], onChange: (e) => setForm({ ...form, [k]: e.target.value }) });

  const chosen = candidate || candidates.find((c) => c.id === form.who);
  const email = (chosen ? chosen.email : form.email.trim()) || '';
  const canMeet = Boolean(meet?.connected && !meet.needsReconnect);
  const ownLink = form.where === 'own' || !canMeet;

  const connect = async () => {
    setConnecting(true);
    try { await connectMeet(pathname + search); } catch (e) { setError(e.message); setConnecting(false); }
  };

  const submit = async (e) => {
    e.preventDefault();
    const start = new Date(`${form.date}T${form.time}`);
    if (Number.isNaN(start.getTime())) { setError('Choose a valid date and time.'); return; }
    if (start < new Date()) { setError('This time has passed. Choose a later one.'); return; }
    setBusy(true);
    setError(null);
    try {
      const answer = await api('/interviews', {
        method: 'POST',
        body: {
          candidateId: chosen?.id, candidateName: chosen ? nameOf(chosen) : form.name.trim(), candidateEmail: email, role: form.role.trim() || undefined,
          scheduledAt: start.toISOString(), durationMinutes: Number(form.minutes), sendInvite: invite && Boolean(email), timeZone: timeZone(),
          mayRecord, ...(ownLink && { meetingUrl: form.link.trim() }),
        },
      });
      syncRecorder();
      onBooked(answer);
    } catch (err) {
      if (err.code === 'meet_not_connected') reload();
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
      {Number(form.minutes) > GROUP_LIMIT && <p className="ui-note">With a free Google account, Google ends calls of three or more people after 60 minutes. Two people can talk for up to 24 hours.</p>}

      {canMeet && (
        <Select
          label="Video call" options={[{ value: 'meet', label: 'A new Google Meet call' }, { value: 'own', label: 'My own link' }]}
          hint={ownLink ? undefined : `Made in ${meet.email || 'your Google account'}.`} {...set('where')}
        />
      )}
      {!canMeet && (meet || meetFailed) && meet?.available !== false && (
        <div className="hire-connect">
          <p><strong>{meet?.needsReconnect ? 'Google Meet has to be connected again.' : 'Let LedgerAI make the Google Meet call.'}</strong> {meetFailed || 'You connect your Google account once. What is typed here is not kept meanwhile.'}</p>
          <Button icon={Video} busy={connecting} onClick={meetFailed ? reload : connect}>{meetFailed ? 'Check again' : 'Connect Google Meet'}</Button>
        </div>
      )}
      {ownLink && (meet || meetFailed) && <Field label={canMeet ? 'Meeting link' : 'Or your own meeting link'} type="url" required placeholder="https://meet.google.com/…" {...set('link')} />}

      <Switch
        label="Email an invitation" checked={invite && Boolean(email)} disabled={!email} onChange={setInvite}
        hint={email ? `To ${email}, from your own email account, with the video link and a calendar file.` : 'There is no email address to send it to.'}
      />
      <Switch label="I may record it" checked={mayRecord} onChange={setMayRecord} hint="The invitation then says so, and how to say no." />
      {error && <p role="alert" className="ui-note ui-note-bad">{error}</p>}
      <div className="ui-dialog-actions">
        <Button onClick={onCancel} disabled={busy}>Cancel</Button>
        <Button type="submit" kind="primary" busy={busy}>Book interview</Button>
      </div>
    </form>
  );
}
