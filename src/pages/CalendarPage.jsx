import { useEffect, useState, useSyncExternalStore } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import CalendarConnection from '../components/CalendarConnection.jsx';
import ProjectForm from '../components/ProjectForm.jsx';
import { api } from '../utils/api.js';
import useProjects from '../app/useProjects.js';
import { Badge, Button, Card, Dialog, Field, PageHeader, Select, SidePanel, toast } from '../ui';
import {
  WEEKDAYS, clockTime, dayKey, formatHours, formatLength, inWeeks, parseDay, projectLabel, sumHours, weekStart,
} from '../app/meetingTime.js';
import { dragRange, hoursToShow, layoutDay } from '../app/calendarLayout.js';
import './time.css';
import './calendar.css';

const HOUR = 56; // px
const LINE = 15.6; // 12px text
const NARROW = '(max-width: 767px)';
const useNarrow = () => useSyncExternalStore(
  (l) => { const q = window.matchMedia(NARROW); q.addEventListener('change', l); return () => q.removeEventListener('change', l); },
  () => window.matchMedia(NARROW).matches,
);

const nameOf = (m) => m.title || 'Untitled meeting';
const plusDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const longDay = (d) => d.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
const pad = (n) => String(n).padStart(2, '0');
const timeOf = (minutes) => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
const needsReview = (m) => m.status === 'needs_review';

/** The meetings of one day, as rows that open them. */
function DayList({ meetings, onOpen }) {
  if (!meetings.length) return <p className="ui-note">No meetings.</p>;
  return (
    <ul className="time-list">
      {meetings.map((m) => (
        <li key={m.id}>
          <button type="button" className="time-row cal-row" onClick={() => onOpen(m)}>
            <span className="time-row-text">
              <strong>{nameOf(m)}</strong>
              <span>{clockTime(m.start_time)} · {formatLength(m.minutes)} · {projectLabel(m)}</span>
            </span>
            {needsReview(m) && <Badge tone="warn">To review</Badge>}
          </button>
        </li>
      ))}
    </ul>
  );
}

function Week({ days, chosen, onOpen, onAdd }) {
  const [drag, setDrag] = useState(null); // { key, a, b } in minutes
  const parts = days.map(({ date, near }) => layoutDay(near, date));
  const [first, last] = hoursToShow(parts);
  const now = new Date();
  const top = (minutes) => ((minutes - first * 60) / 60) * HOUR;

  const minuteAt = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    return Math.min(last * 60 - 1, Math.max(first * 60, first * 60 + ((e.clientY - box.top) / HOUR) * 60));
  };
  // With a mouse only: on a touch screen the same movement scrolls the page.
  const down = (key) => (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0 || e.target.closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ key, a: minuteAt(e), b: minuteAt(e) });
  };
  const move = (e) => { if (drag) setDrag({ ...drag, b: minuteAt(e) }); };
  const up = (date) => (e) => {
    if (!drag) return;
    const { from, minutes } = dragRange(drag.a, minuteAt(e));
    setDrag(null);
    onAdd(date, timeOf(from), minutes);
  };

  return (
    <div className="cal-week ui-card">
      <div className="cal-week-head">
        <span />
        {days.map(({ date, list }) => (
          <button
            key={dayKey(date)} type="button" className="cal-day" onClick={() => onAdd(date)}
            aria-current={dayKey(date) === dayKey(now) ? 'date' : undefined} data-chosen={chosen === dayKey(date) || undefined}
            aria-label={`Add a meeting on ${longDay(date)}, ${list.length} ${list.length === 1 ? 'meeting' : 'meetings'}`}
          >
            <span>{date.toLocaleDateString([], { weekday: 'short' })}</span>
            <strong>{date.getDate()}</strong>
          </button>
        ))}
      </div>
      <div className="cal-week-body" style={{ '--hours': last - first, '--hour': `${HOUR}px` }}>
        <div className="cal-hours" aria-hidden="true">
          {Array.from({ length: last - first }, (_, i) => <span key={i}>{new Date(2027, 0, 1, first + i).toLocaleTimeString([], { hour: 'numeric' })}</span>)}
        </div>
        {days.map(({ date }, i) => {
          const key = dayKey(date);
          const range = drag?.key === key ? dragRange(drag.a, drag.b) : null;
          const minute = now.getHours() * 60 + now.getMinutes();
          return (
            <div key={key} className="cal-column" onPointerDown={down(key)} onPointerMove={move} onPointerUp={up(date)} onPointerCancel={() => setDrag(null)}>
              {key === dayKey(now) && minute >= first * 60 && minute < last * 60 && <span className="cal-now" style={{ top: top(minute) }} />}
              {range && <span className="cal-new" style={{ top: top(range.from), height: (range.minutes / 60) * HOUR }}>{clockTime(new Date(2027, 0, 1, 0, range.from))}, {formatLength(range.minutes)}</span>}
              {parts[i].map(({ meeting: m, from, to, column, columns }) => (
                <button
                  key={m.id} type="button" className="cal-event" data-review={needsReview(m) || undefined} data-short={to - from < 30 || undefined} title={nameOf(m)}
                  style={{ '--lines': Math.max(1, Math.floor((((to - from) / 60) * HOUR - 8) / LINE)), top: top(from), height: ((to - from) / 60) * HOUR - 2, left: `calc(${(column / columns) * 100}% + 1px)`, width: `calc(${100 / columns}% - 3px)` }}
                  onClick={() => onOpen(m)}
                  aria-label={`${nameOf(m)}, ${longDay(new Date(m.start_time))}, ${clockTime(m.start_time)}, ${formatLength(m.minutes)}, ${projectLabel(m)}${needsReview(m) ? ', to review' : ''}`}
                >
                  <strong>{nameOf(m)}</strong> <span>{clockTime(m.start_time)}</span>
                </button>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Month({ day, days, chosen, onChoose }) {
  const today = dayKey(new Date());
  return (
    <div className="cal-month ui-card">
      <div className="cal-grid cal-weekdays" aria-hidden="true">{WEEKDAYS.map((d) => <span key={d}>{d.slice(0, 3)}</span>)}</div>
      <div className="cal-grid" role="group" aria-label={day.toLocaleDateString([], { month: 'long', year: 'numeric' })}>
        {days.map(({ date, list }) => {
          const key = dayKey(date);
          return (
            <button
              key={key} type="button" onClick={() => onChoose(key)} aria-pressed={chosen === key} aria-current={key === today ? 'date' : undefined}
              className={`cal-cell${date.getMonth() !== day.getMonth() ? ' outside' : ''}${chosen === key ? ' selected' : ''}`}
              aria-label={`${longDay(date)}, ${list.length} ${list.length === 1 ? 'meeting' : 'meetings'}`}
            >
              <span className="cal-daynum">{date.getDate()}</span>
              {list.slice(0, 2).map((m) => <span key={m.id} className="cal-chip" data-review={needsReview(m) || undefined}>{nameOf(m)}</span>)}
              {list.length > 2 && <span className="cal-more">{list.length - 2} more</span>}
              {list.length > 0 && <span className="cal-count">{list.length}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function AddMeeting({ slot, names, onAdd, onClose, onAdded }) {
  const [form, setForm] = useState({ title: '', attendees: '2', project: '', ...slot });
  const [team, setTeam] = useState([]);
  const [there, setThere] = useState([]); // emails
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => {
    let gone = false;
    // Without this list a meeting can still be added.
    api('/team-members').then(({ members }) => { if (!gone) setTeam(members.filter((m) => m.email)); }, () => {});
    return () => { gone = true; };
  }, []);
  const set = (k) => ({ value: form[k], onChange: (e) => setForm({ ...form, [k]: e.target.value }) });

  const submit = async (e) => {
    e.preventDefault();
    const start = new Date(`${form.date}T${form.time}`);
    if (Number.isNaN(start.getTime())) { setError('Choose a valid date and time.'); return; }
    if (!form.title.trim()) { setError('Give the meeting a title.'); return; }
    const minutes = Number(form.minutes);
    setBusy(true);
    setError(null);
    try {
      await onAdd({
        title: form.title.trim(),
        startTime: start.toISOString(),
        endTime: new Date(start.getTime() + minutes * 60_000).toISOString(),
        durationMinutes: minutes,
        attendeesCount: Number(form.attendees),
        people: team.filter((m) => there.includes(m.email)).map(({ name, email }) => ({ name, email })),
        project: form.project,
      });
      onAdded(form.date);
      toast(`Added: ${form.title.trim()}, ${longDay(start)}.`);
    } catch {
      setError('The meeting could not be saved. Try again.');
      setBusy(false);
    }
  };

  return (
    <Dialog title="Add meeting" onClose={onClose} busy={busy} error={error}>
      <form className="ui-stack" onSubmit={submit}>
        <Field label="Title" required placeholder="e.g. Sprint planning" data-autofocus {...set('title')} />
        <div className="cal-form">
          <Field label="Date" type="date" required {...set('date')} />
          <Field label="Start time" type="time" required {...set('time')} />
          <Field label="Length (minutes)" type="number" min="1" max="1440" step="1" inputMode="numeric" required {...set('minutes')} />
          <Field label="Attendees" type="number" min="1" max="500" step="1" inputMode="numeric" required {...set('attendees')} />
        </div>
        {team.length > 0 && (
          <fieldset className="cal-team">
            <legend className="ui-label">Who from your team is there? (optional)</legend>
            {team.map((m) => (
              <label key={m._id}>
                <input
                  type="checkbox" checked={there.includes(m.email)}
                  onChange={(e) => {
                    const next = e.target.checked ? [...there, m.email] : there.filter((x) => x !== m.email);
                    setThere(next);
                    if (next.length > Number(form.attendees)) setForm({ ...form, attendees: String(next.length) });
                  }}
                />
                {m.name}
              </label>
            ))}
          </fieldset>
        )}
        <Select label="Project" options={[{ value: '', label: 'Suggest one from the title' }, ...(names || []).map((n) => ({ value: n, label: n }))]} {...set('project')} />
        <div className="ui-dialog-actions">
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" kind="primary" busy={busy}>Save meeting</Button>
        </div>
      </form>
    </Dialog>
  );
}

function MeetingPanel({ meeting: m, names, onClose, onDecide, onDelete }) {
  const [split, setSplit] = useState(Boolean(m.split));
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const remove = async () => {
    setBusy(true);
    try {
      await onDelete(m);
      onClose();
      toast(`Deleted: ${nameOf(m)}.`);
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };
  return (
    <SidePanel title={nameOf(m)} onClose={onClose} busy={busy} error={error}>
      <p>{longDay(new Date(m.start_time))}, {clockTime(m.start_time)}</p>
      <p>{formatLength(m.minutes)} with {m.attendeeCount || 1} {m.attendeeCount > 1 ? 'people' : 'person'} = <strong>{formatHours(m.hours)}</strong> of team time</p>
      <p>Project: <strong>{projectLabel(m)}</strong> {needsReview(m) && <Badge tone="warn">To review</Badge>}</p>
      {names?.length === 0 && <div className="cal-actions"><Button to="/dashboard/projects">Create a project</Button></div>}
      {names?.length > 0 && (
        <>
          <ProjectForm key={String(split)} meeting={m} names={names} split={split} onChoose={(choice) => { onClose(); onDecide(m, choice); }} />
          {names.length > 1 && <div className="cal-actions"><Button kind="quiet" onClick={() => setSplit(!split)}>{split ? 'Use one project' : 'Split between two projects'}</Button></div>}
        </>
      )}
      <hr className="cal-rule" />
      {asking ? (
        <div className="ui-row">
          <span>Delete this meeting for good?</span>
          <Button kind="danger" busy={busy} onClick={remove}>Delete</Button>
          <Button onClick={() => setAsking(false)} disabled={busy} autoFocus>Keep</Button>
        </div>
      ) : <div className="cal-actions"><Button kind="quiet" onClick={() => setAsking(true)}>Delete meeting</Button></div>}
    </SidePanel>
  );
}

/** The person's meetings by week or month. The day and the view are in the address. */
export default function CalendarPage({ meetings, onAddMeeting, onMeetingsChanged, onDecide, onDelete }) {
  const [params, setParams] = useSearchParams();
  const { names } = useProjects();
  const narrow = useNarrow();
  const [adding, setAdding] = useState(null);
  const [openId, setOpenId] = useState(null);

  const today = new Date();
  const wanted = parseDay(params.get('day'));
  const chosen = wanted && dayKey(wanted);
  const day = wanted || new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const isMonth = params.get('view') === 'month';
  const go = (values) => setParams({ day: dayKey(day), view: isMonth ? 'month' : 'week', ...values }, { replace: true });

  // Whole weeks: one, or all that the month is in.
  const from = weekStart(isMonth ? new Date(day.getFullYear(), day.getMonth(), 1) : day);
  const lastDay = new Date(day.getFullYear(), day.getMonth() + 1, 0);
  const weeks = isMonth ? Math.round((weekStart(lastDay) - from) / (7 * 86_400_000)) + 1 : 1;
  const listed = inWeeks(meetings, from, weeks).sort((a, b) => new Date(a.start_time) - new Date(b.start_time));
  // A meeting that began the evening before still takes up the morning.
  const near = isMonth ? [] : inWeeks(meetings, plusDays(from, -7), 2);
  const days = Array.from({ length: weeks * 7 }, (_, i) => {
    const date = plusDays(from, i);
    return { date, near, list: listed.filter((m) => dayKey(new Date(m.start_time)) === dayKey(date)) };
  });

  const counted = isMonth ? days.filter((d) => d.date.getMonth() === day.getMonth()).flatMap((d) => d.list) : listed;
  const shortDay = (d, year) => d.toLocaleDateString([], { day: 'numeric', month: 'short', ...(year && { year: 'numeric' }) });
  const label = isMonth ? day.toLocaleDateString([], { month: 'long', year: 'numeric' }) : `${shortDay(from)} to ${shortDay(plusDays(from, 6), true)}`;
  const undated = meetings.filter((m) => !m.start_time).length;

  const step = (n) => {
    if (!isMonth) { go({ day: dayKey(plusDays(day, 7 * n)) }); return; }
    const last = new Date(day.getFullYear(), day.getMonth() + n + 1, 0).getDate(); // 31 January, then 28 February
    go({ day: dayKey(new Date(day.getFullYear(), day.getMonth() + n, Math.min(day.getDate(), last))) });
  };
  const add = (date, time = '10:00', minutes = 30) => setAdding({ date: dayKey(date), time, minutes: String(minutes) });
  const open = meetings.find((m) => m.id === openId);
  const openMeeting = (m) => setOpenId(m.id);
  const what = isMonth ? 'month' : 'week';

  return (
    <div className="ui-stack">
      <PageHeader
        title="Calendar"
        description={`${label} · ${formatHours(sumHours(counted))} of meetings${undated ? ` · ${undated} without a date not shown` : ''}`}
        actions={(
          <>
            <div className="ui-row" role="group" aria-label="View">
              {['week', 'month'].map((v) => <Button key={v} kind={v === what ? 'secondary' : 'quiet'} aria-pressed={v === what} onClick={() => go({ view: v })}>{v === 'week' ? 'Week' : 'Month'}</Button>)}
            </div>
            <Button icon={ChevronLeft} iconOnly label={`Previous ${what}`} onClick={() => step(-1)} />
            <Button onClick={() => go({ day: dayKey(today) })}>Today</Button>
            <Button icon={ChevronRight} iconOnly label={`Next ${what}`} onClick={() => step(1)} />
            <Button kind="primary" icon={Plus} onClick={() => add(day)}>Add meeting</Button>
          </>
        )}
      />
      <div className="ui-card cal-connect"><CalendarConnection onChanged={onMeetingsChanged} /></div>

      {isMonth && (
        <div className="cal-two">
          <Month day={day} days={days} chosen={dayKey(day)} onChoose={(key) => go({ day: key })} />
          <Card title={longDay(day)} actions={<Button kind="quiet" icon={Plus} iconOnly label={`Add a meeting on ${longDay(day)}`} onClick={() => add(day)} />}>
            <DayList meetings={days.find((d) => dayKey(d.date) === dayKey(day)).list} onOpen={openMeeting} />
          </Card>
        </div>
      )}
      {!isMonth && !narrow && <Week days={days} chosen={chosen} onOpen={openMeeting} onAdd={add} />}
      {!isMonth && narrow && (
        <div className="ui-card cal-agenda">
          {days.map(({ date, list }) => (
            <section key={dayKey(date)} data-chosen={chosen === dayKey(date) || undefined}>
              <div className="cal-agenda-head">
                <h2>{longDay(date)}{dayKey(date) === dayKey(today) && ' (today)'}</h2>
                <Button kind="quiet" icon={Plus} iconOnly label={`Add a meeting on ${longDay(date)}`} onClick={() => add(date)} />
              </div>
              <DayList meetings={list} onOpen={openMeeting} />
            </section>
          ))}
        </div>
      )}

      {adding && <AddMeeting slot={adding} names={names} onAdd={onAddMeeting} onClose={() => setAdding(null)} onAdded={(date) => { setAdding(null); go({ day: date }); }} />}
      {open && <MeetingPanel key={open.id} meeting={open} names={names} onClose={() => setOpenId(null)} onDecide={onDecide} onDelete={onDelete} />}
    </div>
  );
}
