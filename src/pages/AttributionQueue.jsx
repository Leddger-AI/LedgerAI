import { useState } from 'react';
import { CheckCircle2, GitBranch, Loader2, Sparkles } from 'lucide-react';
import { api } from '../utils/api.js';
import { showError, showSuccess } from '../utils/feedback.js';
import { UNASSIGNED, money } from '../utils/meetings.js';
import './HomePages.css';

const REASON = { keyword: 'more than one project fits its title', ai: 'the AI was not sure', history: 'an earlier choice' };

function Item({ meeting, names, onChanged }) {
  const suggested = names.includes(meeting.project) ? meeting.project : '';
  const [project, setProject] = useState(suggested);
  const [splitting, setSplitting] = useState(false);
  const [second, setSecond] = useState('');
  const [share, setShare] = useState('50');
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      if (splitting) {
        await api(`/meetings/${meeting.id}/split`, { method: 'POST', body: { parts: [{ aiProject: project, pct: Number(share) }, { aiProject: second, pct: 100 - Number(share) }] } });
        showSuccess('Meeting split between two projects.');
      } else {
        const { alsoTagged } = await api(`/meetings/${meeting.id}/attribution`, { method: 'PUT', body: { aiProject: project } });
        showSuccess(alsoTagged ? `Saved, also for ${alsoTagged} more with the same title.` : 'Saved.');
      }
      onChanged();
    } catch (error) {
      showError(error.message);
      setBusy(false);
    }
  };
  const options = (without) => names.filter((name) => name !== without).map((name) => <option key={name}>{name}</option>);
  const isReady = project && (!splitting || (second && second !== project && share > 0 && share < 100));

  return (
    <div className="home-row">
      <div style={{ flex: '1 1 220px', minWidth: 0 }}>
        <div className="home-title" style={{ overflowWrap: 'anywhere' }}>{meeting.title}</div>
        <div className="home-meta">{meeting.day && `${new Date(meeting.start_time).toLocaleDateString()} · `}{meeting.duration} · {meeting.attendeeCount} {meeting.attendeeCount === 1 ? 'person' : 'people'} · {money(meeting.cost)}</div>
        <div className="home-meta">{meeting.project === UNASSIGNED ? 'No project found' : `Suggested: ${meeting.project} (${REASON[meeting.taggedBy] || `${meeting.confidence}% sure`})`}</div>
      </div>
      <div className="home-actions">
        <select aria-label={`Project for ${meeting.title}`} className="home-select" value={project} onChange={(event) => setProject(event.target.value)}>
          <option value="" disabled>Choose a project</option>{options()}
        </select>
        {splitting && (
          <>
            <input aria-label="First project share in percent" className="home-input" type="number" min="1" max="99" value={share} onChange={(event) => setShare(event.target.value)} style={{ width: '76px' }} />
            <select aria-label="Second project" className="home-select" value={second} onChange={(event) => setSecond(event.target.value)}>
              <option value="" disabled>And</option>{options(project)}
            </select>
            <span className="home-meta">{100 - (Number(share) || 0)}%</span>
          </>
        )}
        <button type="button" className="home-btn teal" aria-label={`Save the project for ${meeting.title}`} disabled={busy || !isReady} onClick={save}>Save</button>
        <button type="button" className="home-btn" aria-pressed={splitting} onClick={() => setSplitting(!splitting)}><GitBranch size={14} /> Split</button>
      </div>
    </div>
  );
}

export default function AttributionQueue({ meetings, projects, onChanged, onNavigate }) {
  const [tagging, setTagging] = useState(false);
  const queue = meetings.filter((meeting) => meeting.status === 'needs_review');
  const names = projects.filter((project) => project.status === 'active').map((project) => project.name);

  const tryAgain = async () => {
    setTagging(true);
    try {
      const { tagged } = await api('/meetings/retag', { method: 'POST' });
      showSuccess(tagged ? `${tagged} ${tagged === 1 ? 'meeting was' : 'meetings were'} added to a project.` : 'No new matches. Add keywords to your projects to match more.');
      onChanged();
    } catch (error) { showError(error.message); }
    finally { setTagging(false); }
  };

  return (
    <div className="home-page">
      <div className="home-head cost-head">
        <div>
          <h2>Attribution Queue</h2>
          <p>Meetings that need you to choose a project. Your choice is remembered for the same title.</p>
        </div>
        {queue.length > 0 && names.length > 0 && <button type="button" className="home-btn" onClick={tryAgain} disabled={tagging}>{tagging ? <Loader2 size={14} className="spin" /> : <Sparkles size={14} />} Find projects again</button>}
      </div>
      {queue.length > 0 && names.length === 0 && (
        <div className="home-card calendar-connection">
          <p className="cost-note">Add your projects first. Meetings that match their keywords leave this list by themselves.</p>
          <button type="button" className="home-btn teal" onClick={() => onNavigate('Projects')}>Add projects</button>
        </div>
      )}
      <div className="home-card">
        {queue.length === 0
          ? <div className="home-empty"><CheckCircle2 size={28} style={{ color: 'var(--text-success)' }} /><p>Nothing to review. Every meeting has a project.</p></div>
          : queue.map((meeting) => <Item key={meeting.id} meeting={meeting} names={names} onChanged={onChanged} />)}
      </div>
    </div>
  );
}
