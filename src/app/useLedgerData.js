import { useCallback, useRef, useState } from 'react';
import { toast } from '../ui';
import { getAuthToken, refreshAuthToken } from '../supabaseAuth';
import { projectLabel } from './meetingTime.js';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

export const DEMO_TOKEN = 'demo-access-token';

const toMeeting = (m, idx) => ({
  id: m.id || idx,
  start_time: m.start_time || null,
  title: m.title,
  duration: m.duration_minutes ? `${Math.floor(m.duration_minutes / 60)}h ${m.duration_minutes % 60}m` : '1h 0m',
  minutes: Number(m.duration_minutes) || 0,
  attendeeCount: Array.isArray(m.attendees) ? m.attendees.length : 0,
  // Time, not money: person-hours = meeting length × attendees
  hours: Number(m.personHours) || 0,
  project: m.ai_project || 'Unattributed',
  split: m.split?.map(({ aiProject, pct }) => ({ project: aiProject, pct })) || null,
  confidence: m.ai_confidence || 0,
  status: m.requires_human_review ? 'needs_review' : 'approved',
  time: m.start_time ? new Date(m.start_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'All-day'
});

const toAlert = (a) => ({
  id: a.id, type: a.type, title: a.title, desc: a.description, resolved: a.resolved, created_at: a.created_at,
});

const get = (path, token) => fetch(`${API_BASE_URL}${path}`, { headers: { Authorization: `Bearer ${token}` } });

/** Reads one list. `expired`: the session has ended. `failed`: keep what is on screen. */
async function readList(name, token) {
  try {
    let response = await get(`/api/${name}`, token);
    if (response.status === 401) {
      const fresh = await refreshAuthToken();
      if (fresh && fresh !== token) response = await get(`/api/${name}`, fresh);
    }
    if (response.status === 401) return { expired: true };
    // An empty list is an answer too: it clears what is on screen.
    return response.ok ? { list: (await response.json())[name] } : { failed: true };
  } catch {
    return { failed: true };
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

  const [ready, setReady] = useState(false); // both lists have loaded once
  const [failed, setFailed] = useState(false); // the last load did not work
  const owner = useRef(0); // changes on sign-out, so a late answer is dropped

  const clear = useCallback(() => {
    owner.current += 1;
    setMeetings([]);
    setAlerts([]);
    setReady(false);
    setFailed(false);
  }, []);

  /** Loads both lists. Resolves to false when the session has ended. */
  const load = useCallback(async (token) => {
    if (token === DEMO_TOKEN) {
      setReady(true);
      return true;
    }
    const mine = owner.current;
    const [m, a] = await Promise.all([readList('meetings', token), readList('alerts', token)]);
    if (mine !== owner.current) return true;
    if (m.expired || a.expired) return false;
    if (m.list) setMeetings(m.list.map(toMeeting));
    if (a.list) setAlerts(a.list.map(toAlert));
    const worked = !m.failed && !a.failed;
    setFailed(!worked);
    if (worked) setReady(true);
    return true;
  }, []);

  /** Empties the lists on screen; nothing is being loaded. */
  const showEmpty = useCallback(() => {
    clear();
    setReady(true);
  }, [clear]);

  const saveMeeting = async ({ title, startTime, endTime, durationMinutes, attendeesCount, people = [], project, review }) => {
    const res = await send('/api/meetings', 'POST', {
      title,
      startTime,
      endTime,
      durationMinutes,
      // People known by email count for their hours on the Team page.
      attendees: Array.from({ length: Math.max(attendeesCount, people.length) }, (_, i) => people[i] || { name: `Attendee ${i + 1}` }),
      // A chosen project is final; otherwise the AI suggests one for review
      ...(project ? { aiProject: project, aiConfidence: 100, requiresHumanReview: false } : review ? { requiresHumanReview: true } : {}),
    });
    if (!res) throw new Error('Sign in to save meetings');
    if (!res.ok) throw new Error('Failed to save meeting');
  };

  /** Shows a change at once, and shows the meeting as it was when the server does not accept it. */
  const changeMeeting = async (id, value, path, method, body) => {
    const mine = owner.current;
    let was;
    const put = (next) => { if (mine === owner.current) setMeetings((prev) => prev.map((m) => (m.id === id ? next(m) : m))); };
    put((m) => { was = m; return value; });
    const res = await send(`/api/meetings/${id}/${path}`, method, body).catch(() => null);
    if (!res?.ok) {
      put((m) => was || m);
      toast('The project could not be saved. Try again.', { tone: 'bad' });
      return false;
    }
    // A decision can take a project over its time budget.
    const list = await readList('alerts', await getAuthToken());
    if (list.list && mine === owner.current) setAlerts(list.list.map(toAlert));
    return true;
  };

  const saveProject = (meeting, choice) => (Array.isArray(choice)
    ? changeMeeting(meeting.id, { ...meeting, split: choice, project: [...choice].sort((a, b) => b.pct - a.pct)[0].project, status: 'approved' },
      'split', 'POST', { parts: choice.map(({ project, pct }) => ({ aiProject: project, pct })) })
    : changeMeeting(meeting.id, { ...meeting, split: null, project: choice, status: 'approved' }, 'attribution', 'PUT', { aiProject: choice }));

  /**
   * Gives a meeting one project (a name) or splits it: [{ project, pct }].
   * Either settles its review. Resolves to a function that undoes it, or null
   * when it was not saved. The message on screen offers the same undo.
   */
  const decide = async (meeting, choice) => {
    if (!await saveProject(meeting, choice)) return null;
    let undone = false;
    const undo = () => {
      if (undone) return false;
      undone = true;
      if (meeting.status === 'needs_review') {
        changeMeeting(meeting.id, meeting, 'attribution', 'PUT', { aiProject: meeting.project, requiresHumanReview: true, overrideReason: 'undone' });
      } else saveProject(meeting, meeting.split || meeting.project);
      return true;
    };
    toast(`${meeting.title || 'Untitled meeting'}: ${projectLabel({ project: choice, split: Array.isArray(choice) ? choice : null })}`, { undo });
    return undo;
  };

  const removeMeeting = async (meeting) => {
    const res = await send(`/api/meetings/${meeting.id}`, 'DELETE').catch(() => null);
    if (!res?.ok) throw new Error('The meeting could not be deleted.');
    setMeetings((prev) => prev.filter((m) => m.id !== meeting.id));
  };

  const setAlertResolved = async (alert, resolved) => {
    const show = (value) => setAlerts((prev) => prev.map((a) => (a.id === alert.id ? { ...a, resolved: value } : a)));
    show(resolved);
    const res = await send(`/api/alerts/${alert.id}/resolve`, 'PUT', { resolved }).catch(() => null);
    if (res?.ok) {
      if (resolved) toast(`Resolved: ${alert.title}`, { undo: () => setAlertResolved(alert, false) });
    } else {
      show(!resolved);
      toast('The alert could not be saved. Try again.', { tone: 'bad' });
    }
  };

  const updateSettings = (settings) => {
    if (settings.confidenceThreshold !== undefined) setConfidenceThreshold(settings.confidenceThreshold);
  };

  const activeAlerts = alerts.filter((a) => !a.resolved).length;

  return {
    meetings, alerts, activeAlerts, confidenceThreshold, ready, failed,
    clear, showEmpty, load, saveMeeting, decide, removeMeeting, setAlertResolved, updateSettings,
  };
}
