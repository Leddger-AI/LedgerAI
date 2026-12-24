// The person's own Gemini key. It is kept in this browser only, and sent along
// with the requests that ask Google something.
const KEY = 'GEMINI_API_KEY';

export function readKey() {
  try { return localStorage.getItem(KEY)?.trim() || ''; } catch { return ''; }
}
export const saveKey = (key) => (key ? localStorage.setItem(KEY, key) : localStorage.removeItem(KEY));
export const withKey = (key = readKey()) => (key ? { 'X-Gemini-Api-Key': key } : undefined);
