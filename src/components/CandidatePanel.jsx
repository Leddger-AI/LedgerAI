import { useCallback, useEffect, useState } from 'react';
import { CalendarPlus, Trash2 } from 'lucide-react';
import { Button, EmptyState, Field, Select, SidePanel, Skeleton, toast } from '../ui';
import InterviewForm from './InterviewForm.jsx';
import InterviewRow from './InterviewRow.jsx';
import { api } from '../utils/api.js';
import { STAGES, dayAndTime, nameOf, sayBooked, shortDate } from '../app/hiring.js';
import '../pages/time.css';
import '../pages/hiring.css';

/** An answer as a person would write it. Links are only made from web addresses. */
function Answer({ value }) {
  if (value === true || value === false) return value ? 'Yes' : 'No';
  if (value === null || value === undefined || value === '') return <span className="ui-note">No answer</span>;
  if (Array.isArray(value)) return value.join(', ');
  if (typeof value === 'object') return JSON.stringify(value);
  const text = String(value);
  return /^https?:\/\/\S+$/i.test(text) ? <a className="ui-link" href={text} target="_blank" rel="noopener noreferrer">{text}</a> : text;
}

export function Answers({ data, labelOf }) {
  return (
    <dl className="hire-answers">
      {Object.entries(data || {}).map(([key, value]) => <div key={key}><dt>{labelOf(key)}</dt><dd><Answer value={value} /></dd></div>)}
    </dl>
  );
}

function Notes({ candidateId, notes, setNotes }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async (words) => {
    const { note } = await api(`/candidates/${candidateId}/notes`, { method: 'POST', body: { text: words } });
    setNotes((list) => [note, ...list]);
  };
  const submit = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    try {
      await save(text);
      setText('');
    } catch (err) {
      toast(err.message, { tone: 'bad' }); // what was typed stays
    }
    setBusy(false);
  };
  const remove = async (note) => {
    try {
      await api(`/candidates/${candidateId}/notes/${note.id}`, { method: 'DELETE' });
      setNotes((list) => list.filter((n) => n.id !== note.id));
      toast('Note deleted.', { undo: () => save(note.text).catch((e) => toast(e.message, { tone: 'bad' })) });
    } catch (e) {
      toast(e.message, { tone: 'bad' });
    }
  };
  return (
    <section className="hire-part">
      <h3>Notes</h3>
      <form className="hire-note-form" onSubmit={submit}>
        <Field label="New note" multiline maxLength={5000} hint="Only you can read your notes." value={text} onChange={(e) => setText(e.target.value)} />
        <div><Button type="submit" busy={busy} disabled={!text.trim()}>Save note</Button></div>
      </form>
      {notes.length > 0 && (
        <ul className="time-list">
          {notes.map((n) => (
            <li key={n.id} className="hire-note">
              <div><p>{n.text}</p><span className="ui-note">{dayAndTime(n.createdAt)}</span></div>
              <Button kind="quiet" icon={Trash2} iconOnly label={`Delete the note of ${dayAndTime(n.createdAt)}`} onClick={() => remove(n)} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * One candidate beside the list: status, interviews, notes and answers.
 * labelOf(draftId, key) gives the question of an answer. onStatus(candidate,
 * status) saves a status; onInterview gets a new or changed interview.
 */
export default function CandidatePanel({ id, status, labelOf, onStatus, onInterview, onMoved, onClose }) {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(null);
  const [booking, setBooking] = useState(false);
  const load = useCallback(() => api(`/candidates/${id}`).then(
    ({ interviews = [], notes = [], ...rest }) => { setData({ interviews, notes, ...rest }); setFailed(null); },
    (e) => setFailed(e.message),
  ), [id]);
  useEffect(() => { load(); }, [load]);

  if (!data) {
    return (
      <SidePanel title="Candidate" onClose={onClose}>
        {failed ? <EmptyState tone="bad" title="This candidate could not be loaded" action={<Button onClick={load}>Try again</Button>}>{failed}</EmptyState> : <Skeleton label="Loading the candidate" />}
      </SidePanel>
    );
  }

  const { candidate, applications, interviews, notes } = data;
  const now = status || candidate.status; // the list knows about later changes
  const setInterview = (changed) => {
    setData((d) => ({ ...d, interviews: [changed, ...d.interviews.filter((i) => i._id !== changed._id)].sort((a, b) => new Date(b.scheduledAt) - new Date(a.scheduledAt)) }));
    onInterview(changed);
  };
  return (
    <SidePanel title={nameOf(candidate)} onClose={onClose}>
      {candidate.email ? <p><a className="ui-link" href={`mailto:${candidate.email}`}>{candidate.email}</a></p> : <p>No email address was given.</p>}
      <Select label="Status" options={STAGES.map((s) => ({ value: s.id, label: s.label }))} value={now} onChange={(e) => onStatus({ ...candidate, status: now }, e.target.value)} />

      <section className="hire-part">
        <div className="hire-part-head">
          <h3>Interviews</h3>
          {!booking && <Button icon={CalendarPlus} onClick={() => setBooking(true)}>Book interview</Button>}
        </div>
        {booking && (
          <InterviewForm
            candidate={candidate} role={applications[0]?.title || ''} onCancel={() => setBooking(false)}
            onBooked={(answer) => {
              setBooking(false);
              setInterview(answer.interview);
              if (answer.candidateStatus) onMoved(answer.candidateStatus);
              sayBooked(answer);
            }}
          />
        )}
        {interviews.length > 0 ? <ul className="time-list">{interviews.map((i) => <InterviewRow key={i._id} interview={i} inPanel onChange={setInterview} />)}</ul>
          : !booking && <p className="ui-note">None yet.</p>}
      </section>

      <Notes candidateId={id} notes={notes} setNotes={(change) => setData((d) => ({ ...d, notes: change(d.notes) }))} />

      <section className="hire-part">
        <h3>Applications</h3>
        {applications.length === 0 && <p className="ui-note">No answers are stored for this person.</p>}
        {applications.map((a, i) => (
          <details key={a.submissionId} open={i === 0}>
            <summary>{a.title}, {shortDate(a.submittedAt)}</summary>
            <Answers data={a.submittedData} labelOf={(key) => labelOf(a.draftId, key)} />
          </details>
        ))}
      </section>
    </SidePanel>
  );
}
