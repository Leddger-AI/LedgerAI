import { useState, useMemo } from 'react';
import { FileText, Download, Printer } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Cell, PieChart, Pie } from 'recharts';
import './pages/HomePages.css';
import { PageHeader } from './ui';
import { hoursFor, isIn, partsOf, projectLabel } from './app/meetingTime.js';

const COLORS = ['var(--teal)', 'var(--accent)', 'var(--warn-bright)', 'var(--indigo)', 'var(--ink-3)', 'var(--bad-bright)'];
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const fmtH = (h) => `${(Number(h) || 0).toLocaleString(undefined, { maximumFractionDigits: 1 })} h`;

/**
 * Reports over the user's own meetings, measured in person-hours.
 * Filters and charts only ever reflect real data.
 */
export default function ReportsView({ meetings = [] }) {
  const [projectFilter, setProjectFilter] = useState('All');
  const [minConfidence, setMinConfidence] = useState(0);
  const [dateRange, setDateRange] = useState('This Month');

  const projectOptions = useMemo(
    () => [...new Set(meetings.flatMap((m) => partsOf(m).map((p) => p.project)))].sort(),
    [meetings],
  );

  const filtered = useMemo(() => {
    const now = new Date();
    let cutoff = null;
    let until = null; // exclusive end, so meetings scheduled later aren't counted
    if (dateRange === 'Last 7 Days') { cutoff = now.getTime() - 7 * 86400000; until = now.getTime(); }
    else if (dateRange === 'Last 30 Days') { cutoff = now.getTime() - 30 * 86400000; until = now.getTime(); }
    else if (dateRange === 'This Month') {
      cutoff = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
      until = new Date(now.getFullYear(), now.getMonth() + 1, 1).getTime();
    }
    return meetings.filter((m) => {
      if (projectFilter !== 'All' && !isIn(m, projectFilter)) return false;
      if ((Number(m.confidence) || 0) < minConfidence) return false;
      if (cutoff !== null) {
        const d = m.start_time ? new Date(m.start_time).getTime() : NaN;
        if (Number.isNaN(d) || d < cutoff || d >= until) return false;
      }
      return true;
      // A split meeting counts with the share of the chosen project.
    }).map((m) => (projectFilter === 'All' ? m : { ...m, hours: hoursFor(m, projectFilter), split: [{ project: projectFilter, pct: 100 }] }));
  }, [meetings, projectFilter, minConfidence, dateRange]);

  const byProject = useMemo(() => {
    const acc = {};
    filtered.forEach((m) => partsOf(m).forEach(({ project }) => { acc[project] = (acc[project] || 0) + hoursFor(m, project); }));
    return Object.entries(acc).map(([name, value]) => ({ name, value: Math.round(value * 10) / 10 }));
  }, [filtered]);

  const byWeekday = useMemo(() => {
    const acc = Object.fromEntries(DAYS.map((d) => [d, 0]));
    filtered.forEach((m) => {
      const d = m.start_time ? new Date(m.start_time) : null;
      if (!d || Number.isNaN(d.getTime())) return;
      acc[DAYS[(d.getDay() + 6) % 7]] += Number(m.hours) || 0;
    });
    return DAYS.map((day) => ({ day, hours: Math.round(acc[day] * 10) / 10 }));
  }, [filtered]);

  const totalHours = filtered.reduce((a, m) => a + (Number(m.hours) || 0), 0);
  const avgConfidence = filtered.length
    ? Math.round(filtered.reduce((a, m) => a + (Number(m.confidence) || 0), 0) / filtered.length)
    : null;

  const exportCSV = () => {
    const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = ['Meeting,Project,Person-hours,Confidence,Duration,Attendees,Start'];
    filtered.forEach((m) => {
      lines.push([q(m.title), q(projectLabel(m)), m.hours, m.confidence, q(m.duration), m.attendeeCount, q(m.start_time || '')].join(','));
    });
    const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ledgerai-meeting-time-${dateRange.replace(/ /g, '-').toLowerCase()}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  if (meetings.length === 0) {
    return (
      <div className="home-page">
        <PageHeader title="Reports" description="Meeting-time reports across your projects." />
        <div className="home-card">
          <div className="home-empty">
            <FileText size={28} style={{ color: 'var(--ink-3)' }} aria-hidden="true" />
            <p>No meetings yet, so there&apos;s nothing to report. Add or time a meeting to see reports here.</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="home-page">
      <PageHeader
        title="Reports"
        description="Meeting time across your projects, in person-hours."
        actions={<><button type="button" className="home-btn" onClick={exportCSV} disabled={filtered.length === 0}><Download size={14} /> Export CSV</button>
          <button type="button" className="home-btn" onClick={() => window.print()}><Printer size={14} /> Print / PDF</button></>}
      />

      <div className="home-card home-form-grid" role="group" aria-label="Report filters">
        <label className="filter-label">
          Project
          <select className="home-select" value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)}>
            <option value="All">All projects</option>
            {projectOptions.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </label>
        <label className="filter-label">
          Date range
          <select className="home-select" value={dateRange} onChange={(e) => setDateRange(e.target.value)}>
            <option>Last 7 Days</option>
            <option>Last 30 Days</option>
            <option>This Month</option>
            <option>All Time</option>
          </select>
        </label>
        <label className="filter-label">
          Min AI confidence: {minConfidence}%
          <input type="range" min="0" max="100" value={minConfidence} onChange={(e) => setMinConfidence(Number(e.target.value))} style={{ accentColor: 'var(--teal)' }} />
        </label>
      </div>

      <div className="home-stat-grid">
        <div className="home-card home-stat"><span className="home-meta">Meeting time</span><b>{fmtH(totalHours)}</b></div>
        <div className="home-card home-stat"><span className="home-meta">Meetings</span><b>{filtered.length}</b></div>
        <div className="home-card home-stat"><span className="home-meta">Average AI confidence</span><b>{avgConfidence === null ? '—' : `${avgConfidence}%`}</b></div>
      </div>

      {filtered.length === 0 ? (
        <div className="home-card"><div className="home-empty"><p>No meetings match these filters. Try a wider date range.</p></div></div>
      ) : (
        <>
          <div className="responsive-two-col">
            <div className="home-card" style={{ minWidth: 0 }}>
              <h3 className="home-title" style={{ marginBottom: '12px' }}>Meeting time by weekday</h3>
              <div style={{ height: 230 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={byWeekday} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
                    <XAxis dataKey="day" fontSize={11} stroke="var(--ink-4)" tickLine={false} />
                    <YAxis fontSize={11} stroke="var(--ink-4)" tickLine={false} allowDecimals />
                    <Tooltip formatter={(v) => [fmtH(v), 'Person-hours']} />
                    <Bar dataKey="hours" fill="var(--teal)" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div className="home-card" style={{ minWidth: 0 }}>
              <h3 className="home-title" style={{ marginBottom: '12px' }}>Share by project</h3>
              <div style={{ height: 170 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={byProject} dataKey="value" nameKey="name" innerRadius={45} outerRadius={75} paddingAngle={3}>
                      {byProject.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                    </Pie>
                    <Tooltip formatter={(v, n) => [fmtH(v), n]} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="legend-list">
                {byProject.map((p, i) => (
                  <li key={p.name}><span className="legend-dot" style={{ background: COLORS[i % COLORS.length] }} />{p.name}<b>{fmtH(p.value)}</b></li>
                ))}
              </ul>
            </div>
          </div>

          <div className="home-card">
            <h3 className="home-title" style={{ marginBottom: '8px' }}>Meetings</h3>
            <div className="table-scroll">
              <table className="simple-table">
                <thead><tr><th>Meeting</th><th>Project</th><th>Confidence</th><th>Duration</th><th>Attendees</th><th>Person-hours</th></tr></thead>
                <tbody>
                  {filtered.map((m) => (
                    <tr key={m.id}>
                      <td className="strong">{m.title}</td>
                      <td>{projectLabel(m)}</td>
                      <td>{m.confidence}%</td>
                      <td>{m.duration}</td>
                      <td>{m.attendeeCount}</td>
                      <td>{fmtH(m.hours)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
