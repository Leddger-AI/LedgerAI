import { getAuthToken } from '../supabaseAuth';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

/** Calls the API as the signed-in person. Throws an Error with a message that
    can be shown as it is. Pass `token` inside a sign-in callback, where the
    session cannot be read yet. A FormData `body` is sent as it is. */
export async function api(path, { method = 'GET', body, headers, token: givenToken } = {}) {
  const token = givenToken || await getAuthToken();
  if (!token) throw new Error('Please sign in again.');
  const asJson = body !== undefined && !(body instanceof FormData);
  let response;
  try {
    response = await fetch(`${API_BASE_URL}/api${path}`, {
      method,
      headers: { ...headers, Authorization: `Bearer ${token}`, ...(asJson && { 'Content-Type': 'application/json' }) },
      body: asJson ? JSON.stringify(body) : body,
    });
  } catch {
    throw new Error('The server could not be reached. Check your connection and try again.');
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.error || 'Something went wrong. Please try again.'), { status: response.status });
  return data;
}

/** Saves a file on the person's device. */
export function saveFile(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Saves a file from the API on the person's device. */
export async function download(path, name) {
  const token = await getAuthToken();
  const response = await fetch(`${API_BASE_URL}/api${path}`, { headers: { Authorization: `Bearer ${token}` } }).catch(() => null);
  if (!response?.ok) throw new Error('The file could not be downloaded. Try again.');
  saveFile(await response.blob(), name);
}

export const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
