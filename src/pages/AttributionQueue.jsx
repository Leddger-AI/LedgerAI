import { useState, useEffect, useCallback } from 'react';
import { CheckCircle2, AlertTriangle, GitBranch, Scale } from 'lucide-react';
import { getAuthToken } from '../supabaseAuth';
import './HomePages.css';
import { PageHeader, Skeleton } from '../ui';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';
// Only the user's own projects are offered — no built-in sample projects.

function normConf(m) {
  const c = Number(m.ai_confidence ?? m.aiConfidence ?? 100);
  return c <= 1 ? c * 100 : c;
}

export default function AttributionQueue({ onMeetingsChanged }) {
  const [meetings, setMeetings] = useState([]);
  const [projectOptions, setProjectOptions] = useState([]);
  const [splits, setSplits] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [acting, setActing] = useState(null);
  const [editId, setEditId] = useState(null);
  const [editProject, setEditProject] = useState('');
  const [splitId, setSplitId] = useState(null);
  const [splitA, setSplitA] = useState({ project: '', pct: 50 });
  const [splitB, setSplitB] = useState({ project: '', pct: 50 });

  const fetchAll = useCallback(async () => {
    setError(null);
    try {
      const token = await getAuthToken();
      if (!token) { setError('Not authenticated.'); return; }
      const [mRes, sRes, pRes] = await Promise.all([
        fetch(`${API_BASE_URL}/api/meetings`, { headers: { Authorization: `Bearer ${token}` } }),
        fetch(`${API_BASE_URL}/api/meetings/splits`, { headers: { Authorization: `Bearer ${token}` } }),
        fetch(`${API_BASE_URL}/api/projects`, { headers: { Authorization: `Bearer ${token}` } }).catch(() => null),
      ]);
      if (mRes.ok) {
        const d = await mRes.json();
        setMeetings(d.meetings || []);
      }
      if (sRes.ok) {
        const d = await sRes.json();
        const map = {};
        (d.splits || []).forEach((s) => { map[s.meetingId] = s; });
        setSplits(map);
      }
      if (pRes && pRes.ok) {
        const d = await pRes.json();
        const names = [...new Set((d.projects || []).map((p) => p.name).filter(Boolean))];
        setProjectOptions(names);
        setSplitA((s) => ({ ...s, project: s.project || names[0] || '' }));
        setSplitB((s) => ({ ...s, project: s.project || names[1] || names[0] || '' }));
      }
    } catch {
      setError('Failed to load queue.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(fetchAll, 0);
    return () => clearTimeout(t);
  }, [fetchAll]);

  // The server flags review using the user's own confidence threshold and
  // clears the flag on accept/change/split, so decided meetings leave the
  // queue (and the count matches "Needs review" on Home).
  const queue = meetings.filter((m) => m.requires_human_review);

  const applyAttribution = async (m, project, reason) => {
    setActing(m.id);
    try {
      const token = await getAuthToken();
      const res = await fetch(`${API_BASE_URL}/api/meetings/${m.id}/attribution`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ aiProject: project, overrideReason: reason || null }),
      });
      if (!res.ok) throw new Error('Failed');
      setEditId(null);
      fetchAll();
      if (onMeetingsChanged) Promise.resolve(onMeetingsChanged()).catch(() => {});
    } catch {
      setError('Failed to update attribution.');
    } finally {
      setActing(null);
    }
  };

  const applySplit = async (m) => {
    if (splitA.pct + splitB.pct !== 100) { setError('Split must sum to 100.'); return; }
    setActing(m.id);
    try {
      const token = await getAuthToken();
      const res = await fetch(`${API_BASE_URL}/api/meetings/${m.id}/split`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ parts: [{ aiProject: splitA.project, pct: Number(splitA.pct) }, { aiProject: splitB.project, pct: Number(splitB.pct) }] }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed');
      setSplitId(null);
      fetchAll();
      if (onMeetingsChanged) Promise.resolve(onMeetingsChanged()).catch(() => {});
    } catch (err) {
      setError(err.message);
    } finally {
      setActing(null);
    }
  };

  if (loading) {
    return <div className="home-page"><PageHeader title="Attribution queue" /><Skeleton label="Loading meetings to review" /></div>;
  }

  return (
    <div className="home-page">
      <PageHeader title="Attribution queue" description="Accept, change, or split ambiguous meetings. Every decision is audit-logged." />
      {error && <div className="ea-test-status error"><AlertTriangle size={14} />{error}</div>}
      {queue.length > 0 && projectOptions.length === 0 && (
        <div className="ea-test-status error" role="note">
          <AlertTriangle size={14} />
          You have no projects yet. Create one under Workspace → Projects to attribute meetings.
        </div>
      )}
      <div className="home-card">
        {meetings.length === 0 ? (
          <div className="home-empty"><Scale size={28} style={{ color: 'var(--ink-3)' }} /><p>No meetings yet. Meetings you add or time will appear here when they need a project.</p></div>
        ) : queue.length === 0 ? (
          <div className="home-empty"><CheckCircle2 size={28} style={{ color: 'var(--good)' }} /><p>Queue clear — every meeting has a confident project.</p></div>
        ) : queue.map((m) => {
          const hasProject = m.ai_project && m.ai_project !== 'Unattributed';
          return (
          <div key={m.id}>
            <div className="home-row home-row-wrap">
              <Scale size={16} style={{ color: 'var(--teal-dark)', flexShrink: 0 }} aria-hidden="true" />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="home-title">{m.title}</div>
                <div className="home-meta">
                  {m.duration_minutes}m · {(m.attendees || []).length} attendees · {hasProject ? m.ai_project : 'Unattributed'}{hasProject ? ` (${Math.round(normConf(m))}%)` : ''}
                  {splits[m.id] && ` · split ${splits[m.id].parts.map((p) => `${p.aiProject} ${p.pct}%`).join(' / ')}`}
                </div>
              </div>
              <div className="home-actions">
                <button type="button" className="home-btn" disabled={acting === m.id || !hasProject} onClick={() => applyAttribution(m, m.ai_project, 'accepted as-is')}>Accept</button>
                <button type="button" className="home-btn" disabled={projectOptions.length === 0} onClick={() => { setEditId(editId === m.id ? null : m.id); setEditProject(hasProject ? m.ai_project : projectOptions[0]); }}>Change</button>
                <button type="button" className="home-btn" disabled={projectOptions.length < 2} onClick={() => setSplitId(splitId === m.id ? null : m.id)}><GitBranch size={14} /> Split</button>
              </div>
            </div>
            {editId === m.id && (
              <div className="home-row home-row-wrap">
                <select className="home-select" value={editProject} onChange={(e) => setEditProject(e.target.value)} aria-label={`Project for ${m.title}`}>
                  {projectOptions.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
                <div className="home-actions">
                  <button className="home-btn teal" disabled={acting === m.id} onClick={() => applyAttribution(m, editProject, 'manual re-tag')}>Apply</button>
                </div>
              </div>
            )}
            {splitId === m.id && (
              <div className="home-row home-row-wrap">
                <select className="home-select" value={splitA.project} onChange={(e) => setSplitA({ ...splitA, project: e.target.value })} aria-label="First project">
                  {projectOptions.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
                <input className="home-input" type="number" min="1" max="99" value={splitA.pct} onChange={(e) => setSplitA({ ...splitA, pct: Number(e.target.value) })} style={{ width: '80px' }} aria-label="First project percent" />
                <select className="home-select" value={splitB.project} onChange={(e) => setSplitB({ ...splitB, project: e.target.value })} aria-label="Second project">
                  {projectOptions.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
                <input className="home-input" type="number" min="1" max="99" value={splitB.pct} onChange={(e) => setSplitB({ ...splitB, pct: Number(e.target.value) })} style={{ width: '80px' }} aria-label="Second project percent" />
                <div className="home-actions">
                  <button className="home-btn teal" disabled={acting === m.id} onClick={() => applySplit(m)}>Split {splitA.pct + splitB.pct}%</button>
                </div>
              </div>
            )}
          </div>
          );
        })}
      </div>
    </div>
  );
}
