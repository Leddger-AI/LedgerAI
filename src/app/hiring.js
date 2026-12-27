import { toast } from '../ui';

// Where a candidate can be. The board shows the first five as columns.
export const STAGES = [
  { id: 'new', label: 'New' },
  { id: 'screening', label: 'Screening' },
  { id: 'interview', label: 'Interview' },
  { id: 'offer', label: 'Offer' },
  { id: 'hired', label: 'Hired' },
  { id: 'needs_contact_review', label: 'Email missing' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'withdrawn', label: 'Withdrawn' },
];
export const stageLabel = (id) => STAGES.find((s) => s.id === id)?.label || id;
export const isClosed = (c) => ['rejected', 'withdrawn'].includes(c.status);
export const nameOf = (c) => c.name || c.email || 'Name missing';

const startOf = (i) => new Date(i.scheduledAt).getTime();
export const isOver = (i, now = Date.now()) => startOf(i) + (i.durationMinutes || 45) * 60_000 < now;
/** From 15 minutes before its start: time to join. */
export const isSoon = (i, now = Date.now()) => startOf(i) - 15 * 60_000 < now;
/** The code of a Google Meet link, such as abc-defg-hij, or null. */
export const meetCode = (i) => /^https:\/\/meet\.google\.com\/([a-z]{3}-[a-z]{4}-[a-z]{3})\b/.exec(i.meetingUrl)?.[1] || null;
export const byTime = (a, b) => startOf(a) - startOf(b);
export const isUpcoming = (i, now) => i.status === 'scheduled' && !isOver(i, now);

export const shortDate = (time) => new Date(time).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
export const dayAndTime = (time) => new Date(time).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Says what happened to a booking, and what to do when no invitation went out. */
export function sayBooked({ interview, inviteSent, inviteProblem }) {
  const text = inviteSent ? `Interview booked. The invitation was sent to ${interview.candidateEmail}.`
    : inviteProblem === 'no_account' ? 'Interview booked, but no invitation was sent: no email account is connected in Settings. Send the link yourself.'
      : inviteProblem === 'failed' ? 'Interview booked, but the invitation could not be sent. Send the link yourself.'
        : 'Interview booked. No invitation was sent.';
  toast(text, inviteProblem ? { tone: 'bad' } : undefined);
}
