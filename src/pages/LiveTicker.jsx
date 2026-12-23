import { useState, useEffect, useRef } from 'react';
import { Timer, Play, Pause, RotateCcw, Save, Loader2, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { api } from '../utils/api.js';
import { money } from '../utils/meetings.js';
import './HomePages.css';

export default function LiveTicker({ onChanged }) {
  const [rates, setRates] = useState([]);
  const [defaultRate, setDefaultRate] = useState(75);
  const [rateId, setRateId] = useState('');
  const [attendees, setAttendees] = useState(4);
  const [title, setTitle] = useState('Live meeting');
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState(null);
  const startRef = useRef(0);
  const meetingStartRef = useRef(null); // first press of Start, before any pause
  const meetingEndRef = useRef(null); // last pause; null while running
  const timerRef = useRef(null);

  useEffect(() => {
    api('/rates').then((data) => {
      setRates(data.rates);
      setDefaultRate(data.defaultHourlyRate);
    }, () => { /* the usual default stands */ });
    return () => clearInterval(timerRef.current);
  }, []);

  const chosen = rates.find((item) => item._id === rateId);
  const rate = chosen ? chosen.hourlyRate : defaultRate;
  const cost = (elapsed / 3600) * rate * Math.max(attendees, 1);
  const tone = cost >= 200 ? 'red' : cost >= 50 ? 'amber' : '';

  const start = () => {
    startRef.current = Date.now() - elapsed * 1000;
    meetingStartRef.current ??= Date.now();
    meetingEndRef.current = null;
    setRunning(true);
    timerRef.current = setInterval(() => setElapsed((Date.now() - startRef.current) / 1000), 500);
  };
  const pause = () => {
    clearInterval(timerRef.current);
    meetingEndRef.current = Date.now();
    setElapsed((Date.now() - startRef.current) / 1000);
    setRunning(false);
  };
  const reset = () => {
    clearInterval(timerRef.current);
    setRunning(false);
    setElapsed(0);
    setStatus(null);
    meetingStartRef.current = null;
    meetingEndRef.current = null;
  };

  const fmt = (s) => {
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = Math.floor(s % 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  };

  const save = async () => {
    if (elapsed < 1) return;
    setSaving(true);
    setStatus(null);
    try {
      const group = chosen && { dept: chosen.dept, level: chosen.level, region: chosen.region };
      const { meeting } = await api('/meetings', { method: 'POST', body: {
        title,
        startTime: new Date(meetingStartRef.current).toISOString(),
        endTime: new Date(meetingEndRef.current ?? Date.now()).toISOString(),
        durationMinutes: Math.max(1, Math.round(elapsed / 60)),
        attendees: Array.from({ length: attendees }, (_, i) => ({ name: `Attendee ${i + 1}`, ...group })),
      } });
      reset(); // clears the status, so it has to come first
      setStatus({
        type: 'success',
        message: `Saved: ${meeting.duration_minutes} min, ${money(meeting.cost)}. ${meeting.requires_human_review ? 'It is in the Attribution Queue for tagging.' : `Added to ${meeting.ai_project}.`}`,
      });
      onChanged?.();
    } catch (error) {
      setStatus({ type: 'error', message: error.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="home-page">
      <div className="home-head">
        <h2>Live Ticker</h2>
        <p>Watch the money tick while you meet. Green → amber at $50 → red at $200.</p>
      </div>
      <div className="home-grid-2">
        <div className="home-card" style={{ textAlign: 'center' }}>
          <div className={`ticker-num ${tone}`}>${cost.toFixed(2)}</div>
          <div className="ticker-sub"><Timer size={13} style={{ display: 'inline', verticalAlign: '-2px' }} /> {fmt(elapsed)} elapsed</div>
          <div style={{ display: 'flex', gap: '8px', justifyContent: 'center', marginTop: '16px' }}>
            {!running
              ? <button className="home-btn primary" onClick={start}><Play size={14} /> Start</button>
              : <button className="home-btn" onClick={pause}><Pause size={14} /> Pause</button>}
            <button className="home-btn" onClick={reset}><RotateCcw size={14} /> Reset</button>
            <button className="home-btn teal" onClick={save} disabled={saving || elapsed < 1}>
              {saving ? <Loader2 size={14} className="spin" /> : <Save size={14} />} Save
            </button>
          </div>
          {status && <div className={`ea-test-status ${status.type}`} style={{ marginTop: '12px' }}>{status.type === 'success' ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}{status.message}</div>}
        </div>
        <div className="home-card">
          <div className="home-row">
            <div><div className="home-title">Title</div></div>
            <div className="home-actions"><input aria-label="Meeting title" className="home-input" value={title} onChange={(e) => setTitle(e.target.value)} style={{ width: '100%' }} /></div>
          </div>
          <div className="home-row">
            <div><div className="home-title">Hourly rate</div><div className="home-meta">Per attendee</div></div>
            <div className="home-actions">
              <select aria-label="Hourly rate" className="home-select" value={rateId} onChange={(e) => setRateId(e.target.value)}>
                <option value="">Default {money(defaultRate)}/h</option>
                {rates.map((r) => <option key={r._id} value={r._id}>{[r.dept, r.level, r.region].filter((part) => part !== 'default').join(' / ')} {money(r.hourlyRate)}/h</option>)}
              </select>
            </div>
          </div>
          <div className="home-row">
            <div><div className="home-title">Attendees</div></div>
            <div className="home-actions">
              <button aria-label="One attendee fewer" className="home-btn" onClick={() => setAttendees(Math.max(1, attendees - 1))}>−</button>
              <span className="home-chip">{attendees}</span>
              <button aria-label="One attendee more" className="home-btn" onClick={() => setAttendees(Math.min(200, attendees + 1))}>+</button>
            </div>
          </div>
          <div className="home-row">
            <div><div className="home-title">Burn rate</div></div>
            <div className="home-actions"><span className="home-chip">${((rate * attendees) / 60).toFixed(2)}/min</span></div>
          </div>
        </div>
      </div>
    </div>
  );
}
