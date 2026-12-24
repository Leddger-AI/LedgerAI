import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import { CalendarDays, Download, Printer } from 'lucide-react';
import { Bars, Button, Card, ChartCard, Columns, EmptyState, PageHeader, Select, Stat, Table } from '../ui';
import {
  REPORT_PERIODS, byProject, byWeekday, dayKey, formatHours, inPeriod, partsOf, projectLabel, projectName, startOf, sumHours,
} from '../app/meetingTime.js';
import { shortDate } from '../app/hiring.js';
import { datesOf, ofProject, overTime, summaryOf } from '../insights/report.js';
import { saveFile } from '../utils/api.js';
import { csvFile } from '../utils/csv.js';
import './time.css';
import '../insights/insights.css';

const ROWS_SHOWN = 20;
const HOURS = { key: 'hours', label: 'Person-hours', number: true, render: (r) => r.text };
/** The numbers of a chart as a table. */
const tableOf = (label, items) => ({ rows: items, getKey: (r) => r.key, columns: [{ key: 'name', label, render: (r) => r.name }, HOURS] });

/** The year is only written when it is another one. */
const dayOf = (day, now) => (!day ? 'No date' : day.getFullYear() === now.getFullYear() ? day.toLocaleDateString([], { day: 'numeric', month: 'short' }) : shortDate(day));

/** Meeting time of one period, to read, print or save. ?period= and ?project= give it an address. */
export default function ReportsPage({ meetings }) {
  const [params, setParams] = useSearchParams();
  const [shown, setShown] = useState(ROWS_SHOWN);
  const [printing, setPrinting] = useState(false);
  useEffect(() => {
    // Paper has no "Show more", so every meeting is there before the page is printed.
    const before = () => flushSync(() => setPrinting(true));
    const after = () => setPrinting(false);
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    return () => { window.removeEventListener('beforeprint', before); window.removeEventListener('afterprint', after); };
  }, []);

  const header = (actions) => <PageHeader title="Reports" description="Meeting time in person-hours (length × attendees)." actions={actions} />;
  if (meetings.length === 0) {
    return (
      <div className="ui-stack">
        {header()}
        <EmptyState icon={CalendarDays} title="No meetings yet" action={<Button kind="primary" to="/dashboard/calendar">Open calendar</Button>}>
          Connect Google Calendar or add a meeting. The report is then written from your own meetings.
        </EmptyState>
      </div>
    );
  }

  const now = new Date();
  const period = REPORT_PERIODS.find((p) => p.id === params.get('period')) || REPORT_PERIODS[1];
  const names = [...new Set(meetings.flatMap((m) => partsOf(m).map((p) => p.project)))].sort((a, b) => a.localeCompare(b));
  const project = names.includes(params.get('project')) ? params.get('project') : '';
  const change = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    setParams(next, { replace: true });
    setShown(ROWS_SHOWN);
  };

  const list = inPeriod(ofProject(meetings, project), period.id, now).sort((a, b) => new Date(b.start_time || 0) - new Date(a.start_time || 0));
  const total = sumHours(list);
  const time = overTime(list, period.id, now);
  const projects = byProject(list).map((p) => ({ key: p.name, name: projectName(p.name), value: p.hours, text: `${formatHours(p.hours)}, ${total ? Math.round((p.hours / total) * 100) : 0}%` }));
  const days = byWeekday(list).map(({ name, hours }) => ({ key: name, name, label: name.slice(0, 3), value: hours, text: formatHours(hours) }));

  const saveCsv = () => saveFile(csvFile([
    ['Meeting', 'Project', 'Person-hours', 'AI confidence', 'Minutes', 'Attendees', 'Start'],
    ...list.map((m) => [m.title || '', projectLabel(m), Number(m.hours) || 0, m.confidence ?? '', m.minutes ?? '', m.attendeeCount || 1, m.start_time || '']),
  ]), `ledgerai-report-${period.id}-${dayKey(now)}.csv`);

  return (
    <div className="ui-stack">
      {header(list.length > 0 && <div className="ui-row no-print"><Button icon={Download} onClick={saveCsv}>Save as CSV</Button><Button kind="primary" icon={Printer} onClick={() => window.print()}>Print or save as PDF</Button></div>)}
      <div className="insights-filters no-print" role="group" aria-label="What the report is about">
        <Select label="Period" value={period.id} onChange={(e) => change('period', e.target.value)} options={REPORT_PERIODS.map((p) => ({ value: p.id, label: p.label }))} />
        <Select label="Project" value={project} onChange={(e) => change('project', e.target.value)} options={[{ value: '', label: 'All projects' }, ...names.map((name) => ({ value: name, label: projectName(name) }))]} />
      </div>

      <Card title={`${period.label}, ${datesOf(period.id, now)}`} className="insights-summary">
        <p className="print-only">{project ? projectName(project) : 'All projects'}. Made with LedgerAI on {shortDate(now)}.</p>
        {list.length === 0 ? <p>No meetings match. Choose another period or project.</p> : (
          <>
            <p data-summary>{summaryOf(meetings, period.id, project, now).join(' ').replace(/ h\b/g, '\u00a0h')}</p>
            <div className="time-stats">
              <Stat label="Person-hours" value={formatHours(total)} />
              <Stat label="Meetings" value={list.length.toLocaleString()} />
              <Stat label="Per meeting, on average" value={formatHours(total / list.length)} />
            </div>
          </>
        )}
      </Card>

      {list.length > 0 && (
        <>
          {time?.items.length > 1 && (
            <ChartCard title={`Per ${time.unit}`} table={tableOf(time.unit[0].toUpperCase() + time.unit.slice(1), time.items)}>
              <Columns label={`Person-hours per ${time.unit}`} items={time.items} everyValue={time.items.length <= 6} />
            </ChartCard>
          )}
          <div className="time-two">
            {!project && <ChartCard title="By project" table={tableOf('Project', projects)}><Bars items={projects} max={total} /></ChartCard>}
            <ChartCard title="By weekday" table={tableOf('Weekday', days)}><Columns label="Person-hours per weekday" items={days} everyValue /></ChartCard>
          </div>
          <section aria-labelledby="meetings" className="time-records">
            <h2 id="meetings" className="ui-card-title">Meetings in this report</h2>
            <Table
              caption="Meetings in this report, newest first" rows={printing ? list : list.slice(0, shown)} getKey={(m) => m.id}
              columns={[
                { key: 'title', label: 'Meeting', render: (m) => m.title || 'Untitled meeting' },
                { key: 'day', label: 'Day', tight: true, render: (m) => dayOf(startOf(m), now) },
                { key: 'project', label: 'Project', phone: false, render: projectLabel },
                { key: 'length', label: 'Length', phone: false, tight: true, render: (m) => m.duration },
                { key: 'people', label: 'Attendees', phone: false, number: true, render: (m) => m.attendeeCount || 1 },
                { key: 'hours', label: 'Person-hours', number: true, render: (m) => formatHours(m.hours) },
              ]}
            />
            {!printing && list.length > shown && <Button onClick={() => setShown(shown + ROWS_SHOWN)}>Show {Math.min(ROWS_SHOWN, list.length - shown)} more</Button>}
          </section>
        </>
      )}
    </div>
  );
}
