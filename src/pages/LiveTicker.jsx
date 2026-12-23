import { useState, useEffect, useRef } from 'react';
import { Timer, Play, Pause, RotateCcw, Save, Loader2, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { getAuthToken } from '../supabaseAuth';
import './HomePages.css';
import { PageHeader } from '../ui';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

/**
 * Live meeting timer. Shows how much team time a running meeting is using,
 * in person-hours (elapsed time × attendees). No money involved.
 */
export default function LiveTicker({ onMeetingSaved }) {
  const [projects, setProjects] = useState([]);
  const [project, setProject] = useState('');
  const [attendees, setAttendees] = useState(2);
  const [title, setTitle] = useState('');
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState(null);
  const startRef = useRef(0);
  const startedAtRef = useRef(null);
  const timerRef = useRef(null);

  useEffect(() => {
    (async () => {
      try {
        const token = await getAuthToken();
        if (!token) return;
        const res = await fetch(`${API_BASE_URL}/api/projects`, { headers: { Authorization: `Bearer ${token}` } });
        if (res.ok) setProjects((await res.json()).projects || []);
      } catch { /* project list is optional */ }
    })();
    return () => clearInterval(timerRef.current);
  }, []);

  const personHours = (elapsed / 3600) * Math.max(attendees, 1);

  const start = () => {
    if (!startedAtRef.current) startedAtRef.current = new Date();
    startRef.current = Date.now() - elapsed * 1000;
    setRunning(true);
    // 1s is enough for an h:m:s clock and keeps re-renders low
    timerRef.current = setInterval(() => setElapsed((Date.now() - startRef.current) / 1000), 1000);
  };
  const pause = () => {
    clearInterval(timerRef.current);
    setElapsed((Date.now() - startRef.current) / 1000);
    setRunning(false);
  };
  const reset = () => {
    clearInterval(timerRef.current);
    setRunning(false);
    setElapsed(0);
    startedAtRef.current = null;
  };

  const fmt = (s) => {
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = Math.floor(s % 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  };

  const save = async () => {
    if (elapsed < 1) return;
    if (running) pause();
    setSaving(true);
    setStatus(null);
    try {
      const token = await getAuthToken();
      const startedAt = startedAtRef.current || new Date(Date.now() - elapsed * 1000);
      const res = await fetch(`${API_BASE_URL}/api/meetings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          title: title.trim() || 'Timed meeting',
          startTime: startedAt.toISOString(),
          endTime: new Date().toISOString(),
          durationMinutes: Math.max(1, Math.round(elapsed / 60)),
          attendees: Array.from({ length: attendees }, (_, i) => ({ name: `Attendee ${i + 1}` })),
          // Chosen project, or left for the user to attribute in the queue
          aiProject: project || 'Unattributed',
          aiConfidence: project ? 100 : 0,
          requiresHumanReview: !project,
        }),
      });
      if (!res.ok) throw new Error('Failed');
      // Let Home, Calendar and Alerts show the new meeting without a reload
      if (onMeetingSaved) Promise.resolve(onMeetingSaved()).catch(() => {});
      setStatus({
        type: 'success',
        message: project ? `Saved to ${project}.` : 'Saved. Attribute it to a project in the Attribution Queue.',
      });
      reset();
    } catch {
      setStatus({ type: 'error', message: 'Could not save the meeting.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="home-page">
      <PageHeader title="Live timer" description="Time a meeting as it happens. Team time = elapsed time × attendees." />
      <div className="home-grid-2">
        <div className="home-card" style={{ textAlign: 'center' }}>
          <div className="ticker-num" aria-live="off">{fmt(elapsed)}</div>
          <div className="ticker-sub">
            <Timer size={13} style={{ display: 'inline', verticalAlign: '-2px' }} aria-hidden="true" />{' '}
            {personHours < 1
              ? `${Math.floor(personHours * 60)} person-minutes of team time`
              : `${personHours.toLocaleString(undefined, { maximumFractionDigits: 2 })} person-hours of team time`}
          </div>
          <div style={{ display: 'flex', gap: '8px', justifyContent: 'center', marginTop: '16px', flexWrap: 'wrap' }}>
            {!running
              ? <button type="button" className="home-btn primary" onClick={start}><Play size={14} /> {elapsed > 0 ? 'Resume' : 'Start'}</button>
              : <button type="button" className="home-btn" onClick={pause}><Pause size={14} /> Pause</button>}
            <button type="button" className="home-btn" onClick={reset} disabled={elapsed === 0}><RotateCcw size={14} /> Reset</button>
            <button type="button" className="home-btn teal" onClick={save} disabled={saving || elapsed < 1}>
              {saving ? <Loader2 size={14} className="spin" /> : <Save size={14} />} Save meeting
            </button>
          </div>
          {status && (
            <div className={`ea-test-status ${status.type}`} style={{ marginTop: '12px' }} role="status">
              {status.type === 'success' ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}{status.message}
            </div>
          )}
        </div>
        <div className="home-card">
          <div className="home-row home-row-wrap">
            <label className="home-title" htmlFor="ticker-title">Title</label>
            <div className="home-actions" style={{ flex: 1 }}>
              <input id="ticker-title" className="home-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Weekly sync" style={{ width: '100%' }} />
            </div>
          </div>
          <div className="home-row home-row-wrap">
            <label className="home-title" htmlFor="ticker-project">Project</label>
            <div className="home-actions" style={{ flex: 1 }}>
              <select id="ticker-project" className="home-select" value={project} onChange={(e) => setProject(e.target.value)} style={{ width: '100%' }}>
                <option value="">Decide later</option>
                {projects.map((p) => <option key={p._id} value={p.name}>{p.name}</option>)}
              </select>
            </div>
          </div>
          <div className="home-row">
            <div className="home-title" id="ticker-attendees">Attendees</div>
            <div className="home-actions" role="group" aria-labelledby="ticker-attendees">
              <button type="button" className="home-btn" onClick={() => setAttendees(Math.max(1, attendees - 1))} aria-label="Fewer attendees">−</button>
              <span className="home-chip" aria-live="polite">{attendees}</span>
              <button type="button" className="home-btn" onClick={() => setAttendees(Math.min(200, attendees + 1))} aria-label="More attendees">+</button>
            </div>
          </div>
          <div className="home-row">
            <div className="home-title">Team time per minute</div>
            <div className="home-actions"><span className="home-chip">{attendees} min</span></div>
          </div>
        </div>
      </div>
    </div>
  );
}
