// Checks answers the way the server does, but says it per question and at once.
import { isAsked, isTyped } from './formModel.js';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LINK = /^https?:\/\/[^\s.]+(?:\.[^\s]+)+/i;

/** An answer as it is sent: no stray spaces, and links people type without https:// work. */
export function tidy(q, value) {
  if (typeof value !== 'string') return value;
  const text = value.trim();
  return q.type === 'url' && /^[\w-]+(\.[\w-]+)+([/?#:]|$)/.test(text) ? `https://${text}` : text;
}

/** What is wrong with one answer, or nothing. */
export function problemWith(q, given) {
  const value = tidy(q, given);
  if (value === undefined || value === '' || value === false) {
    if (!q.required) return undefined;
    if (q.type === 'pdf') return 'Choose a PDF file.';
    if (q.type === 'checkbox') return 'Tick this box to continue.';
    if (q.type === 'rating' || q.type === 'radio' || q.type === 'dropdown') return 'Choose an answer.';
    return q.type === 'date' ? 'Choose a date.' : 'This question needs an answer.';
  }
  if (q.type === 'email' && !EMAIL.test(value)) return 'Enter an email address like name@example.com.';
  if (q.type === 'url' && !LINK.test(value)) return 'Enter a web address like example.com/you.';
  if (isTyped(q) && q.minLength && value.length < q.minLength) return `Write at least ${q.minLength} characters. You have ${value.length}.`;
  if (isTyped(q) && q.maxLength && value.length > q.maxLength) return `Write at most ${q.maxLength} characters. You have ${value.length}.`;
  return undefined;
}

/** { [id]: what is wrong } for a whole form; empty when it can be sent. */
export const problemsWith = (questions, values) => Object.fromEntries(
  questions.filter(isAsked).map((q) => [q.id, problemWith(q, values[q.id])]).filter(([, text]) => text),
);

/** Only real answers to questions of this form. */
export const toSend = (questions, values) => Object.fromEntries(
  questions.filter(isAsked).map((q) => [q.id, tidy(q, values[q.id])]).filter(([, value]) => value !== undefined && value !== ''),
);

export const startValues = (questions) => Object.fromEntries(questions.filter((q) => q.startText).map((q) => [q.id, q.startText]));

// Unfinished answers stay in this browser only, for a week, until they are sent.
const WEEK = 7 * 86_400_000;
const keyOf = (id) => `form-answers:${id}`;
export function keptAnswers(id, questions) {
  try {
    const { at, values } = JSON.parse(localStorage.getItem(keyOf(id)));
    if (Date.now() - at > WEEK) { forgetAnswers(id); return null; }
    const known = questions.filter(isAsked).filter((q) => ['string', 'boolean'].includes(typeof values[q.id])).map((q) => [q.id, values[q.id]]);
    return known.length ? Object.fromEntries(known) : null;
  } catch { return null; }
}
export function keepAnswers(id, values) {
  try { localStorage.setItem(keyOf(id), JSON.stringify({ at: Date.now(), values })); } catch { /* private window or full: the form still works */ }
}
export function forgetAnswers(id) {
  try { localStorage.removeItem(keyOf(id)); } catch { /* nothing was kept */ }
}
