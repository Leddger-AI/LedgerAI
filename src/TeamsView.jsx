import { useState, useMemo, useEffect, useCallback } from 'react';
import { Users, Plus, Trash2, Check, X, Loader2, AlertTriangle, Edit2 } from 'lucide-react';
import { getAuthToken } from './supabaseAuth';
import './pages/HomePages.css';
import { PageHeader, Skeleton } from './ui';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const fmtH = (h) => `${(Number(h) || 0).toLocaleString(undefined, { maximumFractionDigits: 1 })} h`;
const initials = (name = '') => name.trim().split(/\s+/).slice(0, 2).map((w) => w.charAt(0).toUpperCase()).join('') || '?';

/**
 * Team members the user added themselves, with the meeting hours they log.
 * No hourly rates or costs — LedgerAI is free and tracks time, not money.
 */
export default function TeamsView() {
  const [members, setMembers] = useState([]);
  const [savedDepts, setSavedDepts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [dept, setDept] = useState('All');
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editHours, setEditHours] = useState('');
  const [form, setForm] = useState({ name: '', email: '', role: '', dept: '', hours: '' });

  const load = useCallback(async () => {
    try {
      const token = await getAuthToken();
      if (!token) { setError('Please sign in to see your team.'); return; }
      const headers = { Authorization: `Bearer ${token}` };
      const [mRes, dRes] = await Promise.all([
        fetch(`${API_BASE_URL}/api/team-members`, { headers }),
        fetch(`${API_BASE_URL}/api/user/departments`, { headers }).catch(() => null),
      ]);
      if (!mRes.ok) throw new Error('load');
      setMembers(((await mRes.json()).members || []).map((m) => ({ ...m, id: m._id })));
      if (dRes?.ok) setSavedDepts((await dRes.json()).departments || []);
    } catch {
      setError('Could not load team members.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  // Departments come from Settings → Departments plus whatever members use
  const departments = useMemo(
    () => [...new Set([...savedDepts, ...members.map((m) => m.dept).filter(Boolean)])].sort(),
    [savedDepts, members],
  );
  // If the chosen department no longer exists (its last member was removed),
  // show everyone instead of an empty table with no filter selected.
  const activeDept = dept === 'All' || departments.includes(dept) ? dept : 'All';
  const filtered = activeDept === 'All' ? members : members.filter((m) => m.dept === activeDept);
  const totalHours = filtered.reduce((a, m) => a + (Number(m.hours) || 0), 0);

  const addMember = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const token = await getAuthToken();
      const res = await fetch(`${API_BASE_URL}/api/team-members`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          name: form.name.trim(),
          email: form.email.trim(),
          role: form.role.trim() || 'Member',
          dept: form.dept.trim() || 'General',
          hours: Number(form.hours) || 0,
        }),
      });
      if (!res.ok) throw new Error('save');
      setForm({ name: '', email: '', role: '', dept: '', hours: '' });
      setShowForm(false);
      load();
    } catch {
      setError('Could not add the team member.');
    } finally {
      setSaving(false);
    }
  };

  const saveHours = async (m) => {
    const parsed = Number(editHours);
    setEditingId(null);
    if (!Number.isFinite(parsed) || parsed < 0) return;
    setMembers((list) => list.map((x) => (x.id === m.id ? { ...x, hours: parsed } : x)));
    try {
      const token = await getAuthToken();
      await fetch(`${API_BASE_URL}/api/team-members/${m.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ hours: parsed }),
      });
    } catch {
      setError('Could not update hours.');
    }
  };

  const remove = async (m) => {
    if (!window.confirm(`Remove ${m.name} from your team?`)) return;
    setMembers((list) => list.filter((x) => x.id !== m.id));
    try {
      const token = await getAuthToken();
      await fetch(`${API_BASE_URL}/api/team-members/${m.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch {
      setError('Could not remove the team member.');
      load();
    }
  };

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  if (loading) {
    return <div className="home-page"><PageHeader title="Team" /><Skeleton label="Loading your team" /></div>;
  }

  return (
    <div className="home-page">
      <PageHeader
        title="Team"
        description="People you work with. Hours are the numbers you type here; they are not calculated from meetings."
        actions={(
          <button type="button" className="home-btn primary" onClick={() => setShowForm((v) => !v)} aria-expanded={showForm}>
          {showForm ? <><X size={14} /> Cancel</> : <><Plus size={14} /> Add member</>}
        </button>
        )}
      />

      {error && <div className="ea-test-status error"><AlertTriangle size={14} />{error}</div>}

      {showForm && (
        <form className="home-card home-form" onSubmit={addMember}>
          <h3 className="home-title">Add team member</h3>
          <div className="home-form-grid">
            <label>Name<input className="home-input" value={form.name} onChange={set('name')} required /></label>
            <label>Email (optional)<input className="home-input" type="email" value={form.email} onChange={set('email')} /></label>
            <label>Role (optional)<input className="home-input" value={form.role} onChange={set('role')} placeholder="e.g. Designer" /></label>
            <label>
              Department (optional)
              <input className="home-input" list="team-dept-options" value={form.dept} onChange={set('dept')} />
              <datalist id="team-dept-options">{departments.map((d) => <option key={d} value={d} />)}</datalist>
            </label>
            <label>Meeting hours so far (optional)<input className="home-input" type="number" min="0" step="0.5" value={form.hours} onChange={set('hours')} /></label>
          </div>
          <div className="home-actions">
            <button type="submit" className="home-btn primary" disabled={saving || !form.name.trim()}>
              {saving ? <Loader2 size={14} className="spin" /> : <Check size={14} />} Save member
            </button>
          </div>
        </form>
      )}

      {members.length === 0 ? (
        <div className="home-card">
          <div className="home-empty">
            <Users size={28} style={{ color: 'var(--ink-3)' }} aria-hidden="true" />
            <p>You haven&apos;t added any team members yet.</p>
            {!showForm && <button type="button" className="home-btn primary" onClick={() => setShowForm(true)}><Plus size={14} /> Add member</button>}
          </div>
        </div>
      ) : (
        <>
          <div className="home-stat-grid">
            <div className="home-card home-stat"><span className="home-meta">Members</span><b>{filtered.length}</b></div>
            <div className="home-card home-stat"><span className="home-meta">Meeting hours (entered by you)</span><b>{fmtH(totalHours)}</b></div>
            <div className="home-card home-stat"><span className="home-meta">Departments</span><b>{departments.length}</b></div>
          </div>

          {departments.length > 1 && (
            <div className="chip-filter" role="group" aria-label="Filter by department">
              {['All', ...departments].map((d) => (
                <button key={d} type="button" className={`chip-filter-btn ${d === activeDept ? 'on' : ''}`} aria-pressed={d === activeDept} onClick={() => setDept(d)}>{d}</button>
              ))}
            </div>
          )}

          <div className="home-card">
            <div className="table-scroll">
              <table className="simple-table">
                <thead>
                  <tr><th>Member</th><th>Role</th><th>Department</th><th>Meeting hours (entered by you)</th><th><span className="sr-only">Actions</span></th></tr>
                </thead>
                <tbody>
                  {filtered.map((m) => (
                    <tr key={m.id}>
                      <td className="strong">
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '10px' }}>
                          <span className="avatar-initials" aria-hidden="true">{initials(m.name)}</span>
                          <span>
                            {m.name}
                            {m.email && <span className="home-meta" style={{ display: 'block', fontWeight: 400 }}>{m.email}</span>}
                          </span>
                        </span>
                      </td>
                      <td>{m.role}</td>
                      <td>{m.dept}</td>
                      <td>
                        {editingId === m.id ? (
                          <span style={{ display: 'inline-flex', gap: '4px' }}>
                            <label className="sr-only" htmlFor={`hrs-${m.id}`}>Meeting hours for {m.name}</label>
                            <input id={`hrs-${m.id}`} className="home-input" type="number" min="0" step="0.5" value={editHours} onChange={(e) => setEditHours(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') saveHours(m); if (e.key === 'Escape') setEditingId(null); }} style={{ width: '80px' }} autoFocus />
                            <button type="button" className="home-btn" onClick={() => saveHours(m)} aria-label="Save hours"><Check size={14} /></button>
                          </span>
                        ) : (
                          <button type="button" className="home-link" onClick={() => { setEditingId(m.id); setEditHours(String(m.hours || 0)); }}>
                            {fmtH(m.hours)} <Edit2 size={11} aria-hidden="true" />
                          </button>
                        )}
                      </td>
                      <td>
                        <button type="button" className="home-btn" onClick={() => remove(m)} aria-label={`Remove ${m.name}`}><Trash2 size={14} /></button>
                      </td>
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
