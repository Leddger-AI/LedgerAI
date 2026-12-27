export const codeOf = (url) => /^https:\/\/meet\.google\.com\/([a-z]{3}-[a-z]{4}-[a-z]{3})(?:[/?#]|$)/.exec(url || '')?.[1] || null;

/**
 * Everything the extension knows, in this browser only:
 * owner       who is signed in to LedgerAI (an ID), or null
 * site        the address of LedgerAI, for opening it
 * interviews  [{ id, code, name, role, told, until }], the only calls that can be recorded
 * recording   { interviewId, name, tabId, startedAt } or null
 * writing     [{ key, interviewId, name, progress }], recordings whose words are being written down
 * done        [{ key, owner, name, recording }], transcripts that LedgerAI has not taken yet
 * problem     what went wrong last, in words, or null
 */
const EMPTY = { owner: null, site: 'https://leddger-ai.pages.dev', interviews: [], recording: null, writing: [], done: [], problem: null, language: null };
export const read = () => chrome.storage.local.get(EMPTY);
export const write = (values) => chrome.storage.local.set(values);

/** The interview a call belongs to, or null. A link used for several belongs to the one that is due next. */
export const interviewOf = ({ interviews }, url) => {
  const code = codeOf(url);
  return (code && interviews.filter((i) => i.code === code && i.until > Date.now()).sort((a, b) => a.until - b.until)[0]) || null;
};
