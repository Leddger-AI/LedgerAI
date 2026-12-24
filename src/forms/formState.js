import { toast } from '../ui';
import { api } from '../utils/api.js';
import { dayAndTime, shortDate } from '../app/hiring.js';

const thisYear = (time) => new Date(time).getFullYear() === new Date().getFullYear();
/** A moment as people say it; the year only when it is another one. */
export const moment = (time) => (thisYear(time) ? dayAndTime(time) : `${shortDate(time)}, ${new Date(time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`);

/** draft, scheduled, live or ended. The stored status is only updated when somebody opens the link. */
export function stateOf({ status, goesLiveAt, expiresAt }, now = new Date()) {
  if (status === 'draft' || !status) return 'draft';
  if (status === 'expired' || !expiresAt || new Date(expiresAt) <= now) return 'ended';
  return status === 'scheduled' && goesLiveAt && new Date(goesLiveAt) > now ? 'scheduled' : 'live';
}
export const STATES = [
  { id: 'draft', label: 'Draft', tone: 'plain' },
  { id: 'scheduled', label: 'Scheduled', tone: 'warn' },
  { id: 'live', label: 'Live', tone: 'good' },
  { id: 'ended', label: 'Ended', tone: 'plain' },
];
export const stateInfo = (form) => STATES.find((s) => s.id === stateOf(form));

/** One sentence about when it opens or closes. */
export const datesOf = (form) => ({
  draft: '', scheduled: `Opens ${moment(form.goesLiveAt)}`, live: `Closes ${moment(form.expiresAt)}`, ended: form.expiresAt ? `Closed ${moment(form.expiresAt)}` : '',
}[stateOf(form)]);

export const editorOf = (form) => `/dashboard/forms/builder?draft=${form.draftId}`;
export const answersPageOf = (form) => `/dashboard/template-analytics?form=${form.draftId}`;
export const linkOf = ({ title, draftId }) => {
  const words = (title || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 60);
  return `${window.location.origin}/form/${encodeURIComponent(words || 'form')}/${draftId}`;
};
export async function copyLink(form) {
  try {
    await navigator.clipboard.writeText(linkOf(form));
    toast(`Link copied: ${form.title}.`);
  } catch {
    toast(`The link could not be copied. It is ${linkOf(form)}`, { tone: 'bad' });
  }
}

/** "3 answers", for people. */
export const answersText = (n) => `${n.toLocaleString()} ${n === 1 ? 'answer' : 'answers'}`;

/** A copy that can be edited, whatever the state of the original. */
export async function duplicate(form) {
  return (await api('/drafts', { method: 'POST', body: { title: `${form.title.slice(0, 190)} (copy)`, config: form.config || {}, templateType: form.templateType || 'unknown' } })).draft;
}
