import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarPlus, Check, ChevronRight } from 'lucide-react';
import { Badge, Button, Card, PageHeader, Skeleton } from '../ui';
import { api } from '../utils/api.js';
import ExampleData, { ExampleNote } from '../components/ExampleData.jsx';
import { kept } from '../utils/server.js';
import {
  NO_PROJECT, dayKey, formatHours, heldAndPlanned, inPeriod, inWeeks, nextMeetings, projectOf, sumHours, weekStart,
} from '../app/meetingTime.js';
import './time.css';

const NEAR_LIMIT = 80; // percent; the server sends its budget alert at the same point
const MOST = 3;

/** "Today, 10:00", "Tomorrow, 10:00" or "Mon 28 Dec, 10:00" */
function whenOf(startTime, now) {
  const d = new Date(startTime);
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  if (dayKey(d) === dayKey(now)) return `Today, ${time}`;
  if (dayKey(d) === dayKey(tomorrow)) return `Tomorrow, ${time}`;
  return `${d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })}, ${time}`;
}

function Row({ to, title, note, end }) {
  return (
    <li>
      <Link to={to} className="time-row">
        <span className="time-row-text"><strong>{title}</strong><span>{note}</span></span>
        {end}
        <ChevronRight size={16} aria-hidden="true" />
      </Link>
    </li>
  );
}

function FirstSteps({ hasProject, hasBudget }) {
  const steps = [
    { title: 'Bring in your meetings', text: 'Connect Google Calendar, or add one by hand.', to: '/dashboard/calendar', action: 'Open calendar' },
    { title: 'Create a project', text: 'Meetings are sorted by project, so you can see where the time goes.', to: '/dashboard/projects', action: 'Open projects', done: hasProject },
    { title: 'Set a time budget', text: 'Get an alert before a project uses more meeting time than you planned.', to: '/dashboard/budgets', action: 'Open time budgets', done: hasBudget },
  ];
  return (
    <ol className="time-steps">
      {steps.map(({ title, text, to, action, done }, i) => (
        <li key={title} className="ui-card">
          <span className={`time-step-mark${done ? ' done' : ''}`} aria-hidden="true">{done ? <Check size={16} /> : i + 1}</span>
          <h2 className="ui-card-title">{title}{done && <span className="ui-hidden"> (done)</span>}</h2>
          <p className="ui-note">{text}</p>
          <Button kind={i === 0 ? 'primary' : 'secondary'} icon={i === 0 ? CalendarPlus : undefined} to={to}>{action}</Button>
        </li>
      ))}
    </ol>
  );
}

function Budgets({ budgets }) {
  const see = <Link className="ui-link" to="/dashboard/budgets">All time budgets</Link>;
  let content;
  if (!budgets) content = <Skeleton label="Loading time budgets" lines={1} />;
  else if (budgets.failed) content = <p className="ui-note" role="alert">Time budgets could not be loaded. {budgets.failed}</p>;
  else {
    const set = budgets.rows.filter((r) => r.monthlyHours > 0);
    const near = set.filter((r) => r.pct >= NEAR_LIMIT).sort((a, b) => b.pct - a.pct);
    if (!set.length) content = <p className="ui-note">No time budgets are set, so no project can go over.</p>;
    else if (!near.length) content = <p className="ui-note">Every project with a budget is under {NEAR_LIMIT}% this month.</p>;
    else {
      content = (
        <ul className="time-list">
          {near.map((r) => (
            <Row
              key={r.project}
              to="/dashboard/budgets"
              title={r.project}
              note={`${formatHours(r.usedHours)} of ${formatHours(r.monthlyHours)} this month`}
              end={<Badge tone={r.pct >= 100 ? 'bad' : 'warn'}>{r.pct >= 100 ? `Over budget, ${r.pct}%` : `${r.pct}% used`}</Badge>}
            />
          ))}
        </ul>
      );
    }
  }
  return <Card title="Budgets close to their limit" actions={see}>{content}</Card>;
}

/** What needs the person now: this week's time, meetings to review, what is next, budgets. */
export default function TodayPage({ meetings, onMeetingsChanged }) {
  const [budgets, setBudgets] = useState(() => kept('/budgets/overview') || null);
  const [hasProject, setHasProject] = useState(false);
  const isNew = meetings.length === 0;

  useEffect(() => {
    let gone = false;
    api('/budgets/overview').then(({ rows = [] }) => ({ rows }), (e) => ({ failed: e.message })).then((b) => { if (!gone) setBudgets(b); });
    return () => { gone = true; };
  }, [meetings]);
  useEffect(() => {
    if (!isNew) return undefined;
    let gone = false;
    // Only ticks off a step; without an answer the step stays open.
    api('/projects').then(({ projects = [] }) => { if (!gone) setHasProject(projects.length > 0); }, () => {});
    return () => { gone = true; };
  }, [isNew]);

  const now = new Date();
  const date = now.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });

  if (isNew) {
    return (
      <div className="ui-stack">
        <PageHeader title="Today" description={`${date}. Three steps, and this page shows what needs you each day.`} />
        <FirstSteps hasProject={hasProject} hasBudget={Boolean(budgets?.rows?.some((r) => r.monthlyHours > 0))} />
        <Card title="Look around first"><ExampleData onChanged={onMeetingsChanged} /></Card>
      </div>
    );
  }

  const week = inPeriod(meetings, 'week', now);
  const { held, planned } = heldAndPlanned(week, now);
  const lastWeek = sumHours(inWeeks(meetings, weekStart(now, -1)));
  const review = meetings.filter((m) => m.status === 'needs_review');
  const next = nextMeetings(meetings, MOST, now);

  return (
    <div className="ui-stack">
      <PageHeader title="Today" description={date} />
      <ExampleNote onChanged={onMeetingsChanged} />

      <section aria-labelledby="week-time" className="time-hero">
        <h2 id="week-time" className="ui-stat-label">Person-hours in meetings this week</h2>
        <Link className="time-hero-number" to="/dashboard/command-center?period=week" aria-label={`${formatHours(sumHours(week))} this week, see the meetings`}>
          {formatHours(sumHours(week))}
        </Link>
        <p className="ui-note">
          {planned > 0 && `${formatHours(held)} so far, ${formatHours(planned)} still planned. `}
          Last week: <Link className="ui-link" to={`/dashboard/command-center?period=${dayKey(weekStart(now, -1))}`}>{formatHours(lastWeek)}</Link>.
          {' '}One person-hour is one person in a meeting for an hour.
        </p>
      </section>

      <div className="time-two">
        <Card title={`Meetings to review${review.length ? ` (${review.length})` : ''}`} actions={review.length > 0 && <Link className="ui-link" to="/dashboard/attribution">Review all</Link>}>
          {review.length === 0 ? <p className="ui-note">Nothing to review. Every meeting has a project you agreed with.</p> : (
            <ul className="time-list">
              {review.slice(0, MOST).map((m) => (
                <Row
                  key={m.id}
                  to="/dashboard/attribution"
                  title={m.title || 'Untitled meeting'}
                  note={projectOf(m) === NO_PROJECT ? 'No project yet' : `Suggested project: ${projectOf(m)}`}
                  end={<span className="time-end">{formatHours(m.hours)}</span>}
                />
              ))}
            </ul>
          )}
        </Card>

        <Card title="Next meetings" actions={<Link className="ui-link" to="/dashboard/calendar">Calendar</Link>}>
          {next.length === 0 ? <p className="ui-note">No meetings are planned.</p> : (
            <ul className="time-list">
              {next.map((m) => (
                <Row
                  key={m.id}
                  to={`/dashboard/calendar?day=${dayKey(new Date(m.start_time))}`}
                  title={m.title || 'Untitled meeting'}
                  note={whenOf(m.start_time, now)}
                  end={<span className="time-end">{m.duration}</span>}
                />
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Budgets budgets={budgets} />
    </div>
  );
}
