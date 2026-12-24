import { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Calendar as CalendarIcon, Clock, Plus, X, ChevronLeft, ChevronRight, Users, Loader2, AlertTriangle } from 'lucide-react';
import { getAuthToken } from './supabaseAuth';
import CalendarConnection from './components/CalendarConnection.jsx';
import './pages/HomePages.css';
import './CalendarView.css';
import { PageHeader } from './ui';
import { parseDay } from './app/meetingTime.js';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const PALETTE = ['var(--teal)', 'var(--accent)', 'var(--indigo)', 'var(--warn-bright)', 'var(--bad-bright)', 'var(--ink-3)'];

const pad = (n) => String(n).padStart(2, '0');
const toDateInput = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fmtH = (h) => `${(Number(h) || 0).toLocaleString(undefined, { maximumFractionDigits: 1 })} h`;

/** Stable colour per project name so the same project always looks the same */
const colorFor = (name = '') => {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return PALETTE[h % PALETTE.length];
};

/**
 * Month calendar of the user's own meetings. New meetings are saved to the
 * user's account (not just shown on screen) and measured in person-hours.
 */
export default function CalendarView({ meetings = [], onAddMeeting, onMeetingsChanged }) {
  const today = new Date();
  // Today and Time overview link here with the day to show.
  const wanted = parseDay(useSearchParams()[0].get('day'));
  const [viewDate, setViewDate] = useState(() => new Date((wanted || today).getFullYear(), (wanted || today).getMonth(), 1));
  const [selectedDay, setSelectedDay] = useState(wanted ? wanted.getDate() : null);
  const [showForm, setShowForm] = useState(false);
  const [projects, setProjects] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [form, setForm] = useState(() => ({
    title: '', date: toDateInput(today), time: '10:00', minutes: '30', attendees: '2', project: '',
  }));

  useEffect(() => {
    (async () => {
      try {
        const token = await getAuthToken();
        if (!token) return;
        const res = await fetch(`${API_BASE_URL}/api/projects`, { headers: { Authorization: `Bearer ${token}` } });
        if (res.ok) setProjects((await res.json()).projects || []);
      } catch { /* project list is optional */ }
    })();
  }, []);

  const viewYear = viewDate.getFullYear();
  const viewMonth = viewDate.getMonth();
  const monthLabel = viewDate.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

  // Meetings in the visible month, keyed by day of month
  const byDay = useMemo(() => {
    const map = {};
    for (const m of meetings) {
      const d = m.start_time ? new Date(m.start_time) : null;
      if (!d || Number.isNaN(d.getTime())) continue;
      if (d.getFullYear() !== viewYear || d.getMonth() !== viewMonth) continue;
      (map[d.getDate()] ||= []).push(m);
    }
    Object.values(map).forEach((list) => list.sort((a, b) => new Date(a.start_time) - new Date(b.start_time)));
    return map;
  }, [meetings, viewYear, viewMonth]);

  const undated = meetings.filter((m) => !m.start_time).length;
  const monthHours = Object.values(byDay).flat().reduce((a, m) => a + (Number(m.hours) || 0), 0);

  const cells = useMemo(() => {
    const out = [];
    const offset = (new Date(viewYear, viewMonth, 1).getDay() + 6) % 7; // Monday-first
    for (let i = 0; i < offset; i++) out.push(null);
    const days = new Date(viewYear, viewMonth + 1, 0).getDate();
    for (let d = 1; d <= days; d++) out.push(d);
    return out;
  }, [viewYear, viewMonth]);

  const isToday = (d) => d === today.getDate() && viewMonth === today.getMonth() && viewYear === today.getFullYear();

  const changeMonth = (delta) => {
    // Functional update so quick repeated clicks each move one month
    setViewDate((v) => new Date(v.getFullYear(), v.getMonth() + delta, 1));
    setSelectedDay(null);
  };

  const openFormFor = (day) => {
    const d = day ? new Date(viewYear, viewMonth, day) : today;
    setForm((f) => ({ ...f, date: toDateInput(d) }));
    setShowForm(true);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    const start = new Date(`${form.date}T${form.time || '00:00'}`);
    if (Number.isNaN(start.getTime())) { setError('Please pick a valid date and time.'); return; }
    const minutes = Math.max(1, Number(form.minutes) || 30);
    setSaving(true);
    setError(null);
    try {
      await onAddMeeting({
        title: form.title.trim(),
        startTime: start.toISOString(),
        endTime: new Date(start.getTime() + minutes * 60000).toISOString(),
        durationMinutes: minutes,
        attendeesCount: Math.max(1, Number(form.attendees) || 1),
        project: form.project,
      });
      setShowForm(false);
      setForm((f) => ({ ...f, title: '' }));
      setViewDate(new Date(start.getFullYear(), start.getMonth(), 1));
      setSelectedDay(start.getDate());
    } catch {
      setError('Could not save the meeting. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const dayMeetings = selectedDay ? byDay[selectedDay] || [] : [];

  return (
    <div className="home-page">
      <PageHeader
        title="Calendar"
        description={`${monthLabel} · ${fmtH(monthHours)} of meetings${undated ? ` · ${undated} undated meeting${undated === 1 ? '' : 's'} not shown` : ''}`}
        actions={<><button type="button" className="home-btn" onClick={() => changeMonth(-1)} aria-label="Previous month"><ChevronLeft size={16} /></button>
          <button type="button" className="home-btn" onClick={() => { setViewDate(new Date(today.getFullYear(), today.getMonth(), 1)); setSelectedDay(today.getDate()); }}>Today</button>
          <button type="button" className="home-btn" onClick={() => changeMonth(1)} aria-label="Next month"><ChevronRight size={16} /></button>
          <button type="button" className="home-btn primary" onClick={() => openFormFor(selectedDay)}><Plus size={14} /> Add meeting</button></>}
      />

      <div className="home-card"><CalendarConnection onChanged={onMeetingsChanged} /></div>

      {error && <div className="ea-test-status error"><AlertTriangle size={14} />{error}</div>}

      {showForm && (
        <form className="home-card home-form" onSubmit={submit}>
          <div className="home-head-actions">
            <h3 className="home-title">Add meeting</h3>
            <button type="button" className="home-btn" onClick={() => setShowForm(false)} aria-label="Close form"><X size={14} /></button>
          </div>
          <div className="home-form-grid">
            <label className="home-form-wide">Title<input className="home-input" value={form.title} onChange={set('title')} required placeholder="e.g. Sprint planning" /></label>
            <label>Date<input className="home-input" type="date" value={form.date} onChange={set('date')} required /></label>
            <label>Start time<input className="home-input" type="time" value={form.time} onChange={set('time')} required /></label>
            <label>Length (minutes)<input className="home-input" type="number" min="1" step="1" inputMode="numeric" value={form.minutes} onChange={set('minutes')} required /></label>
            <label>Attendees<input className="home-input" type="number" min="1" value={form.attendees} onChange={set('attendees')} required /></label>
            <label>
              Project
              <select className="home-select" value={form.project} onChange={set('project')}>
                <option value="">Let AI suggest</option>
                {projects.map((p) => <option key={p._id} value={p.name}>{p.name}</option>)}
              </select>
            </label>
          </div>
          <div className="home-actions">
            <button type="submit" className="home-btn primary" disabled={saving || !form.title.trim()}>
              {saving ? <Loader2 size={14} className="spin" /> : <Plus size={14} />} Save meeting
            </button>
          </div>
        </form>
      )}

      <div className="responsive-two-col">
        <div className="home-card" style={{ minWidth: 0 }}>
          <div className="cal-grid cal-weekdays" aria-hidden="true">
            {WEEKDAYS.map((d) => <span key={d}>{d}</span>)}
          </div>
          <div className="cal-grid" role="group" aria-label={monthLabel}>
            {cells.map((d, i) => {
              if (!d) return <span key={`e${i}`} className="cal-cell empty" />;
              const list = byDay[d] || [];
              return (
                <button
                  type="button"
                  key={d}
                  className={`cal-cell ${isToday(d) ? 'today' : ''} ${selectedDay === d ? 'selected' : ''}`}
                  onClick={() => setSelectedDay(d)}
                  aria-label={`${d} ${monthLabel}, ${list.length} meeting${list.length === 1 ? '' : 's'}`}
                  aria-pressed={selectedDay === d}
                  aria-current={isToday(d) ? 'date' : undefined}
                >
                  <span className="cal-daynum">{d}</span>
                  {list.length > 0 && (
                    <>
                      <span className="cal-chips">
                        {list.slice(0, 2).map((m) => (
                          <span key={m.id} className="cal-chip" style={{ borderLeftColor: colorFor(m.project) }}>{m.title}</span>
                        ))}
                        {list.length > 2 && <span className="cal-more">+{list.length - 2} more</span>}
                      </span>
                      <span className="cal-dots" aria-hidden="true">
                        {list.slice(0, 3).map((m) => <i key={m.id} style={{ background: colorFor(m.project) }} />)}
                      </span>
                    </>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="home-card" style={{ minWidth: 0 }}>
          {!selectedDay ? (
            <div className="home-empty">
              <CalendarIcon size={28} style={{ color: 'var(--ink-3)' }} aria-hidden="true" />
              <p>{meetings.length === 0 ? 'No meetings yet. Add your first meeting to start tracking time.' : 'Pick a day to see its meetings.'}</p>
            </div>
          ) : (
            <>
              <div className="home-head-actions" style={{ marginBottom: '8px' }}>
                <h3 className="home-title">{new Date(viewYear, viewMonth, selectedDay).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</h3>
                <button type="button" className="home-btn" onClick={() => openFormFor(selectedDay)}><Plus size={14} /> Add</button>
              </div>
              {dayMeetings.length === 0 ? (
                <p className="home-meta">No meetings on this day.</p>
              ) : dayMeetings.map((m) => (
                <div key={m.id} className="home-row" style={{ alignItems: 'flex-start' }}>
                  <span className="legend-dot" style={{ background: colorFor(m.project), marginTop: '6px' }} aria-hidden="true" />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="home-title" style={{ overflowWrap: 'anywhere' }}>{m.title}</div>
                    <div className="home-meta">
                      <Clock size={11} style={{ verticalAlign: '-1px' }} aria-hidden="true" /> {m.time} · {m.duration}
                      {' · '}<Users size={11} style={{ verticalAlign: '-1px' }} aria-hidden="true" /> {m.attendeeCount || 1}
                      {' · '}{fmtH(m.hours)}
                    </div>
                    <div className="home-meta">{m.project}{m.confidence ? ` · ${m.confidence}% AI confidence` : ''}</div>
                  </div>
                </div>
              ))}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
