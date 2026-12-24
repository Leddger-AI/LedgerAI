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
import { DEMO_TOKEN } from './useLedgerData.js';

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
  if (previous?.id === normalized?.id) Object.assign(normalized, { photoURL: previous.photoURL, isAdmin: previous.isAdmin });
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
    if (token && token !== DEMO_TOKEN) await loadData(token);
  };

  /** Saves a meeting, then reloads: the server calculates person-hours and budget alerts. */
  const addMeeting = async (meeting) => {
    await data.saveMeeting(meeting);
    await refresh();
  };

  // Merge Supabase profiles.avatar_url (Cloudinary) into session user.
  // Auth metadata alone never carries the uploaded avatar, so without this
  // the menu falls back to initials after every refresh.
  const mergeProfileAvatar = useCallback(async (accessToken, userId) => {
    const generation = avatarChangeGenerationRef.current;
    try {
      const res = await fetch(`${API_BASE_URL}/api/user/profile`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!res.ok) return;
      const data = await res.json().catch(() => ({}));
      if (data && Object.hasOwn(data, 'avatar_url') && generation === avatarChangeGenerationRef.current) {
        setUser((prev) => (prev && prev.id === userId ? { ...prev, photoURL: data.avatar_url || null, isAdmin: data.is_admin === true } : prev));
      }
    } catch (_) { /* avatar is optional — never break auth */ }
  }, []);

  const changeAvatar = useCallback((url) => {
    avatarChangeGenerationRef.current += 1;
    setUser((prev) => (prev ? { ...prev, photoURL: url || null } : prev));
  }, []);

  // The dashboard opens at once; meetings and the photo arrive when they arrive.
  // Pages that show meetings wait for `data.ready`.
  const enter = (authUser, token) => {
    const uid = authUser.id || authUser.email;
    if (lastSignedInUidRef.current && lastSignedInUidRef.current !== uid) clearData();
    lastSignedInUidRef.current = uid;
    setUser((previous) => keepCurrentAvatar(previous, authUser));
    setAuthReady(true);
    loadData(token);
    mergeProfileAvatar(token, authUser.id);
  };

  useEffect(() => {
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
      if (event === 'TOKEN_REFRESHED' && session?.user) {
        setUser((previous) => keepCurrentAvatar(previous, session.user));
        setAuthReady(true);
        return;
      }
      if (!session) {
        const localUser = localStorage.getItem('authUser');
        if (localUser && localUser.includes('Demo Mode')) {
          try {
            setUser(JSON.parse(localUser));
            data.showEmpty();
          } catch {
            localStorage.removeItem('authUser');
          }
        }
        setAuthReady(true);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const loginEmail = async (email, password) => {
    setApiError(null);
    const result = await loginWithEmail(email, password);
    if (result?.accessToken) {
      navigate('/dashboard');
    }
    return result;
  };

  const signUpEmail = async (email, password) => {
    setApiError(null);
    const result = await signUpWithEmail(email, password);
    if (result?.accessToken) {
      navigate('/dashboard');
      return { needsConfirmation: false };
    }
    return { needsConfirmation: true };
  };

  const loginWith = async (provider, start) => {
    setLoading(true);
    setApiError(null);
    try {
      // Supabase OAuth redirects — this call returns after redirect
      // The actual session is picked up by onAuthChange listener
      await start();
      // After redirect, session will be set by the auth state change listener
      return true;
    } catch (err) {
      console.error(`${provider} login error:`, err);
      if (err.message?.includes('popup') || err.message?.includes('cancelled')) {
        return false;
      } else if (err.message?.includes('provider') || err.message?.includes('not enabled')) {
        setApiError(`${provider} Sign-In is not enabled in your Supabase project.`);
      } else {
        setApiError("Authentication failed: " + err.message);
      }
      return false;
    } finally {
      setLoading(false);
    }
  };

  const loginGoogle = () => loginWith('Google', loginWithGoogleAndCalendar);
  const loginGitHub = () => loginWith('GitHub', loginWithGitHub);

  const enterDemoMode = () => {
    const demoUser = {
      displayName: "Sarah Jenkins (Demo Mode)",
      photoURL: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=100&h=100&q=80",
      email: "demo@ledgerai.co"
    };
    setUser(demoUser);
    localStorage.setItem('authUser', JSON.stringify(demoUser));
    data.showEmpty();
  };

  const toggleDemo = () => {
    if (user?.displayName?.includes('Demo Mode')) setUser(null);
    else enterDemoMode();
  };

  return {
    user, authReady, loading, apiError,
    clearError: () => setApiError(null),
    loginEmail, signUpEmail, loginGoogle, loginGitHub, logout, enterDemoMode, toggleDemo,
    changeAvatar, refresh, addMeeting,
  };
}
