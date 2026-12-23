import { useState, useRef, useEffect } from 'react';
import { Video, Calendar, Clock, Users, Check, PlusCircle, Link2, Download, X } from 'lucide-react';
import { getAuthToken } from './supabaseAuth';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

// Interviews come only from the user's account — no sample candidates.
const minutesOf = (duration = '') => parseInt(String(duration), 10) || 0;

export default function MeetView() {
  const [upcomingMeets, setUpcomingMeets] = useState([]);
  const [pastMeets, setPastMeets] = useState([]);
  const [copiedId, setCopiedId] = useState(null);
  const [showScheduler, setShowScheduler] = useState(false);
  const [candidateName, setCandidateName] = useState('');
  const [candidateEmail, setCandidateEmail] = useState('');
  const [role, setRole] = useState('');
  // Default: this time tomorrow, as LOCAL time (datetime-local has no zone;
  // toISOString() alone would show UTC and be off by the user's offset)
  const [scheduledAt, setScheduledAt] = useState(() => {
    const d = new Date(Date.now() + 86400000);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  });
  const [durationMinutes, setDurationMinutes] = useState(45);
  const [sendInvite, setSendInvite] = useState(true);
  const [saving, setSaving] = useState(false);
  const copyTimerRef = useRef(null);

  useEffect(() => () => {
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const token = await getAuthToken();
        if (!token) return;
        const res = await fetch(`${API_BASE_URL}/api/interviews`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) return;
        const data = await res.json();
        const list = data.interviews || [];
        setUpcomingMeets(
          list
            .filter((i) => i.status === 'scheduled')
            .map((i) => ({
              id: i._id,
              candidate: i.candidateName,
              role: i.role,
              time: new Date(i.scheduledAt).toLocaleString(),
              duration: `${i.durationMinutes || 45}m`,
              type: 'Jitsi Video Room',
              link: i.meetingUrl,
            }))
        );
        setPastMeets(
          list
            .filter((i) => i.status !== 'scheduled')
            .map((i) => ({
              id: i._id,
              candidate: i.candidateName,
              role: i.role,
              time: new Date(i.scheduledAt).toLocaleDateString(),
              outcome: i.status === 'completed' ? 'Completed' : 'Cancelled',
            }))
        );
      } catch { /* lists stay empty */ }
    })();
  }, []);

  const handleSchedule = async (e) => {
    e.preventDefault();
    if (!candidateName.trim()) return;
    setSaving(true);
    try {
      const token = await getAuthToken();
      if (token) {
        const res = await fetch(`${API_BASE_URL}/api/interviews`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            candidateName: candidateName.trim(),
            candidateEmail: candidateEmail.trim(),
            role: role.trim() || 'Candidate Interview',
            // datetime-local has no zone; send an absolute time so a UTC server
            // doesn't shift the interview by the user's offset.
            scheduledAt: new Date(scheduledAt).toISOString(),
            durationMinutes: Number(durationMinutes) || 45,
            sendInvite,
          }),
        });
        if (res.ok) {
          const { interview } = await res.json();
          setUpcomingMeets((prev) => [{
            id: interview._id,
            candidate: interview.candidateName,
            role: interview.role,
            time: new Date(interview.scheduledAt).toLocaleString(),
            duration: `${interview.durationMinutes}m`,
            type: 'Jitsi Video Room',
            link: interview.meetingUrl,
          }, ...prev]);
        }
      } else {
        const slug = candidateName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
        setUpcomingMeets((prev) => [{
          id: Date.now(),
          candidate: candidateName.trim(),
          role: role.trim() || 'Candidate Interview',
          time: new Date(scheduledAt).toLocaleString(),
          duration: `${durationMinutes}m`,
          type: 'Jitsi Video Room',
          link: `https://meet.jit.si/leddger-${slug}-${String(Date.now()).slice(-4)}`,
        }, ...prev]);
      }
      setShowScheduler(false);
      setCandidateName('');
      setCandidateEmail('');
      setRole('');
    } finally {
      setSaving(false);
    }
  };

  const handleCopy = (m) => {
    if (!navigator.clipboard?.writeText) return;
    const url = m.link.startsWith('http') ? m.link : `https://${m.link}`;
    navigator.clipboard.writeText(url).then(() => {
      setCopiedId(m.id);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedId(null), 1500);
    }).catch(() => {});
  };

  const handleJoin = (m) => {
    if (!m.link) return;
    const url = m.link.startsWith('http') ? m.link : `https://${m.link}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleUpdateStatus = async (m, nextStatus) => {
    setUpcomingMeets((prev) => prev.filter((item) => item.id !== m.id));
    setPastMeets((prev) => [
      { id: m.id, candidate: m.candidate, role: m.role, time: m.time, outcome: nextStatus === 'completed' ? 'Completed' : 'Cancelled' },
      ...prev,
    ]);
    try {
      const token = await getAuthToken();
      if (token && /^[a-f0-9]{24}$/i.test(String(m.id))) {
        await fetch(`${API_BASE_URL}/api/interviews/${m.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ status: nextStatus }),
        });
      }
    } catch { /* ignore */ }
  };

  const handleDownloadIcs = async (m) => {
    const token = await getAuthToken();
    if (!token || !/^[a-f0-9]{24}$/i.test(String(m.id))) return;
    const res = await fetch(`${API_BASE_URL}/api/interviews/${m.id}/ics`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `interview-${m.id}.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="meet-container">
      <div className="section-header">
        <div>
          <h2 className="section-title">
            <Video size={20} style={{ color: 'var(--color-cyan)' }} />
            Candidate Meetings
          </h2>
          <p className="section-subtitle">Schedule Jitsi video interviews with automatic .ics calendar invites</p>
        </div>
        <button
          type="button"
          className="table-action-btn"
          style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 16px', backgroundColor: 'rgba(20, 20, 20, 0.06)', borderColor: 'var(--border-color)' }}
          onClick={() => setShowScheduler((v) => !v)}
        >
          {showScheduler ? <X size={16} /> : <PlusCircle size={16} />}
          <span>{showScheduler ? 'Close' : 'Schedule Meeting'}</span>
        </button>
      </div>

      {showScheduler && (
        <form onSubmit={handleSchedule} className="glass-panel" style={{ padding: '20px', marginBottom: '20px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
          <input type="text" aria-label="Candidate name" placeholder="Candidate Name *" value={candidateName} onChange={(e) => setCandidateName(e.target.value)} required style={{ padding: '8px 10px', borderRadius: '6px', border: '1px solid var(--border-color)' }} />
          <input type="email" aria-label="Candidate email" placeholder="Candidate Email (for .ics invite)" value={candidateEmail} onChange={(e) => setCandidateEmail(e.target.value)} style={{ padding: '8px 10px', borderRadius: '6px', border: '1px solid var(--border-color)' }} />
          <input type="text" aria-label="Role" placeholder="Role (e.g. Frontend Engineer)" value={role} onChange={(e) => setRole(e.target.value)} style={{ padding: '8px 10px', borderRadius: '6px', border: '1px solid var(--border-color)' }} />
          <input type="datetime-local" aria-label="Interview date and time" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} required style={{ padding: '8px 10px', borderRadius: '6px', border: '1px solid var(--border-color)' }} />
          <input type="number" aria-label="Length in minutes" min="15" max="180" value={durationMinutes} onChange={(e) => setDurationMinutes(e.target.value)} style={{ padding: '8px 10px', borderRadius: '6px', border: '1px solid var(--border-color)' }} />
          <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px' }}>
            <input type="checkbox" checked={sendInvite} onChange={(e) => setSendInvite(e.target.checked)} />
            Send .ics Email Invite
          </label>
          <button type="submit" className="table-action-btn" disabled={saving} style={{ padding: '8px 14px', backgroundColor: 'var(--color-cyan-glow)' }}>
            {saving ? 'Scheduling...' : 'Create Jitsi Room'}
          </button>
        </form>
      )}

      <div className="kpi-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '20px', marginBottom: '24px' }}>
        <div className="glass-panel kpi-card">
          <div className="kpi-header">
            <span className="kpi-title">Upcoming Meetings</span>
            <div className="kpi-icon-wrapper cyan"><Calendar size={16} /></div>
          </div>
          <div className="kpi-body">
            <span className="kpi-value">{upcomingMeets.length} Scheduled</span>
            <span className="kpi-trend positive">Jitsi Meet Ready</span>
          </div>
        </div>
        <div className="glass-panel kpi-card">
          <div className="kpi-header">
            <span className="kpi-title">Interview Hours</span>
            <div className="kpi-icon-wrapper purple"><Clock size={16} /></div>
          </div>
          <div className="kpi-body">
            <span className="kpi-value">{(upcomingMeets.reduce((a, m) => a + minutesOf(m.duration), 0) / 60).toLocaleString(undefined, { maximumFractionDigits: 1 })} h</span>
            <span className="kpi-trend positive">Scheduled</span>
          </div>
        </div>
        <div className="glass-panel kpi-card">
          <div className="kpi-header">
            <span className="kpi-title">Candidates Interviewed</span>
            <div className="kpi-icon-wrapper cyan"><Users size={16} /></div>
          </div>
          <div className="kpi-body">
            <span className="kpi-value">{pastMeets.length} Completed</span>
            <span className="kpi-trend positive">All time</span>
          </div>
        </div>
      </div>

      {/* Upcoming meetings list */}
      <div className="glass-panel" style={{ padding: '24px', marginBottom: '24px' }}>
        <h3 style={{ fontSize: '15px', fontWeight: '700', color: 'var(--text-primary)', marginBottom: '16px' }}>Upcoming Interviews</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {upcomingMeets.length === 0 && (
            <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>No interviews scheduled yet. Use “Schedule Meeting” to create a video room and invite.</p>
          )}
          {upcomingMeets.map(m => (
            <div key={m.id} style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center', justifyContent: 'space-between', padding: '14px 16px', border: '1px solid var(--border-color)', borderRadius: '10px', backgroundColor: 'rgba(20,20,20,0.02)' }}>
              <div>
                <div style={{ fontWeight: '700', fontSize: '13.5px', color: 'var(--text-primary)' }}>{m.candidate}</div>
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>{m.role} &middot; {m.type}</div>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '12px' }}>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '12.5px', fontWeight: '600', color: 'var(--text-primary)' }}>{m.time}</div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{m.duration}</div>
                </div>
                {/^[a-f0-9]{24}$/i.test(String(m.id)) && (
                  <button type="button" onClick={() => handleDownloadIcs(m)} title="Download .ics invite" style={{ background: 'none', border: '1px solid var(--border-color)', borderRadius: '6px', padding: '6px 10px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px', fontSize: '11px', color: 'var(--text-secondary)' }}>
                    <Download size={12} /> .ics
                  </button>
                )}
                <button type="button"
                  onClick={() => handleCopy(m)}
                  style={{ background: 'none', border: '1px solid var(--border-color)', borderRadius: '6px', padding: '6px 10px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px', fontSize: '11px', color: 'var(--text-secondary)' }}
                >
                  {copiedId === m.id ? <Check size={12} style={{ color: 'var(--color-success)' }} /> : <Link2 size={12} />}
                  {copiedId === m.id ? 'Copied' : 'Copy Link'}
                </button>
                <button
                  type="button"
                  className="table-action-btn"
                  style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '7px 14px', fontSize: '12px', backgroundColor: 'var(--color-success-glow)', borderColor: 'transparent', color: 'var(--color-success)' }}
                  onClick={() => handleJoin(m)}
                >
                  <Video size={13} />
                  Join
                </button>
                <button
                  type="button"
                  onClick={() => handleUpdateStatus(m, 'completed')}
                  title="Mark interview completed"
                  style={{ background: 'none', border: '1px solid var(--border-color)', borderRadius: '6px', padding: '6px 9px', cursor: 'pointer', fontSize: '11px', color: 'var(--text-secondary)' }}
                >
                  Complete
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Past meetings */}
      <div className="glass-panel" style={{ padding: '24px' }}>
        <h3 style={{ fontSize: '15px', fontWeight: '700', color: 'var(--text-primary)', marginBottom: '16px' }}>Past Interviews</h3>
        <div style={{ overflowX: 'auto' }}>
          <table className="meetings-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left' }}>
                <th style={{ padding: '12px 16px', color: 'var(--text-muted)', fontSize: '11px', textTransform: 'uppercase' }}>Candidate</th>
                <th style={{ padding: '12px 16px', color: 'var(--text-muted)', fontSize: '11px', textTransform: 'uppercase' }}>Role</th>
                <th style={{ padding: '12px 16px', color: 'var(--text-muted)', fontSize: '11px', textTransform: 'uppercase' }}>When</th>
                <th style={{ padding: '12px 16px', color: 'var(--text-muted)', fontSize: '11px', textTransform: 'uppercase' }}>Outcome</th>
              </tr>
            </thead>
            <tbody>
              {pastMeets.length === 0 && (
                <tr><td colSpan={4} style={{ padding: '20px 16px', color: 'var(--text-secondary)', fontSize: '13px' }}>No past interviews yet.</td></tr>
              )}
              {pastMeets.map(m => (
                <tr key={m.id} style={{ borderBottom: '1px solid var(--border-color)', fontSize: '13px' }}>
                  <td style={{ padding: '14px 16px', fontWeight: '600', color: 'var(--text-primary)' }}>{m.candidate}</td>
                  <td style={{ padding: '14px 16px', color: 'var(--text-secondary)' }}>{m.role}</td>
                  <td style={{ padding: '14px 16px', color: 'var(--text-muted)' }}>{m.time}</td>
                  <td style={{ padding: '14px 16px' }}>
                    <span style={{
                      fontSize: '11px', padding: '3px 8px', borderRadius: '4px', fontWeight: '600',
                      backgroundColor: m.outcome.includes('Advanced') || m.outcome === 'Completed' ? 'var(--color-success-glow)' : 'var(--color-danger-glow)',
                      color: m.outcome.includes('Advanced') || m.outcome === 'Completed' ? 'var(--color-success)' : 'var(--color-danger)'
                    }}>
                      {m.outcome}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
