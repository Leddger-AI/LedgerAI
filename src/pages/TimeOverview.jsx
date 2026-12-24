import { useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CalendarDays, X } from 'lucide-react';
import { Badge, Button, Card, EmptyState, PageHeader, Stat, Table } from '../ui';
import {
  NO_PROJECT, PERIODS, WEEKDAYS, byProject, byWeek, byWeekday, dayKey, formatHours, hoursFor, inPeriod, isIn, parseDay,
  projectLabel, sumHours, weekStart, weekdayOf,
} from '../app/meetingTime.js';
import './time.css';

const PROJECTS_SHOWN = 6;
const ROWS_SHOWN = 20;
const shortDay = (d) => d.toLocaleDateString([], { day: 'numeric', month: 'short' });
const projectName = (name) => (name === NO_PROJECT ? 'No project' : name);

/** One column per item; each is a button. The largest value is written above its column. */
function Columns({ label, items, onPick, everyValue = false }) {
  const max = Math.max(...items.map((i) => i.hours));
  const top = items.findLastIndex((i) => i.hours === max);
  return (
    <div role="group" aria-label={label} className={`time-cols${everyValue ? ' time-cols-all' : ''}`}>
      {items.map((item, i) => (
        <button
          key={item.key}
          type="button"
          className="time-col"
          aria-label={`${item.name}: ${formatHours(item.hours)}`}
          aria-pressed={item.picked}
          data-quiet={item.quiet || undefined}
          onClick={() => onPick(item)}
        >
          <span className="time-col-room">
            <span className={`time-col-value${max > 0 && i === top ? ' top' : ''}`}>{formatHours(item.hours)}</span>
            <span className="time-col-bar" style={{ height: `${max ? (item.hours / max) * 100 : 0}%` }} />
          </span>
          <span className="time-col-label">{item.label}</span>
        </button>
      ))}
    </div>
  );
}

/** A number that opens the meetings it was counted from. */
function Figure({ value, says, onClick }) {
  return <button type="button" className="time-figure" aria-label={`${value} ${says}, show the meetings`} onClick={onClick}>{value}</button>;
}

/** Where meeting time goes: per week, project and weekday, with the meetings behind every number. */
export default function TimeOverview({ meetings }) {
  const [params, setParams] = useSearchParams();
  const [allProjects, setAllProjects] = useState(false);
  const [shown, setShown] = useState(ROWS_SHOWN);
  const records = useRef(null);
  const now = new Date();

  const asked = params.get('period');
  const pickedWeek = parseDay(asked) && dayKey(weekStart(parseDay(asked)));
  const period = pickedWeek || (PERIODS.some((p) => p.id === asked) ? asked : '12-weeks');
  const project = params.get('project');
  const weekday = WEEKDAYS.includes(params.get('weekday')) ? params.get('weekday') : null;

  const change = (values) => {
    const next = new URLSearchParams(params);
    Object.entries(values).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)));
    setParams(next, { replace: true });
    setShown(ROWS_SHOWN);
  };
  /** Narrows the list of meetings and goes to it. */
  const showMeetings = (values) => {
    change({ project: null, weekday: null, ...values });
    records.current.scrollIntoView({ block: 'start' });
    records.current.focus({ preventScroll: true });
  };

  if (meetings.length === 0) {
    return (
      <div className="ui-stack">
        <PageHeader title="Time overview" description="Where your meeting time goes, in person-hours." />
        <EmptyState icon={CalendarDays} title="No meetings yet" action={<Button kind="primary" to="/dashboard/calendar">Open calendar</Button>}>
          Connect Google Calendar or add a meeting. This page then shows your time per week, project and weekday.
        </EmptyState>
      </div>
    );
  }

  const list = inPeriod(meetings, period, now);
  const projects = byProject(list);
  const most = Math.max(...projects.map((p) => p.hours), 0);
  const withoutProject = projects.find((p) => p.name === NO_PROJECT)?.hours || 0;
  const periodName = pickedWeek ? `Week of ${shortDay(parseDay(pickedWeek))}` : PERIODS.find((p) => p.id === period).label;
  const inTitle = periodName[0].toLowerCase() + periodName.slice(1);
  const weeksShown = PERIODS.find((p) => p.id === period)?.weeks || 12;

  const weeks = byWeek(meetings, 12, now).map(({ from, hours }, i) => {
    const key = dayKey(from);
    const picked = key === pickedWeek;
    return { key, hours, picked, label: shortDay(from), name: `Week of ${shortDay(from)}`, quiet: pickedWeek ? !picked : i < 12 - weeksShown };
  });
  const days = byWeekday(list).map(({ name, hours }) => ({
    key: name, name, hours, label: name.slice(0, 3), picked: weekday === name, quiet: Boolean(weekday) && weekday !== name,
  }));

  const rows = list
    .filter((m) => (!project || isIn(m, project)) && (!weekday || WEEKDAYS[weekdayOf(m)] === weekday))
    .sort((a, b) => new Date(b.start_time || 0) - new Date(a.start_time || 0));

  // With a project chosen, a split meeting counts with that project's share.
  const counted = (m) => (project ? hoursFor(m, project) : m.hours);

  return (
    <div className="ui-stack">
      <PageHeader title="Time overview" description="Where your meeting time goes, in person-hours (length × attendees)." />

      <div role="group" aria-label="Period" className="ui-row">
        {PERIODS.map((p) => (
          <Button key={p.id} kind={period === p.id ? 'primary' : 'secondary'} aria-pressed={period === p.id} onClick={() => change({ period: p.id })}>{p.label}</Button>
        ))}
        {pickedWeek && <Button kind="primary" icon={X} label={`${periodName}, show the last 12 weeks again`} onClick={() => change({ period: null })}>{periodName}</Button>}
      </div>

      <section className="time-stats" aria-label={`Totals, ${periodName}`}>
        <Stat label="Person-hours" value={<Figure value={formatHours(sumHours(list))} says="in total" onClick={() => showMeetings()} />} />
        <Stat label="Meetings" value={<Figure value={list.length.toLocaleString()} says={list.length === 1 ? 'meeting' : 'meetings'} onClick={() => showMeetings()} />} />
        <Stat label="Without a project" value={<Figure value={formatHours(withoutProject)} says="without a project" onClick={() => showMeetings({ project: NO_PROJECT })} />} />
      </section>

      <Card title="Per week, last 12 weeks">
        <Columns label="Person-hours per week" items={weeks} onPick={(w) => change({ period: w.picked ? null : w.key })} />
        <p className="ui-note">Choose a week to see only that week.</p>
      </Card>

      <div className="time-two">
        <Card title={`By project, ${inTitle}`} actions={<Link className="ui-link" to="/dashboard/budgets">Time budgets</Link>}>
          {projects.length === 0 && <p className="ui-note">No meetings in this period.</p>}
          <ul className="time-bars">
            {projects.slice(0, allProjects ? undefined : PROJECTS_SHOWN).map((p) => (
              <li key={p.name}>
                <button type="button" className="time-bar" aria-pressed={project === p.name} onClick={() => showMeetings({ project: project === p.name ? null : p.name })}>
                  <span className="time-bar-name">{projectName(p.name)}</span>
                  <span className="time-bar-value">{formatHours(p.hours)}</span>
                  <span className="time-bar-track" aria-hidden="true"><span style={{ width: `${most ? (p.hours / most) * 100 : 0}%` }} /></span>
                </button>
              </li>
            ))}
          </ul>
          {projects.length > PROJECTS_SHOWN && (
            <Button kind="quiet" onClick={() => setAllProjects(!allProjects)}>{allProjects ? 'Show fewer' : `Show all ${projects.length} projects`}</Button>
          )}
        </Card>
        <Card title={`By weekday, ${inTitle}`}>
          <Columns label="Person-hours per weekday" items={days} everyValue onPick={(d) => showMeetings({ weekday: d.picked ? null : d.key })} />
        </Card>
      </div>

      <section aria-labelledby="records" className="time-records">
        <div className="ui-row">
          <h2 id="records" ref={records} tabIndex={-1} className="ui-card-title">
            {rows.length.toLocaleString()} {rows.length === 1 ? 'meeting' : 'meetings'}, {formatHours(rows.reduce((sum, m) => sum + (Number(counted(m)) || 0), 0))}
          </h2>
          <Badge>{periodName}</Badge>
          {project && <Button icon={X} label={`${projectName(project)}, show every project`} onClick={() => change({ project: null })}>{projectName(project)}</Button>}
          {weekday && <Button icon={X} label={`${weekday}, show every weekday`} onClick={() => change({ weekday: null })}>{weekday}</Button>}
        </div>
        {rows.length === 0 ? <p className="ui-note">No meetings match. Choose a longer period or remove a filter.</p> : (
          <Table
            caption="Meetings behind the numbers above"
            rows={rows.slice(0, shown)}
            getKey={(m) => m.id}
            columns={[
              { key: 'title', label: 'Meeting', render: (m) => m.title || 'Untitled meeting' },
              {
                key: 'day', label: 'Day', tight: true,
                render: (m) => (m.start_time
                  ? <Link className="ui-link" to={`/dashboard/calendar?day=${dayKey(new Date(m.start_time))}`}>{shortDay(new Date(m.start_time))}</Link>
                  : 'No date'),
              },
              { key: 'project', label: 'Project', phone: false, render: projectLabel },
              { key: 'length', label: 'Length', phone: false, tight: true, render: (m) => m.duration },
              { key: 'people', label: 'Attendees', phone: false, number: true, render: (m) => m.attendeeCount || 1 },
              { key: 'hours', label: 'Person-hours', number: true, render: (m) => formatHours(counted(m)) },
            ]}
          />
        )}
        {rows.length > shown && <Button onClick={() => setShown(shown + ROWS_SHOWN)}>Show {Math.min(ROWS_SHOWN, rows.length - shown)} more</Button>}
      </section>
    </div>
  );
}
