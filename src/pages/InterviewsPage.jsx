import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CalendarClock, Plus } from 'lucide-react';
import { Button, Card, Dialog, EmptyState, GoogleMeet, PageHeader, Skeleton, useMoves } from '../ui';
import InterviewForm from '../components/InterviewForm.jsx';
import InterviewPanel from '../components/InterviewPanel.jsx';
import InterviewRow from '../components/InterviewRow.jsx';
import { api } from '../utils/api.js';
import { allKept } from '../utils/server.js';
import { dayKey } from '../app/meetingTime.js';
import { byTime, isClosed, isOver, isUpcoming, sayBooked } from '../app/hiring.js';
import './time.css';
import './hiring.css';

const PAST_SHOWN = 10;
const longDay = (d) => d.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });

/** "Today", "Tomorrow" or the date of an interview. */
function dayName(time) {
  const d = new Date(time);
  const today = new Date();
  const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  if (dayKey(d) === dayKey(today)) return `Today, ${longDay(d)}`;
  return dayKey(d) === dayKey(tomorrow) ? `Tomorrow, ${longDay(d)}` : longDay(d);
}

const PATHS = ['/interviews', '/candidates'];
const read = ([{ interviews }, { candidates }]) => ({ interviews, candidates });

/** The interviews to come by day, those waiting for an outcome, and the past ones. */
export default function InterviewsPage() {
  const [data, setData] = useState(() => { const known = allKept(...PATHS); return known && read(known); });
  const [failed, setFailed] = useState(null);
  const [booking, setBooking] = useState(false);
  const [allPast, setAllPast] = useState(false);
  const load = useCallback(() => Promise.all([api(PATHS[0]), api(PATHS[1]).catch(() => ({ candidates: [] }))]).then(
    (answers) => { setData(read(answers)); setFailed(null); },
    (e) => setFailed(e.message),
  ), []);
  useEffect(() => { load(); }, [load]);
  const page = useRef(null);
  useMoves(page);
  const put = useCallback((changed) => setData((d) => ({ ...d, interviews: [...d.interviews.filter((i) => i._id !== changed._id), changed] })), []);
  const [params, setParams] = useSearchParams();
  const open = data?.interviews.find((i) => i._id === params.get('interview'));
  const close = () => setParams((p) => { p.delete('interview'); return p; }, { replace: true });

  let content;
  if (failed && !data) content = <EmptyState tone="bad" title="Interviews could not be loaded" action={<Button onClick={load}>Try again</Button>}>{failed}</EmptyState>;
  else if (!data) content = <Skeleton label="Loading interviews" />;
  else {
    const all = [...data.interviews].sort(byTime);
    const upcoming = all.filter((i) => isUpcoming(i));
    const waiting = all.filter((i) => i.status === 'scheduled' && isOver(i));
    const past = all.filter((i) => i.status !== 'scheduled').reverse();
    const days = Map.groupBy ? Map.groupBy(upcoming, (i) => dayKey(new Date(i.scheduledAt)))
      : upcoming.reduce((map, i) => { const key = dayKey(new Date(i.scheduledAt)); return map.set(key, [...(map.get(key) || []), i]); }, new Map());
    const row = (withDay) => (i) => <InterviewRow key={i._id} interview={i} withDay={withDay} onChange={put} />;
    content = (
      <>
        {waiting.length > 0 && <Card title={`Did these take place? (${waiting.length})`}><ul className="time-list">{waiting.map(row(true))}</ul></Card>}
        {upcoming.length === 0 && (
          <EmptyState icon={CalendarClock} title="No interviews are planned" action={<Button to="/dashboard/sourcing">Open Sourcing</Button>}>
            Book one here, or open a candidate in Sourcing and book it there.
          </EmptyState>
        )}
        {[...days].map(([key, list]) => <Card key={key} title={dayName(list[0].scheduledAt)}><ul className="time-list">{list.map(row(false))}</ul></Card>)}
        {past.length > 0 && (
          <Card title="Earlier" actions={past.length > PAST_SHOWN && <Button kind="quiet" onClick={() => setAllPast(!allPast)}>{allPast ? 'Show fewer' : `Show all ${past.length}`}</Button>}>
            <ul className="time-list">{past.slice(0, allPast ? undefined : PAST_SHOWN).map(row(true))}</ul>
          </Card>
        )}
        <p className="ui-note">Calls are on <span className="ui-named"><GoogleMeet size={16} />Google Meet</span>, in the Google account you connect. Candidates need no Google account: they ask to join, and you let them in.</p>
      </>
    );
  }

  return (
    <div className="ui-stack" ref={page}>
      <PageHeader
        title="Interviews" description="Your video interviews by day, in your own time zone."
        actions={<Button kind="primary" icon={Plus} disabled={!data} onClick={() => setBooking(true)}>Book interview</Button>}
      />
      {content}
      {open && <InterviewPanel key={open._id} interview={open} onChange={put} onClose={close} />}
      {booking && (
        <Dialog title="Book an interview" onClose={() => setBooking(false)}>
          <InterviewForm candidates={data.candidates.filter((c) => !isClosed(c))} onCancel={() => setBooking(false)} onBooked={(answer) => { setBooking(false); put(answer.interview); sayBooked(answer); }} />
        </Dialog>
      )}
    </div>
  );
}
