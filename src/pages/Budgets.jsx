import { useState, useEffect, useCallback } from 'react';
import { Clock, Plus, Trash2, AlertTriangle } from 'lucide-react';
import { getAuthToken } from '../supabaseAuth';
import './HomePages.css';
import { PageHeader, Skeleton } from '../ui';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

/** 12.5 → "12.5 h" */
const fmtHours = (h) => `${(Number(h) || 0).toLocaleString(undefined, { maximumFractionDigits: 1 })} h`;

/**
 * Time budgets: a monthly limit on meeting time per project, in person-hours
 * (meeting length × attendees). LedgerAI is free and open source and never
 * tracks money.
 */
export default function Budgets() {
  const [rows, setRows] = useState([]);
  const [budgets, setBudgets] = useState([]);
  const [projects, setProjects] = useState([]);
  const [month, setMonth] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [project, setProject] = useState('');
  const [hours, setHours] = useState('');
  const [saving, setSaving] = useState(false);

  const fetchAll = useCallback(async () => {
    setError(null);
    try {
      const token = await getAuthToken();
      if (!token) { setError('Please sign in to see your time budgets.'); return; }
      const headers = { Authorization: `Bearer ${token}` };
      const [bRes, oRes, pRes] = await Promise.all([
        fetch(`${API_BASE_URL}/api/budgets`, { headers }),
        fetch(`${API_BASE_URL}/api/budgets/overview`, { headers }),
        fetch(`${API_BASE_URL}/api/projects`, { headers }).catch(() => null),
      ]);
      if (bRes.ok) setBudgets((await bRes.json()).budgets || []);
      if (oRes.ok) {
        const d = await oRes.json();
        setRows(d.rows || []);
        setMonth(d.month || '');
      }
      if (pRes?.ok) setProjects((await pRes.json()).projects || []);
      if (!oRes.ok && !bRes.ok) setError('Could not load time budgets.');
    } catch {
      setError('Could not load time budgets.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(fetchAll, 0);
    return () => clearTimeout(t);
  }, [fetchAll]);

  const save = async (e) => {
    e?.preventDefault();
    if (!project.trim() || hours === '') return;
    setSaving(true);
    try {
      const token = await getAuthToken();
      const res = await fetch(`${API_BASE_URL}/api/budgets`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ project: project.trim(), monthlyHours: Number(hours) }),
      });
      if (!res.ok) throw new Error('Failed');
      setProject('');
      setHours('');
      fetchAll();
    } catch {
      setError('Could not save the time budget.');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (row) => {
    const match = budgets.find((b) => b.project === row.project);
    if (!match) return;
    try {
      const token = await getAuthToken();
      await fetch(`${API_BASE_URL}/api/budgets/${match._id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      fetchAll();
    } catch {
      setError('Could not delete the time budget.');
    }
  };

  if (loading) {
    return <div className="home-page"><PageHeader title="Time budgets" /><Skeleton label="Loading time budgets" /></div>;
  }

  return (
    <div className="home-page">
      <PageHeader
        title="Time budgets"
        description={`Set how many meeting hours each project may use per month, in person-hours (meeting length × attendees).${month ? ` This month: ${month} (UTC).` : ''}`}
      />
      {error && <div className="ea-test-status error"><AlertTriangle size={14} />{error}</div>}

      <form className="home-card" onSubmit={save}>
        <div className="home-row home-row-wrap">
          <Clock size={16} style={{ color: 'var(--teal-dark)', flexShrink: 0 }} aria-hidden="true" />
          <label className="sr-only" htmlFor="budget-project">Project</label>
          <input
            id="budget-project"
            className="home-input"
            list="budget-project-options"
            value={project}
            onChange={(e) => setProject(e.target.value)}
            placeholder="Project name"
            style={{ flex: 2 }}
          />
          <datalist id="budget-project-options">
            {projects.map((p) => <option key={p._id} value={p.name} />)}
          </datalist>
          <label className="sr-only" htmlFor="budget-hours">Monthly hours</label>
          <input
            id="budget-hours"
            className="home-input"
            type="number"
            min="0"
            step="0.5"
            inputMode="decimal"
            value={hours}
            onChange={(e) => setHours(e.target.value)}
            placeholder="Hours per month"
            style={{ flex: 1 }}
          />
          <div className="home-actions">
            <button type="submit" className="home-btn primary" disabled={saving || !project.trim() || hours === ''}>
              <Plus size={14} /> {saving ? 'Saving…' : 'Set budget'}
            </button>
          </div>
        </div>
      </form>

      <div className="home-card">
        {rows.length === 0 ? (
          <div className="home-empty">
            No time budgets or meetings this month yet. Set a monthly hour budget above to start tracking.
          </div>
        ) : rows.map((r) => {
          const used = Number(r.usedHours) || 0;
          const cap = Number(r.monthlyHours) || 0;
          const pct = Number(r.pct) || 0;
          const tone = cap > 0 ? (pct >= 100 ? 'red' : pct >= 80 ? 'amber' : '') : '';
          return (
            <div key={r.project} style={{ padding: '12px 0', borderTop: '1px solid var(--line)' }}>
              <div className="home-row" style={{ borderTop: 'none', padding: '0 0 8px 0' }}>
                <div style={{ minWidth: 0 }}>
                  <div className="home-title">{r.project}</div>
                  <div className="home-meta">
                    {fmtHours(used)} used{cap > 0 ? ` of ${fmtHours(cap)}` : ' · no budget set'}
                  </div>
                </div>
                <div className="home-actions">
                  {cap > 0 && <span className={`home-chip ${tone || 'teal'}`}>{pct}%</span>}
                  {cap > 0 && pct >= 100 && <span className="home-chip red">Over budget</span>}
                  {cap > 0 && (
                    <button type="button" className="home-btn" onClick={() => remove(r)} aria-label={`Delete time budget for ${r.project}`}>
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>
              {cap > 0 && (
                <div className="home-bar"><div className={`home-fill ${tone}`} style={{ width: `${Math.min(100, pct)}%` }} /></div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
