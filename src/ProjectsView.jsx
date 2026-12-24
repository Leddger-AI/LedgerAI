import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Briefcase, Clock, Plus, Edit2, Check, X, Loader2, AlertTriangle } from 'lucide-react';
import { getAuthToken } from './supabaseAuth';
import './pages/HomePages.css';
import { PageHeader, Skeleton } from './ui';
import { hoursFor, partsOf, projectLabel } from './app/meetingTime.js';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const fmtH = (h) => `${(Number(h) || 0).toLocaleString(undefined, { maximumFractionDigits: 1 })} h`;

/**
 * Projects: the user's own project codes, each with an optional monthly
 * meeting-time budget in person-hours. Shows only the user's real projects
 * and meetings — no sample data. LedgerAI never tracks money.
 */
export default function ProjectsView({ meetings = [], onUpdateMeetingProject }) {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editHours, setEditHours] = useState('');
  const [form, setForm] = useState({ name: '', code: '', lead: '', hours: '', description: '' });

  // The search box links here with the project to show.
  const wanted = useSearchParams()[0].get('project');
  const wantedRef = useRef(null);
  useEffect(() => {
    if (!loading) wantedRef.current?.scrollIntoView({ block: 'center' });
  }, [wanted, loading]);

  const load = useCallback(async () => {
    try {
      const token = await getAuthToken();
      if (!token) { setError('Please sign in to see your projects.'); return; }
      const res = await fetch(`${API_BASE_URL}/api/projects`, { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) throw new Error('load');
      const data = await res.json();
      setProjects((data.projects || []).map((p) => ({ ...p, id: p._id })));
    } catch {
      setError('Could not load projects.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  // Person-hours and meeting count per project, from the user's meetings
  // All-time totals per project, plus this month's hours (UTC month, the
  // same rule the Time budgets page and alerts use) for budget percentages.
  const stats = useMemo(() => {
    const now = new Date();
    const monthStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
    const monthEnd = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1);
    const out = {};
    for (const m of meetings) {
      const t = m.start_time ? new Date(m.start_time).getTime() : NaN;
      for (const { project: key } of partsOf(m)) {
        if (!out[key]) out[key] = { hours: 0, count: 0, monthHours: 0 };
        const h = hoursFor(m, key);
        out[key].hours += h;
        out[key].count += 1;
        if (!Number.isNaN(t) && t >= monthStart && t < monthEnd) out[key].monthHours += h;
      }
    }
    return out;
  }, [meetings]);

  const totalHours = projects.reduce((a, p) => a + (stats[p.name]?.hours || 0), 0);
  const totalBudget = projects.reduce((a, p) => a + (Number(p.budget) || 0), 0);

  const addProject = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.code.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const token = await getAuthToken();
      const res = await fetch(`${API_BASE_URL}/api/projects`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          name: form.name.trim(),
          code: form.code.trim(),
          lead: form.lead.trim(),
          monthlyHours: Number(form.hours) || 0,
          description: form.description.trim(),
        }),
      });
      if (!res.ok) throw new Error('save');
      setForm({ name: '', code: '', lead: '', hours: '', description: '' });
      setShowForm(false);
      load();
    } catch {
      setError('Could not save the project.');
    } finally {
      setSaving(false);
    }
  };

  const saveHours = async (p) => {
    const parsed = Number(editHours);
    if (!Number.isFinite(parsed) || parsed < 0) { setEditingId(null); return; }
    setProjects((list) => list.map((x) => (x.id === p.id ? { ...x, budget: parsed } : x)));
    setEditingId(null);
    try {
      const token = await getAuthToken();
      await fetch(`${API_BASE_URL}/api/projects/${p.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ monthlyHours: parsed }),
      });
    } catch {
      setError('Could not update the time budget.');
    }
  };

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  if (loading) {
    return <div className="home-page"><PageHeader title="Projects" /><Skeleton label="Loading projects" /></div>;
  }

  return (
    <div className="home-page">
      <PageHeader
        title="Projects"
        description="Your project codes and how much meeting time each one uses."
        actions={(
          <button type="button" className="home-btn primary" onClick={() => setShowForm((v) => !v)} aria-expanded={showForm}>
          {showForm ? <><X size={14} /> Cancel</> : <><Plus size={14} /> New project</>}
        </button>
        )}
      />

      {error && <div className="ea-test-status error"><AlertTriangle size={14} />{error}</div>}

      {projects.length > 0 && (
        <div className="home-stat-grid">
          <div className="home-card home-stat"><span className="home-meta">Projects</span><b>{projects.length}</b></div>
          <div className="home-card home-stat"><span className="home-meta">Meeting time</span><b>{fmtH(totalHours)}</b></div>
          <div className="home-card home-stat"><span className="home-meta">Monthly time budgets</span><b>{totalBudget > 0 ? fmtH(totalBudget) : '—'}</b></div>
        </div>
      )}

      {showForm && (
        <form className="home-card home-form" onSubmit={addProject}>
          <h3 className="home-title">New project</h3>
          <div className="home-form-grid">
            <label>Name<input className="home-input" value={form.name} onChange={set('name')} required placeholder="e.g. Website redesign" /></label>
            <label>Code<input className="home-input" value={form.code} onChange={set('code')} required placeholder="e.g. WEB-01" /></label>
            <label>Lead (optional)<input className="home-input" value={form.lead} onChange={set('lead')} placeholder="Who owns it" /></label>
            <label>Monthly time budget (hours, optional)<input className="home-input" type="number" min="0" step="0.5" inputMode="decimal" value={form.hours} onChange={set('hours')} placeholder="e.g. 40" /></label>
            <label className="home-form-wide">Description (optional)<textarea className="home-input" rows={2} value={form.description} onChange={set('description')} /></label>
          </div>
          <div className="home-actions">
            <button type="submit" className="home-btn primary" disabled={saving || !form.name.trim() || !form.code.trim()}>
              {saving ? <Loader2 size={14} className="spin" /> : <Check size={14} />} Save project
            </button>
          </div>
        </form>
      )}

      {projects.length === 0 ? (
        <div className="home-card">
          <div className="home-empty">
            <Briefcase size={28} style={{ color: 'var(--ink-3)' }} aria-hidden="true" />
            <p>You haven&apos;t created any projects yet. Create one to group meetings and track their time.</p>
            {!showForm && (
              <button type="button" className="home-btn primary" onClick={() => setShowForm(true)}><Plus size={14} /> New project</button>
            )}
          </div>
        </div>
      ) : (
        <div className="home-card-grid">
          {projects.map((p) => {
            const s = stats[p.name] || { hours: 0, count: 0, monthHours: 0 };
            const budget = Number(p.budget) || 0;
            // Same rule as Time budgets: this UTC month only, floored percent
            const pct = budget > 0 ? Math.floor((s.monthHours / budget) * 100) : 0;
            const tone = budget > 0 ? (pct >= 100 ? 'red' : pct >= 80 ? 'amber' : '') : '';
            return (
              <article
                key={p.id}
                ref={p.id === wanted ? wantedRef : undefined}
                className="home-card"
                aria-current={p.id === wanted ? 'true' : undefined}
                style={{ minWidth: 0, ...(p.id === wanted && { borderColor: 'var(--accent)' }) }}
              >
                <div className="home-row" style={{ borderTop: 'none', padding: 0 }}>
                  <div style={{ minWidth: 0 }}>
                    <div className="home-title" style={{ overflowWrap: 'anywhere' }}>{p.name}</div>
                    <div className="home-meta">{p.code}{p.lead ? ` · ${p.lead}` : ''}</div>
                  </div>
                  {budget > 0 && <span className={`home-chip ${tone || 'teal'}`}>{pct}%</span>}
                </div>
                {p.description && <p className="home-meta" style={{ margin: '8px 0 0' }}>{p.description}</p>}
                <div className="home-meta" style={{ marginTop: '12px', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                  <Clock size={13} aria-hidden="true" />
                  <span>{fmtH(s.monthHours)} this month · {fmtH(s.hours)} in {s.count} meeting{s.count === 1 ? '' : 's'} overall</span>
                  <span>·</span>
                  {editingId === p.id ? (
                    <span style={{ display: 'inline-flex', gap: '4px', alignItems: 'center' }}>
                      <label className="sr-only" htmlFor={`hours-${p.id}`}>Monthly time budget in hours</label>
                      <input
                        id={`hours-${p.id}`}
                        className="home-input"
                        type="number"
                        min="0"
                        step="0.5"
                        value={editHours}
                        onChange={(e) => setEditHours(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') saveHours(p); if (e.key === 'Escape') setEditingId(null); }}
                        style={{ width: '80px' }}
                        autoFocus
                      />
                      <button type="button" className="home-btn" onClick={() => saveHours(p)} aria-label="Save time budget"><Check size={14} /></button>
                      <button type="button" className="home-btn" onClick={() => setEditingId(null)} aria-label="Cancel"><X size={14} /></button>
                    </span>
                  ) : (
                    <button type="button" className="home-link" onClick={() => { setEditingId(p.id); setEditHours(String(budget || '')); }}>
                      {budget > 0 ? `budget ${fmtH(budget)}/month` : 'set a time budget'} <Edit2 size={11} aria-hidden="true" />
                    </button>
                  )}
                </div>
                {budget > 0 && (
                  <div className="home-bar" style={{ marginTop: '10px' }}>
                    <div className={`home-fill ${tone}`} style={{ width: `${Math.min(100, pct)}%` }} />
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {meetings.length > 0 && projects.length > 0 && (
        <div className="home-card">
          <h3 className="home-title" style={{ marginBottom: '8px' }}>Meetings by project</h3>
          <div className="table-scroll">
            <table className="simple-table">
              <thead>
                <tr><th>Meeting</th><th>Project</th><th>Duration</th><th>Attendees</th><th>Person-hours</th></tr>
              </thead>
              <tbody>
                {meetings.map((m) => (
                  <tr key={m.id}>
                    <td className="strong">{m.title}</td>
                    <td>
                      <label className="sr-only" htmlFor={`proj-${m.id}`}>Project for {m.title}</label>
                      <select
                        id={`proj-${m.id}`}
                        className="home-select"
                        value={!m.split && projects.some((p) => p.name === m.project) ? m.project : ''}
                        onChange={(e) => e.target.value && onUpdateMeetingProject(m, e.target.value)}
                      >
                        <option value="">{m.split ? projectLabel(m) : 'Unattributed'}</option>
                        {projects.map((p) => <option key={p.id} value={p.name}>{p.name}</option>)}
                      </select>
                    </td>
                    <td>{m.duration}</td>
                    <td>{m.attendeeCount}</td>
                    <td>{fmtH(m.hours)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
