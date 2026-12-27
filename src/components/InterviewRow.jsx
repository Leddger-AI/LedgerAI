import { useState } from 'react';
import { CalendarPlus, Link2, PanelRight, Video } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge, Button, GoogleMeet, toast } from '../ui';
import { api, download } from '../utils/api.js';
import { clockTime, formatLength } from '../app/meetingTime.js';
import { dayAndTime, isOver, isSoon, meetCode } from '../app/hiring.js';
import { openCall } from '../app/openCall.js';
import CancelInterview from './CancelInterview.jsx';
import '../pages/hiring.css';

/**
 * One interview with everything that can be done with it. onChange gets it
 * back after its status changed. `inPanel`: beside its candidate, so the name
 * is left out and the date is shown.
 */
export default function InterviewRow({ interview: i, onChange, inPanel = false, withDay = inPanel }) {
  const [cancelling, setCancelling] = useState(false);
  const details = `/dashboard/meet?interview=${i._id}`;
  const setStatus = async (status, says) => {
    try {
      const { interview } = await api(`/interviews/${i._id}`, { method: 'PATCH', body: { status } });
      onChange(interview);
      if (says) toast(says, { undo: () => setStatus(i.status) });
    } catch (e) {
      toast(e.message, { tone: 'bad' });
    }
  };
  const copy = () => (navigator.clipboard ? navigator.clipboard.writeText(i.meetingUrl) : Promise.reject(new Error('no clipboard')))
    .then(() => toast('Video link copied.'), () => toast(`The link could not be copied. It is ${i.meetingUrl}`, { tone: 'bad' }));

  const waiting = i.status === 'scheduled';
  const over = isOver(i);
  const about = `interview with ${i.candidateName}`;
  const facts = [i.role, formatLength(i.durationMinutes || 45), waiting && !over && (i.inviteSent ? 'invitation sent' : 'no invitation sent'), i.rating && `${i.rating} of 5`, i.transcriptAt && 'transcript saved'].filter(Boolean).join(' · ');
  return (
    <li className="hire-row" data-row={i._id}>
      <span className="hire-time">{withDay ? dayAndTime(i.scheduledAt) : clockTime(i.scheduledAt)}</span>
      <span className="time-row-text">
        {!inPanel && <strong>{i.candidateId ? <Link className="ui-link" to={`/dashboard/sourcing?candidate=${i.candidateId}`}>{i.candidateName}</Link> : i.candidateName}</strong>}
        <span>{facts}</span>
      </span>
      {!waiting && <Button kind="quiet" to={details} aria-label={`Details of the ${about}`}>Details</Button>}
      {!waiting && <Badge tone={i.status === 'completed' ? 'good' : 'plain'}>{i.status === 'completed' ? 'Took place' : 'Cancelled'}</Badge>}
      {waiting && (
        <div className="ui-row">
          {over ? (
            <>
              <Button kind="quiet" to={details} aria-label={`Details of the ${about}`}>Details</Button>
              <Button onClick={() => setStatus('completed', `Took place: ${about}.`)} aria-label={`Took place: ${about}`}>Took place</Button>
              <Button kind="quiet" onClick={() => setStatus('cancelled', `Did not take place: ${about}.`)} aria-label={`Did not take place: ${about}`}>Did not</Button>
            </>
          ) : (
            <>
              <Button kind={isSoon(i) ? 'primary' : 'secondary'} icon={meetCode(i) ? GoogleMeet : Video} href={i.meetingUrl} onClick={(e) => openCall(e, i)} aria-label={`Join the ${about}`}>Join</Button>
              <Button kind="quiet" icon={PanelRight} iconOnly label={`Details of the ${about}`} to={details} />
              <Button kind="quiet" icon={CalendarPlus} iconOnly label={`Calendar file for the ${about}`} onClick={() => download(`/interviews/${i._id}/ics`, 'interview.ics').catch((e) => toast(e.message, { tone: 'bad' }))} />
              <Button kind="quiet" icon={Link2} iconOnly label={`Copy the video link of the ${about}`} onClick={copy} />
              <Button kind="quiet" onClick={() => setCancelling(true)} aria-label={`Cancel the ${about}`}>Cancel</Button>
            </>
          )}
        </div>
      )}
      {cancelling && <CancelInterview interview={i} onDone={onChange} onClose={() => setCancelling(false)} />}
    </li>
  );
}
