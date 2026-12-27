import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  getAuthToken,
  getCurrentSession,
  loginWithEmail,
  loginWithGitHub,
  loginWithGoogleAndCalendar,
  onAuthChange,
  signOut as supabaseSignOut,
  signUpWithEmail,
} from '../supabaseAuth';
import { signInProblem } from '../utils/signInProblem.js';
import { cameBack, signingIn } from './signingIn.js';
import { LOCAL_TEST_TOKEN } from './useLedgerData.js';

// How the page was opened. A sign-in or reset link that no longer works says so
// after "#"; the Supabase client removes that before anything else can read it.
const openedWith = new URLSearchParams(typeof window === 'undefined' ? '' : window.location.hash.slice(1)); // no window: the build writes the front page

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

function normalizeUser(rawUser) {
  if (!rawUser) return null;
  const meta = rawUser.user_metadata || {};
  return {
    ...rawUser,
    photoURL: meta.avatar_url || meta.picture || meta.profile_image_url || null,
    displayName: meta.full_name || meta.name || meta.user_name || rawUser.email || 'User',
    email: rawUser.email || meta.email || '',
  };
}

function keepCurrentAvatar(previous, rawUser) {
  const normalized = normalizeUser(rawUser);
  if (previous?.id === normalized?.id) Object.assign(normalized, { photoURL: previous.photoURL, displayName: previous.displayName, isAdmin: previous.isAdmin });
  return normalized;
}

/** Who is signed in, and every way to sign in or out. Loads `data` when that changes. */
export default function useSession(data) {
  const navigate = useNavigate();
  const { clear: clearData, load } = data;

  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  // True while a sign-in is being started; it keeps the sign-in buttons off.
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState(null);

  // From the moment somebody signs in until the dashboard is ready for them.
  const [entering, setEntering] = useState(cameBack);
  const entered = useCallback(() => setEntering(false), []);

  const lastSignedInUidRef = useRef(null);
  const avatarChangeGenerationRef = useRef(0);

  // The one way state is cleared on sign-out, so no message or personal data
  // reaches the next person who signs in.
  const resetAuthState = useCallback(() => {
    avatarChangeGenerationRef.current += 1;
    setLoading(false);
    setUser(null);
    clearData();
    setApiError(null);
    localStorage.removeItem('authUser');
  }, [clearData]);

  const logout = async () => {
    try { await supabaseSignOut(); } catch (e) { console.warn('Supabase signOut error:', e); }
    resetAuthState();
    navigate('/');
  };

  // A session that has ended signs out, so the login page explains the empty screen.
  const loadData = async (token) => {
    if (!(await load(token))) await logout();
  };

  const refresh = async () => {
    const token = await getAuthToken();
    if (token && token !== LOCAL_TEST_TOKEN) await loadData(token);
  };

  /** Saves a meeting, then reloads: the server calculates person-hours and budget alerts. */
  const addMeeting = async (meeting) => {
    await data.saveMeeting(meeting);
    await refresh();
  };

  // The photo and name chosen in Settings. The sign-in itself only knows what
  // Google or GitHub said.
  const mergeProfile = useCallback(async (accessToken, userId) => {
    const generation = avatarChangeGenerationRef.current;
    try {
      const res = await fetch(`${API_BASE_URL}/api/user/profile`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!res.ok) return;
      const data = await res.json().catch(() => ({}));
      if (data && Object.hasOwn(data, 'avatar_url') && generation === avatarChangeGenerationRef.current) {
        setUser((prev) => (prev && prev.id === userId ? { ...prev, photoURL: data.avatar_url || null, displayName: data.display_name || prev.displayName, isAdmin: data.is_admin === true } : prev));
      }
    } catch (_) { /* the page works without them */ }
  }, []);

  const changeAvatar = useCallback((url) => {
    avatarChangeGenerationRef.current += 1;
    setUser((prev) => (prev ? { ...prev, photoURL: url || null } : prev));
  }, []);

  const changeName = useCallback((name) => setUser((prev) => (prev ? { ...prev, displayName: name || prev.email } : prev)), []);

  // The dashboard opens at once; meetings and the photo arrive when they arrive.
  // Pages that show meetings wait for `data.ready`.
  const enter = (authUser, token) => {
    const uid = authUser.id || authUser.email;
    if (lastSignedInUidRef.current && lastSignedInUidRef.current !== uid) clearData();
    lastSignedInUidRef.current = uid;
    setUser((previous) => keepCurrentAvatar(previous, authUser));
    setAuthReady(true);
    loadData(token);
    mergeProfile(token, authUser.id);
  };

  useEffect(() => {
    const refused = openedWith.get('error_code') || openedWith.get('error');
    if (refused) {
      setApiError(signInProblem({ code: refused }));
      openedWith.delete('error_code');
      openedWith.delete('error'); // App shows the sign-in page, with the message
    }
    // No session here is not an answer yet: after Google or GitHub sign-in it
    // comes through onAuthChange a moment later.
    getCurrentSession().then((session) => {
      if (session && !lastSignedInUidRef.current) enter(session.user, session.accessToken);
    });

    const subscription = onAuthChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        lastSignedInUidRef.current = null;
        resetAuthState();
        setAuthReady(true);
        return;
      }
      // Also sent when a tab gets focus or LedgerAI opens in a second tab. That
      // only refreshes the data; the page and anything typed in it stay.
      if (event === 'SIGNED_IN' && session?.user) {
        // Take the sign-in code out of the address after a Google or GitHub sign-in
        const { hash, search, pathname } = window.location;
        if (hash.includes('access_token') || hash.includes('code=') || search.includes('code=')) {
          window.history.replaceState({}, document.title, pathname);
        }
        enter(session.user, session.access_token);
        return;
      }
      // The link from a "reset password" email signs in, only to choose a new one.
      if (event === 'PASSWORD_RECOVERY' && session?.user) {
        enter(session.user, session.access_token);
        navigate('/reset-password', { replace: true });
        return;
      }
      if (event === 'TOKEN_REFRESHED' && session?.user) {
        setUser((previous) => keepCurrentAvatar(previous, session.user));
        setAuthReady(true);
        return;
      }
      if (!session) setAuthReady(true);
    });

    return () => subscription.unsubscribe();
  }, []);

  const loginEmail = async (email, password) => {
    setApiError(null);
    setEntering(true); // first: the session arrives before this answer does
    try {
      const result = await loginWithEmail(email, password);
      if (result?.accessToken) navigate('/dashboard');
      return result;
    } catch (error) {
      setEntering(false);
      throw error;
    }
  };

  const signUpEmail = async (email, password) => {
    setApiError(null);
    const result = await signUpWithEmail(email, password);
    if (result?.accessToken) {
      setEntering(true);
      navigate('/dashboard');
      return { needsConfirmation: false };
    }
    return { needsConfirmation: true };
  };

  const loginWith = async (provider, start) => {
    setLoading(true);
    setApiError(null);
    signingIn(true);
    try {
      await start(); // The browser goes to Google or GitHub; onAuthChange gets the answer.
    } catch (err) {
      signingIn(false);
      console.error(`${provider} login error:`, err);
      setApiError(signInProblem(err, provider));
    } finally {
      setLoading(false);
    }
  };

  const loginGoogle = () => loginWith('Google', loginWithGoogleAndCalendar);
  const loginGitHub = () => loginWith('GitHub', loginWithGitHub);

  return {
    user, authReady, loading, apiError, entering, entered,
    clearError: () => setApiError(null),
    loginEmail, signUpEmail, loginGoogle, loginGitHub, logout,
    changeAvatar, changeName, refresh, addMeeting,
  };
}
