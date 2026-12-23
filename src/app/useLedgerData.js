import { useCallback, useMemo, useState } from 'react';
import { getAuthToken, refreshAuthToken } from '../supabaseAuth';
import { shareByProject, summarize } from './summary.js';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

export const DEMO_TOKEN = 'demo-access-token';

const toMeeting = (m, idx) => ({
  id: m.id || idx,
  start_time: m.start_time || null,
  title: m.title,
  duration: m.duration_minutes ? `${Math.floor(m.duration_minutes / 60)}h ${m.duration_minutes % 60}m` : '1h 0m',
  attendeeCount: Array.isArray(m.attendees) ? m.attendees.length : 0,
  // Time, not money: person-hours = meeting length × attendees
  hours: Number(m.personHours) || 0,
  project: m.ai_project || 'Unattributed',
  confidence: m.ai_confidence || 0,
  status: m.requires_human_review ? 'needs_review' : 'approved',
  time: m.start_time ? new Date(m.start_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'All-day'
});

const toAlert = (a) => ({
  id: a.id, type: a.type, title: a.title, desc: a.description, resolved: a.resolved,
});

const get = (path, token) => fetch(`${API_BASE_URL}${path}`, { headers: { Authorization: `Bearer ${token}` } });

/** Reads one list. `expired` means the session has ended; no `list` means keep what is on screen. */
async function readList(name, token) {
  try {
    let response = await get(`/api/${name}`, token);
    if (response.status === 401) {
      const fresh = await refreshAuthToken();
      if (fresh && fresh !== token) response = await get(`/api/${name}`, fresh);
    }
    if (response.status === 401) return { expired: true };
    // An empty list is an answer too: it clears what is on screen.
    return response.ok ? { list: (await response.json())[name] } : {};
  } catch {
    console.warn(`Could not refresh ${name}; showing the last loaded list.`);
    return {};
  }
}

async function send(path, method, body) {
  const token = await getAuthToken();
  if (!token || token === DEMO_TOKEN) return null;
  return fetch(`${API_BASE_URL}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

/** The person's meetings and alerts, the totals made from them, and the changes pages can make. */
export default function useLedgerData() {
  const [meetings, setMeetings] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [confidenceThreshold, setConfidenceThreshold] = useState(60);

  const clear = useCallback(() => {
    setMeetings([]);
    setAlerts([]);
  }, []);

  /** Loads both lists. Resolves to false when the session has ended. */
  const load = useCallback(async (token) => {
    if (token === DEMO_TOKEN) return true;
    const show = async (name, toItem, set) => {
      const { list, expired } = await readList(name, token);
      if (list) set(list.map(toItem));
      return !expired;
    };
    const answers = await Promise.all([
      show('meetings', toMeeting, setMeetings),
      show('alerts', toAlert, setAlerts),
    ]);
    return answers.every(Boolean);
  }, []);

  const saveMeeting = async ({ title, startTime, endTime, durationMinutes, attendeesCount, project }) => {
    const res = await send('/api/meetings', 'POST', {
      title,
      startTime,
      endTime,
      durationMinutes,
      attendees: Array.from({ length: attendeesCount }, (_, i) => ({ name: `Attendee ${i + 1}` })),
      // A chosen project is final; otherwise the AI suggests one for review
      ...(project ? { aiProject: project, aiConfidence: 100, requiresHumanReview: false } : {}),
    });
    if (!res) throw new Error('Sign in to save meetings');
    if (!res.ok) throw new Error('Failed to save meeting');
  };

  const setMeetingProject = (id, project) => {
    setMeetings((prev) => prev.map((m) => (
      m.id === id ? { ...m, ...(project ? { project } : {}), status: 'approved', confidence: 100 } : m
    )));
    send(`/api/meetings/${id}/attribution`, 'PUT', { aiProject: project, overrideReason: 'updated from projects view' })
      .catch(() => {});
  };

  const resolveAlert = (id) => {
    setAlerts((prev) => prev.map((a) => (a.id === id ? { ...a, resolved: true } : a)));
    send(`/api/alerts/${id}/resolve`, 'PUT').catch(() => {});
  };

  const updateSettings = (settings) => {
    if (settings.confidenceThreshold !== undefined) setConfidenceThreshold(settings.confidenceThreshold);
  };

  const summary = useMemo(() => summarize(meetings), [meetings]);
  const projectShare = useMemo(() => shareByProject(summary.hoursByProject), [summary]);
  const activeAlerts = alerts.filter((a) => !a.resolved).length;

  return {
    meetings, alerts, summary, projectShare, activeAlerts, confidenceThreshold,
    clear, load, saveMeeting, setMeetingProject, resolveAlert, updateSettings,
  };
}
