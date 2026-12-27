import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarPlus, Copy, Download, PhoneOff, RefreshCw, Trash2, Video } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge, Button, Confirm, Field, GoogleMeet, SidePanel, Skeleton, toast } from '../ui';
import { api, download, saveFile } from '../utils/api.js';
import { useApi } from '../utils/useApi.js';
import { labelsOf } from '../forms/formModel.js';
import { clockTime, formatLength } from '../app/meetingTime.js';
import { dayAndTime, isOver, isSoon, meetCode, shortDate } from '../app/hiring.js';
import useAutosave from '../app/useAutosave.js';
import { openCall } from '../app/openCall.js';
import { useRecorder } from '../app/recorder.js';
import CancelInterview from './CancelInterview.jsx';
import { Answers } from './CandidatePanel.jsx';
import RecorderSteps from './RecorderSteps.jsx';

const LOOK_AGAIN = 20_000;
const bad = (e) => toast(e.message, { tone: 'bad' });
const minute = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

/** Who is or was in the call, as Google says it. */
function People({ interview: i }) {
  const { data, failed, reload } = useApi(i.meetSpace ? `/interviews/${i._id}/calls` : null);
  const [asking, setAsking] = useState(false);
  const calls = data?.calls || [];
  const live = calls.some((c) => !c.endedAt);
  const now = i.status === 'scheduled' && isSoon(i) && !isOver(i);
  useEffect(() => {
    if (!live && !now) return undefined;
    const t = setInterval(() => { if (!document.hidden) reload(); }, LOOK_AGAIN);
    return () => clearInterval(t);
  }, [live, now, reload]);

  if (!i.meetSpace) return null;
  return (
    <section className="hire-part">
      <div className="hire-part-head">
        <h3>In the call</h3>
        <span className="ui-row">
          {live && <Button kind="danger" icon={PhoneOff} onClick={() => setAsking(true)}>End call for everyone</Button>}
          <Button kind="quiet" icon={RefreshCw} iconOnly label="Look again who is in the call" onClick={reload} />
        </span>
      </div>
      {failed && <p className="ui-note ui-note-bad">{failed}</p>}
      {!data && !failed && <Skeleton label="Asking Google" lines={1} />}
      {data && calls.length === 0 && <p className="ui-note">Nobody has joined yet.</p>}
      {calls.map((c) => (
        <div key={c.startedAt}>
          <p className="ui-note">{dayAndTime(c.startedAt)}{c.endedAt ? ` to ${clockTime(c.endedAt)}` : ', still going on'}</p>
          <ul className="time-list">
            {c.people.map((p) => (
              <li key={`${p.name} ${p.joinedAt}`} className="hire-person">
                <span>{p.name}</span><span className="ui-note">{clockTime(p.joinedAt)}{p.leftAt ? ` to ${clockTime(p.leftAt)}` : ', here now'}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {asking && (
        <Confirm
          title="End the call for everyone?" action="End call" onClose={() => setAsking(false)}
          run={async () => { const { ended } = await api(`/interviews/${i._id}/end-call`, { method: 'POST' }); toast(ended ? 'The call has ended.' : 'Nobody is in the call any more.'); reload(); }}
        >
          <p>Everybody is taken out of it at once. The link still works, so say goodbye first.</p>
        </Confirm>
      )}
    </section>
  );
}

/** A rating and notes, saved while they are written. */
function Verdict({ interview, onChange }) {
  const [edit, setEdit] = useState({ rating: interview.rating, notes: interview.notes || '' });
  const { saving, error, flush } = useAutosave(edit, interview, async ({ _id }, now) => (await api(`/interviews/${_id}`, { method: 'PATCH', body: now })).interview, onChange);
  return (
    <section className="hire-part">
      <h3>Your view</h3>
      <fieldset className="hire-rating">
        <legend className="ui-label">Rating</legend>
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n}><input type="radio" name="rating" checked={edit.rating === n} onChange={() => setEdit({ ...edit, rating: n })} />{n}</label>
        ))}
        {edit.rating && <Button kind="quiet" onClick={() => setEdit({ ...edit, rating: null })}>Clear</Button>}
      </fieldset>
      <Field label="Notes" multiline maxLength={10_000} className="hire-notes" value={edit.notes} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} />
      {error ? <p role="alert" className="ui-note ui-note-bad">Not saved: {error} <Button kind="quiet" onClick={() => flush().catch(() => {})}>Try again</Button></p>
        : <p role="status" className="ui-note">{saving ? 'Saving…' : 'Only you can see this. It is saved while you write.'}</p>}
    </section>
  );
}

const asText = (i, { lines }) => [
  `Interview with ${i.candidateName}, ${i.role}, ${dayAndTime(i.scheduledAt)}`, '',
  ...lines.map((l) => `${minute(l.at)}  ${l.who === 'you' ? 'You' : i.candidateName}: ${l.text}`),
].join('\n');

function Transcript({ interview: i, onChange }) {
  const { data, failed, reload } = useApi(i.transcriptAt ? `/interviews/${i._id}/transcript` : null);
  const [asking, setAsking] = useState(false);
  useEffect(() => { if (i.transcriptAt) reload(); }, [i.transcriptAt, reload]);
  if (failed) return <p className="ui-note ui-note-bad">{failed} <Button kind="quiet" onClick={reload}>Try again</Button></p>;
  if (!data) return <Skeleton label="Loading the transcript" lines={3} />;
  const { transcript } = data;
  return (
    <>
      <p className="ui-note">{minute(transcript.seconds)} minutes.{transcript.fileName && <> The recording is on the computer that made it, as <strong>{transcript.fileName}</strong>.</>} Written by a computer, so check important words.</p>
      {transcript.lines.length === 0 ? <p>Nothing was understood.</p> : (
        <ol className="hire-words" tabIndex="0" aria-label="Transcript">
          {transcript.lines.map((l, n) => <li key={n} data-you={l.who === 'you' || undefined}><span>{l.who === 'you' ? 'You' : i.candidateName} · {minute(l.at)}</span><p>{l.text}</p></li>)}
        </ol>
      )}
      <div className="ui-row">
        <Button icon={Download} onClick={() => saveFile(new Blob([asText(i, transcript)], { type: 'text/plain' }), `Interview ${i.candidateName}.txt`)}>Save as text</Button>
        <Button kind="quiet" icon={Trash2} onClick={() => setAsking(true)}>Delete</Button>
      </div>
      {asking && (
        <Confirm
          title="Delete this transcript?" action="Delete transcript" onClose={() => setAsking(false)}
          run={async () => { const { interview } = await api(`/interviews/${i._id}/transcript`, { method: 'DELETE' }); toast('Transcript deleted.'); onChange(interview); }}
        >
          <p>It cannot be brought back. A recording on your computer stays there until you delete it yourself.</p>
        </Confirm>
      )}
    </>
  );
}

function Recording({ interview: i, onChange }) {
  const recorder = useRecorder();
  const mine = recorder.interviewId === i._id && recorder.phase;
  let now = null;
  if (mine === 'recording') now = 'Recording now. Stop it with the LedgerAI button of your browser, or by leaving the call.';
  if (mine === 'writing') now = `Writing down what was said: ${Math.round((recorder.progress || 0) * 100)}%. Keep the browser open.`;
  return (
    <section className="hire-part">
      <h3>Recording and transcript</h3>
      {now && <p role="status"><Badge tone={mine === 'recording' ? 'bad' : 'warn'}>{mine === 'recording' ? 'Recording' : 'Writing'}</Badge> {now}</p>}
      {i.transcriptAt && <Transcript key={i.transcriptAt} interview={i} onChange={onChange} />}
      {!i.transcriptAt && !now && (meetCode(i) ? <RecorderSteps told={i.mayRecord && i.inviteSent} /> : <p className="ui-note">Only Google Meet calls can be recorded.</p>)}
    </section>
  );
}

/** What the candidate answered in your forms. */
function TheirAnswers({ candidateId }) {
  const { data, failed } = useApi(candidateId ? `/candidates/${candidateId}` : null);
  const { data: forms } = useApi(candidateId ? '/drafts' : null);
  const labels = useMemo(() => Object.fromEntries((forms?.drafts || []).map((form) => [form.draftId, labelsOf(form)])), [forms]);
  if (!candidateId) return null;
  const applications = data?.applications || [];
  return (
    <section className="hire-part">
      <h3>Their answers</h3>
      {failed && <p className="ui-note ui-note-bad">{failed}</p>}
      {!data && !failed && <Skeleton label="Loading the answers" lines={2} />}
      {data && applications.length === 0 && <p className="ui-note">No answers are stored for this person.</p>}
      {applications.map((a, n) => (
        <details key={a.submissionId} open={n === 0}>
          <summary>{a.title}, {shortDate(a.submittedAt)}</summary>
          <Answers data={a.submittedData} labelOf={(key) => labels[a.draftId]?.[key] || key} />
        </details>
      ))}
    </section>
  );
}

/** One interview with everything for and about its call. onChange gets it back after a change. */
export default function InterviewPanel({ interview: i, onChange, onClose }) {
  const [cancelling, setCancelling] = useState(false);
  const waiting = i.status === 'scheduled';
  const copy = useCallback(() => navigator.clipboard.writeText(i.meetingUrl).then(() => toast('Video link copied.'), () => bad(new Error(`The link could not be copied. It is ${i.meetingUrl}`))), [i.meetingUrl]);
  useEffect(() => {
    const saved = ({ detail }) => { if (detail._id === i._id) onChange(detail); };
    window.addEventListener('transcript', saved);
    return () => window.removeEventListener('transcript', saved);
  }, [i._id, onChange]);
  return (
    <SidePanel title={i.candidateName} onClose={onClose}>
      <p>{i.role} · {dayAndTime(i.scheduledAt)} · {formatLength(i.durationMinutes || 45)}{!waiting && <> <Badge tone={i.status === 'completed' ? 'good' : 'plain'}>{i.status === 'completed' ? 'Took place' : 'Cancelled'}</Badge></>}</p>
      {waiting && (
        <div className="ui-row hire-call">
          <Button kind="primary" icon={meetCode(i) ? GoogleMeet : Video} href={i.meetingUrl} data-autofocus onClick={(e) => openCall(e, i)}>Join the call</Button>
          <Button icon={Copy} onClick={copy}>Copy link</Button>
          <Button kind="quiet" icon={CalendarPlus} iconOnly label="Calendar file" onClick={() => download(`/interviews/${i._id}/ics`, 'interview.ics').catch(bad)} />
          {!isOver(i) && <Button kind="quiet" onClick={() => setCancelling(true)}>Cancel interview</Button>}
        </div>
      )}
      {waiting && <p className="ui-note">On a computer, the call opens in a window beside this one, so you can read and write here while you talk.{i.candidateId && <> <Link className="ui-link" to={`/dashboard/sourcing?candidate=${i.candidateId}`}>Open the candidate</Link></>}</p>}
      <People interview={i} />
      <Verdict interview={i} onChange={onChange} />
      <Recording interview={i} onChange={onChange} />
      <TheirAnswers candidateId={i.candidateId} />
      {cancelling && <CancelInterview interview={i} onDone={onChange} onClose={() => setCancelling(false)} />}
    </SidePanel>
  );
}
