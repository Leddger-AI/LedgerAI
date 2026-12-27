import { useState } from 'react';
import { Confirm, Switch, toast } from '../ui';
import { api, timeZone } from '../utils/api.js';
import { dayAndTime } from '../app/hiring.js';
import { syncRecorder } from '../app/recorder.js';

const WHY_NOT = { no_account: 'no email account is connected in Settings', failed: 'the email could not be sent', no_email: 'there is no email address' };

/** Asks before an interview is cancelled, and whether the candidate should be told. onDone gets it back. */
export default function CancelInterview({ interview: i, onDone, onClose }) {
  const [tell, setTell] = useState(Boolean(i.candidateEmail && i.inviteSent));
  const run = async () => {
    const { interview, told, tellProblem } = await api(`/interviews/${i._id}`, { method: 'PATCH', body: { status: 'cancelled', tellThem: tell, timeZone: timeZone() } });
    syncRecorder();
    onDone(interview);
    if (tellProblem) toast(`Cancelled, but ${i.candidateName} was not told: ${WHY_NOT[tellProblem]}. Tell them yourself.`, { tone: 'bad' });
    else toast(told ? `Cancelled. ${i.candidateName} was told by email.` : `Cancelled: interview with ${i.candidateName}. They were not told.`);
  };
  return (
    <Confirm title={`Cancel the interview with ${i.candidateName}?`} action="Cancel interview" keep="Keep it" run={run} onClose={onClose}>
      <p>{i.role}, {dayAndTime(i.scheduledAt)}.</p>
      <Switch
        label="Tell them by email" checked={tell} disabled={!i.candidateEmail} onChange={setTell}
        hint={i.candidateEmail ? `To ${i.candidateEmail}. It also takes the interview out of their calendar.` : 'There is no email address.'}
      />
    </Confirm>
  );
}
