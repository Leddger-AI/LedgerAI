import { getAuthToken } from '../supabaseAuth';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

/** Calls the API as the signed-in person. Throws an Error with a message that
    can be shown as it is. Pass `token` inside a sign-in callback, where the
    session cannot be read yet. */
export async function api(path, { method = 'GET', body, token: givenToken } = {}) {
  const token = givenToken || await getAuthToken();
  if (!token) throw new Error('Please sign in again.');
  let response;
  try {
    response = await fetch(`${API_BASE_URL}/api${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, ...(body !== undefined && { 'Content-Type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Error('The server could not be reached. Check your connection and try again.');
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.error || 'Something went wrong. Please try again.'), { status: response.status });
  return data;
}

export const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
