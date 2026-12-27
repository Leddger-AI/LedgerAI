// The recorder, LedgerAI's browser extension (see extension/). This page and the
// extension talk through window messages. The page tells it which Google Meet calls
// belong to interviews, so that no other call can be recorded, and gets back what
// was said. No password or sign-in ever goes to it.
import { useEffect, useSyncExternalStore } from 'react';
import { toast } from '../ui/toast.js';
import { api } from '../utils/api.js';
import { meetCode } from './hiring.js';

const DAY = 24 * 60 * 60_000;
let state = { here: false }; // { here, phase: 'recording' | 'writing', interviewId, progress }
let owner = null;
const listeners = new Set();
const change = (more) => { state = { ...state, ...more }; listeners.forEach((tell) => tell()); };
const say = (message) => window.postMessage({ from: 'ledgerai', ...message }, window.location.origin);

/** What the recorder does at the moment. */
export const useRecorder = () => useSyncExternalStore((tell) => { listeners.add(tell); return () => listeners.delete(tell); }, () => state);

/** Tells the recorder which calls it may record: those of planned interviews, until a day after them. */
export async function syncRecorder() {
  if (!state.here || !owner) return;
  const { interviews } = await api('/interviews').catch(() => ({}));
  if (!interviews) return;
  say({
    type: 'interviews', owner,
    interviews: interviews.filter((i) => meetCode(i) && i.status !== 'cancelled' && new Date(i.scheduledAt).getTime() + DAY > Date.now())
      .map((i) => ({ id: i._id, code: meetCode(i), name: i.candidateName, role: i.role, told: i.mayRecord && i.inviteSent, until: new Date(i.scheduledAt).getTime() + DAY })),
  });
}

/** Opens a call in a normal window beside this one, which has the recorder's button. False without the recorder. */
export function openWithRecorder(url) {
  if (!state.here) return false;
  say({ type: 'open', url });
  return true;
}

async function keep(recording) {
  const { key, interviewId, ...transcript } = recording;
  try {
    const { interview } = await api(`/interviews/${interviewId}/transcript`, { method: 'POST', body: transcript });
    say({ type: 'saved', key });
    toast(`The transcript of the interview with ${interview.candidateName} is saved.`);
    window.dispatchEvent(new CustomEvent('transcript', { detail: interview }));
  } catch (error) {
    // The interview is gone, or the words are not for this person. The recorder has them as a file.
    if ([400, 404, 413].includes(error.status)) say({ type: 'saved', key });
    toast(`The transcript was not saved: ${error.message} It is also in your downloads.`, { tone: 'bad' });
  }
}

/** Keeps the page and the recorder in touch while somebody is signed in. */
export function useRecorderLink(user) {
  const id = user?.id;
  useEffect(() => {
    if (!id) return undefined;
    owner = id;
    const busy = new Set();
    const hear = ({ source, origin, data }) => {
      if (source !== window || origin !== window.location.origin || data?.from !== 'ledgerai-recorder') return;
      if (data.type === 'state') {
        const isNew = !state.here;
        change({ here: true, phase: data.phase, interviewId: data.interviewId, progress: data.progress });
        if (isNew) syncRecorder();
      }
      if (data.type === 'recording' && data.owner === id && !busy.has(data.recording.key)) {
        busy.add(data.recording.key);
        keep(data.recording).finally(() => busy.delete(data.recording.key));
      }
    };
    window.addEventListener('message', hear);
    say({ type: 'hello' });
    return () => { window.removeEventListener('message', hear); owner = null; say({ type: 'interviews', owner: null, interviews: [] }); };
  }, [id]);
}
