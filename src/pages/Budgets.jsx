import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Loader2, Plus, Trash2 } from 'lucide-react';
import { api, timeZone } from '../utils/api.js';
import { showError, showSuccess } from '../utils/feedback.js';
import { money } from '../utils/meetings.js';
import './HomePages.css';

export default function Budgets({ meetings, projects, onChanged, onNavigate }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(null);
  const [project, setProject] = useState('');
  const [cap, setCap] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      setRows((await api(`/budgets/overview?timeZone=${encodeURIComponent(timeZone())}`)).rows);
      setError(null);
    } catch (failure) {
      setError(failure.message);
    }
  }, []);
  useEffect(() => { load(); }, [load, meetings]);

  const run = async (action, done) => {
    setSaving(true);
    try {
      await action();
      showSuccess(done);
      load();
      onChanged();
    } catch (failure) {
      showError(failure.message);
    } finally {
      setSaving(false);
    }
  };
  const save = (event) => {
    event.preventDefault();
    run(async () => {
      await api('/budgets', { method: 'POST', body: { project, monthlyCap: Number(cap) } });
      setProject('');
      setCap('');
    }, 'Monthly cap saved.');
  };

  if (!rows && !error) return <div className="home-empty" role="status"><Loader2 size={20} className="spin" /> Loading budgets…</div>;
  const names = projects.filter((item) => item.status === 'active').map((item) => item.name);

  return (
    <div className="home-page">
      <div className="home-head">
        <h2>Budgets</h2>
        <p>Meeting spend for {new Date().toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}. You get an alert at 80% and at 100% of a cap.</p>
      </div>
      {error && <div className="ea-test-status error" role="alert"><AlertTriangle size={14} />{error}</div>}
      <div className="home-card">
        {names.length === 0 ? (
          <div className="calendar-connection">
            <p className="cost-note">Add a project first, then set its monthly cap here.</p>
            <button type="button" className="home-btn teal" onClick={() => onNavigate('Projects')}>Add projects</button>
          </div>
        ) : (
          <form className="home-row" onSubmit={save}>
            <select aria-label="Project" className="home-select" required value={project} onChange={(event) => setProject(event.target.value)} style={{ flex: '2 1 160px', minWidth: 0 }}>
              <option value="" disabled>Choose a project</option>
              {names.map((name) => <option key={name}>{name}</option>)}
            </select>
            <input aria-label="Monthly cap in dollars" className="home-input" type="number" min="1" step="0.01" required value={cap} onChange={(event) => setCap(event.target.value)} placeholder="Monthly cap $" style={{ flex: '1 1 120px', minWidth: 0 }} />
            <button type="submit" className="home-btn primary" disabled={saving}><Plus size={14} /> Set cap</button>
          </form>
        )}
      </div>
      <div className="home-card">
        {!rows?.length ? (
          <div className="home-empty">No spend and no caps this month.</div>
        ) : rows.map((row) => {
          const hasCap = row.monthlyCap > 0;
          const tone = !hasCap ? '' : row.pct >= 100 ? 'red' : row.pct >= 80 ? 'amber' : '';
          return (
            <div key={row.project} style={{ padding: '12px 0', borderTop: '1px solid #F1F5F9' }}>
              <div className="home-row" style={{ borderTop: 'none', padding: '0 0 8px 0' }}>
                <div>
                  <div className="home-title">{row.project}</div>
                  <div className="home-meta">{money(row.spent)} spent{hasCap ? ` of ${money(row.monthlyCap)}` : ', no cap'}{row.planned > 0 && `, ${money(row.planned)} more planned`}</div>
                </div>
                <div className="home-actions">
                  {hasCap && <span className={`home-chip ${tone || 'teal'}`}>{row.pct}%</span>}
                  {tone === 'red' && <span className="home-chip red">Cap reached</span>}
                  {row.budgetId && <button type="button" aria-label={`Delete the cap for ${row.project}`} className="home-btn" disabled={saving} onClick={() => run(() => api(`/budgets/${row.budgetId}`, { method: 'DELETE' }), 'Monthly cap deleted.')}><Trash2 size={14} /></button>}
                </div>
              </div>
              {hasCap && <div className="home-bar"><div className={`home-fill ${tone}`} style={{ width: `${Math.min(100, row.pct)}%` }} /></div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
