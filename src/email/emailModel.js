import { extractVars } from '../utils/templateBind.js';

export const emails = (n) => `${n.toLocaleString('en-US')} email${n === 1 ? '' : 's'}`;
export const people = (n) => (n === 1 ? '1 person' : `${n.toLocaleString('en-US')} people`);
/** start_date -> Start date */
export const wordsOf = (id) => { const text = id.replace(/_/g, ' ').trim(); return text.charAt(0).toUpperCase() + text.slice(1); };

const parse = (html) => new DOMParser().parseFromString(html || '', 'text/html').body;
/** The text of a message, with a space where a new line starts. */
export function textOf(html) {
  const body = parse(html);
  body.querySelectorAll('p, div, li, br, h1, h2, h3, blockquote').forEach((el) => el.before(' '));
  return body.textContent.replace(/[\s\u00A0]+/g, ' ').trim();
}

/** The start of a message for a list, cut between words. */
export function startOf(html, length = 90) {
  const text = textOf(html);
  return text.length <= length ? text : `${text.slice(0, length).replace(/\s+\S*$/, '')}…`;
}

// Browsers put a non-breaking space where typing meets a bold word or a link,
// and then lines break in odd places. One between two pieces of text can go.
const BLOCK = '(?:p|div|li|ul|ol|h\\d|blockquote)';
const [OPENS, CLOSES] = [new RegExp(`(?:^|\\s|&nbsp;|<br[^>]*>|</?${BLOCK}[^>]*>)$`, 'i'), new RegExp(`^(?:$|\\s|&nbsp;|<br|</?${BLOCK}[ >])`, 'i')];
export const plainSpaces = (html) => html.replace(/&nbsp;/g, (space, at) => (OPENS.test(html.slice(Math.max(0, at - 200), at)) || CLOSES.test(html.slice(at + 6, at + 40)) ? space : ' '));

// Words that mail filters often react to.
const FILTERED = /\b(act now|buy now|cash bonus|click here|free money|guaranteed?|limited time|no risk|urgent|winner|100% free)\b/gi;
const ADDRESS = /https?:\/\/\S+/gi;

/** Counted in the message itself, nothing estimated. */
export function checkMessage({ subject, bodyHtml }) {
  const text = textOf(bodyHtml);
  const words = text ? text.split(' ').length : 0;
  const written = text.match(ADDRESS) || [];
  const links = [...parse(bodyHtml).querySelectorAll('a[href]')].filter((a) => !/https?:\/\//i.test(a.textContent));
  return {
    subjectLength: subject.trim().length,
    words,
    seconds: Math.ceil((words / 240) * 60),
    links: written.length + links.length,
    variables: extractVars(subject, bodyHtml),
    filtered: [...new Set((`${subject} ${text}`.match(FILTERED) || []).map((w) => w.toLowerCase()))],
  };
}
export const isEmpty = (html) => !textOf(html) && !/<img/i.test(html || '');

const DONE = ['sent', 'partial', 'failed', 'needs_review'];
export const isDone = (c) => DONE.includes(c.status);
/** Where a mailing stands, in words. Works for the rows of the list and for counted recipients. */
export function stateOf({ status, total, sent, failed, unclear, waiting }) {
  if (status === 'cancelled') return { tone: 'plain', label: 'Cancelled' };
  if (status === 'scheduled') return { tone: 'plain', label: 'Scheduled' };
  if (status === 'queued') return { tone: 'plain', label: 'Starting' };
  if (status === 'sending') return { tone: 'plain', label: `Sending, ${sent} of ${total}` };
  if (unclear) return { tone: 'warn', label: `${unclear} unclear` };
  if (failed + waiting) return { tone: 'bad', label: sent ? `${failed + waiting} not sent` : 'Not sent' };
  return sent ? { tone: 'good', label: 'Sent' } : { tone: 'plain', label: 'Everyone skipped' };
}

export const PERSON_STATES = {
  pending: { group: 'waiting', tone: 'plain', label: 'Waiting' },
  sending: { group: 'waiting', tone: 'plain', label: 'Sending' },
  sent: { group: 'sent', tone: 'good', label: 'Sent' },
  opened: { group: 'sent', tone: 'good', label: 'Sent' },
  failed: { group: 'failed', tone: 'bad', label: 'Not sent' },
  unknown: { group: 'unclear', tone: 'warn', label: 'Unclear' },
  suppressed: { group: 'skipped', tone: 'plain', label: 'Skipped' },
};
export function countPeople(recipients) {
  const counts = { total: recipients.length, sent: 0, failed: 0, unclear: 0, waiting: 0, skipped: 0 };
  recipients.forEach((r) => { counts[PERSON_STATES[r.status].group] += 1; });
  return counts;
}

export const REASONS = { unsubscribed: 'Unsubscribed', bounced: 'Address does not work', complained: 'Marked an email as spam', manual: 'Added by you' };
