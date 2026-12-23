import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Loader2, Plus, Trash2 } from 'lucide-react';
import CalendarConnection from './components/CalendarConnection.jsx';
import Modal, { CloseButton } from './components/Modal.jsx';
import { api } from './utils/api.js';
import { confirmAction, showError, showSuccess } from './utils/feedback.js';
import { localDay } from './utils/localDay.js';
import { UNASSIGNED, duration, money } from './utils/meetings.js';
import './pages/HomePages.css';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const SHOWN_IN_A_DAY = 2;
const fromDay = (day) => new Date(`${day}T00:00`);
const sum = (meetings) => meetings.reduce((total, meeting) => total + meeting.cost, 0);

/** How a cost was worked out, so it can be checked by hand. */
function CostBreakdown({ rates, cost }) {
  const groups = new Map();
  for (const { name, rate, from } of rates.people) {
    const key = `${rate}|${from}`;
    groups.set(key, { rate, from, names: [...(groups.get(key)?.names || []), name] });
  }
  const label = { member: 'own rate', department: 'department rate', default: 'default rate' };
  return (
    <details className="cost-breakdown">
      <summary>How this cost was worked out</summary>
      <ul>
        {[...groups.values()].map(({ rate, from, names }) => (
          <li key={`${rate}${from}`}>{names.slice(0, 5).join(', ')}{names.length > 5 && ` and ${names.length - 5} more`}: {money(rate)}/h{names.length > 1 && ' each'} ({label[from]})</li>
        ))}
      </ul>
      <p>{duration(rates.minutes)} × {money(rates.hourlyTotal)}/h in total = <strong>{money(cost)}</strong></p>
    </details>
  );
}

function MeetingCard({ meeting, projects, onChanged }) {
  const [busy, setBusy] = useState(false);
  const run = async (action) => {
    setBusy(true);
    try { await action(); onChanged(); }
    catch (error) { showError(error.message); }
    finally { setBusy(false); }
  };
  const tag = (project) => run(async () => {
    const { alsoTagged } = await api(`/meetings/${meeting.id}/attribution`, { method: 'PUT', body: { aiProject: project } });
    showSuccess(alsoTagged ? `Saved, also for ${alsoTagged} more with the same title.` : 'Project saved.');
  });
  const remove = async () => {
    const message = meeting.isFromCalendar
      ? 'It is removed from your costs here and will not be imported again. Your Google Calendar does not change.'
      : 'It is removed from your costs.';
    if (await confirmAction({ title: `Remove "${meeting.title}"?`, message, confirmLabel: 'Remove' })) run(() => api(`/meetings/${meeting.id}`, { method: 'DELETE' }));
  };
  const isSplit = meeting.projectCosts.length > 1;
  const names = projects.filter((project) => project.status === 'active' || project.name === meeting.project).map((project) => project.name);

  return (
    <li className="meeting-card">
      <div className="meeting-card-head">
        <div>
          <h4>{meeting.title}</h4>
          <p className="home-meta">{meeting.time} · {meeting.duration} · {meeting.attendeeCount} {meeting.attendeeCount === 1 ? 'person' : 'people'}{meeting.isPlanned && ' · planned'}</p>
        </div>
        <strong className="meeting-cost">{money(meeting.cost)}</strong>
      </div>
      {isSplit && <p className="home-meta">Split: {meeting.projectCosts.map((part) => `${part.project} ${part.pct}% (${money(part.cost)})`).join(', ')}</p>}
      <div className="meeting-card-actions">
        <select aria-label={`Project for ${meeting.title}`} className="home-select" value={isSplit || meeting.project === UNASSIGNED ? '' : meeting.project} disabled={busy} onChange={(event) => tag(event.target.value)}>
          <option value="" disabled>{isSplit ? 'Split between projects' : 'Choose a project'}</option>
          {names.map((name) => <option key={name}>{name}</option>)}
        </select>
        {meeting.status === 'needs_review' && <span className="home-chip amber">Needs review</span>}
        <button type="button" className="home-btn" aria-label={`Remove ${meeting.title}`} onClick={remove} disabled={busy}><Trash2 size={14} /></button>
      </div>
      {meeting.rates && <CostBreakdown rates={meeting.rates} cost={meeting.cost} />}
    </li>
  );
}

function LogMeeting({ day, projects, onClose, onSaved }) {
  const [form, setForm] = useState({ title: '', day, time: '10:00', minutes: '30', project: '', others: '1' });
  const [team, setTeam] = useState([]);
  const [chosen, setChosen] = useState(new Set());
  const [saving, setSaving] = useState(false);
  useEffect(() => { api('/team').then(({ members }) => setTeam(members), () => {}); }, []);
  const field = (name) => ({ value: form[name], onChange: (event) => setForm({ ...form, [name]: event.target.value }) });
  const toggle = (id) => setChosen((before) => {
    const next = new Set(before);
    if (!next.delete(id)) next.add(id);
    return next;
  });

  const save = async (event) => {
    event.preventDefault();
    const people = team.filter((member) => chosen.has(member.id)).map(({ name, email, dept }) => ({ name, email: email || undefined, dept: dept || undefined }));
    const others = Array.from({ length: Number(form.others) || 0 }, (_, index) => ({ name: `Guest ${index + 1}` }));
    if (!people.length && !others.length) { showError('Add at least one person.'); return; }
    setSaving(true);
    try {
      const { meeting } = await api('/meetings', { method: 'POST', body: {
        title: form.title, startTime: new Date(`${form.day}T${form.time}`).toISOString(), durationMinutes: Number(form.minutes),
        attendees: [...people, ...others], project: form.project || undefined,
      } });
      showSuccess(`Meeting saved. It cost ${money(meeting.cost)}.`);
      onSaved(form.day);
    } catch (error) {
      showError(error.message);
      setSaving(false);
    }
  };

  return (
    <Modal label="Log a meeting" onClose={onClose}>
      <form className="glass-panel modal-content cost-form" onSubmit={save}>
        <div className="modal-header">
          <h3 className="modal-title">Log a meeting</h3>
          <CloseButton className="modal-close-btn" onClick={onClose} />
        </div>
        <label>Title<input className="home-input" required maxLength={500} data-autofocus {...field('title')} /></label>
        <div className="cost-form-row">
          <label>Date<input className="home-input" type="date" required {...field('day')} /></label>
          <label>Start<input className="home-input" type="time" required {...field('time')} /></label>
          <label>Minutes<input className="home-input" type="number" min="1" max="1440" required {...field('minutes')} /></label>
        </div>
        {team.length > 0 && (
          <fieldset>
            <legend>Team members</legend>
            {team.map((member) => (
              <label key={member.id} className="cost-check">
                <input type="checkbox" checked={chosen.has(member.id)} onChange={() => toggle(member.id)} /> {member.name}
              </label>
            ))}
          </fieldset>
        )}
        <label>{team.length ? 'Other people (default rate)' : 'People'}<input className="home-input" type="number" min="0" max="200" required {...field('others')} /></label>
        <label>Project
          <select className="home-select" {...field('project')}>
            <option value="">Choose from the title</option>
            {projects.filter((project) => project.status === 'active').map((project) => <option key={project.id}>{project.name}</option>)}
          </select>
        </label>
        <div className="modal-footer">
          <button type="button" className="home-btn" onClick={onClose}>Cancel</button>
          <button type="submit" className="home-btn primary" disabled={saving}>{saving && <Loader2 size={14} className="spin" />} Save meeting</button>
        </div>
      </form>
    </Modal>
  );
}

export default function CalendarView({ meetings, projects, onChanged }) {
  const today = localDay(new Date());
  const [selected, setSelected] = useState(today);
  const [month, setMonth] = useState(today.slice(0, 7));
  const [logging, setLogging] = useState(false);

  const byDay = useMemo(() => {
    const days = new Map();
    // Meetings come newest first; a day reads from morning to evening.
    for (const meeting of [...meetings].reverse()) if (meeting.day) days.set(meeting.day, [...(days.get(meeting.day) || []), meeting]);
    return days;
  }, [meetings]);

  const first = fromDay(`${month}-01`);
  const length = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const cells = [...Array((first.getDay() + 6) % 7).fill(null), ...Array.from({ length }, (_, index) => `${month}-${String(index + 1).padStart(2, '0')}`)];
  const move = (step) => setMonth(localDay(new Date(first.getFullYear(), first.getMonth() + step, 1)).slice(0, 7));
  const open = (day) => { setSelected(day); setMonth(day.slice(0, 7)); };

  const monthMeetings = cells.filter(Boolean).flatMap((day) => byDay.get(day) || []);
  const planned = sum(monthMeetings.filter((meeting) => meeting.isPlanned));
  const chosen = byDay.get(selected) || [];

  return (
    <div className="home-page">
      <div className="home-head cost-head">
        <div>
          <h2>Calendar</h2>
          <p>Every meeting and what it costs.</p>
        </div>
        <button type="button" className="home-btn primary" onClick={() => setLogging(true)}><Plus size={14} /> Log a meeting</button>
      </div>
      <div className="home-card"><CalendarConnection onChanged={onChanged} /></div>

      <div className="split-grid">
        <section className="home-card" aria-label="Month">
          <div className="month-head">
            <h3>{first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h3>
            <div className="home-actions">
              <button type="button" className="home-btn" aria-label="Previous month" onClick={() => move(-1)}><ChevronLeft size={16} /></button>
              <button type="button" className="home-btn" onClick={() => open(today)}>Today</button>
              <button type="button" className="home-btn" aria-label="Next month" onClick={() => move(1)}><ChevronRight size={16} /></button>
            </div>
          </div>
          <p className="home-meta">{money(sum(monthMeetings) - planned)} spent{planned > 0 && `, ${money(planned)} planned`} · {monthMeetings.length} {monthMeetings.length === 1 ? 'meeting' : 'meetings'}</p>
          <div className="month-grid" aria-hidden="true">{WEEKDAYS.map((name) => <span key={name} className="month-weekday">{name}</span>)}</div>
          <div className="month-grid">
            {cells.map((day, index) => {
              if (!day) return <span key={`empty-${index}`} />;
              const list = byDay.get(day) || [];
              const label = `${fromDay(day).toLocaleDateString(undefined, { month: 'long', day: 'numeric' })}, ${list.length ? `${list.length} ${list.length === 1 ? 'meeting' : 'meetings'}, ${money(sum(list))}` : 'no meetings'}`;
              return (
                <button key={day} type="button" className={`plain-button small-target month-day${day === today ? ' today' : ''}`} aria-pressed={day === selected} aria-current={day === today ? 'date' : undefined} onClick={() => setSelected(day)}>
                  <span className="visually-hidden">{label}</span>
                  <span className="month-number" aria-hidden="true">{Number(day.slice(8))}</span>
                  {list.slice(0, SHOWN_IN_A_DAY).map((meeting) => <span key={meeting.id} className={`month-meeting${meeting.status === 'needs_review' ? ' review' : ''}`}>{meeting.title}</span>)}
                  {list.length > SHOWN_IN_A_DAY && <span className="month-more">+{list.length - SHOWN_IN_A_DAY} more</span>}
                  {list.length > 0 && <span className="month-count" aria-hidden="true">{list.length}</span>}
                </button>
              );
            })}
          </div>
        </section>

        <section className="home-card" aria-label="Selected day">
          <h3>{fromDay(selected).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</h3>
          {chosen.length === 0
            ? <p className="home-empty">No meetings on this day.</p>
            : <><p className="home-meta">{money(sum(chosen))} in total</p><ul className="meeting-list">{chosen.map((meeting) => <MeetingCard key={meeting.id} meeting={meeting} projects={projects} onChanged={onChanged} />)}</ul></>}
        </section>
      </div>

      {logging && <LogMeeting day={selected} projects={projects} onClose={() => setLogging(false)} onSaved={(day) => { setLogging(false); open(day); onChanged(); }} />}
    </div>
  );
}
