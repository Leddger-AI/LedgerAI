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
  if (previous?.id === normalized?.id) normalized.photoURL = previous.photoURL;
  return normalized;
}

/** Who is signed in, and every way to sign in or out. Loads `data` when that changes. */
export default function useSession(data) {
  const navigate = useNavigate();
  const { clear: clearData, load } = data;

  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  // Starts false: only an explicit login turns it on. Reloads stay silent.
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState(null);
  const [authErrorModal, setAuthErrorModal] = useState(null);

  // Short minimum for the sign-in loader: long enough to avoid a flash,
  // short enough that the dashboard opens without a noticeable wait.
  const MIN_LOADING_MS = 600;
  const MAX_LOADING_MS = 15000;
  const LOGIN_ANIM_KEY = 'led_login_anim_done';
  const loadingStartRef = useRef(Date.now());
  const hasShownLoginLoaderRef = useRef(
    typeof sessionStorage !== 'undefined' && sessionStorage.getItem(LOGIN_ANIM_KEY) === '1'
  );
  const expectFreshLoginRef = useRef(false);
  const lastSignedInUidRef = useRef(null);
  const stopTimeoutRef = useRef(null);
  const failsafeRef = useRef(null);
  const avatarChangeGenerationRef = useRef(0);

  const clearLoginAnimFlag = useCallback(() => {
    hasShownLoginLoaderRef.current = false;
    try { sessionStorage.removeItem(LOGIN_ANIM_KEY); } catch (_) { /* ignore */ }
  }, []);
  
  const startLoading = useCallback((force = false) => {
    // Only show fullscreen welcome animation on actual login, once per tab session.
    // Persisted in sessionStorage so Vite HMR remounts / tab restores can't retrigger it.
    // Route changes / refetches must not retrigger it.
    if (!force && hasShownLoginLoaderRef.current) return;
    hasShownLoginLoaderRef.current = true;
    try { sessionStorage.setItem(LOGIN_ANIM_KEY, '1'); } catch (_) { /* ignore */ }
    if (stopTimeoutRef.current) {
      clearTimeout(stopTimeoutRef.current);
      stopTimeoutRef.current = null;
    }
    if (failsafeRef.current) {
      clearTimeout(failsafeRef.current);
      failsafeRef.current = null;
    }
    loadingStartRef.current = Date.now();
    setLoading(true);
    // Failsafe: never hang on fullscreen loader (e.g. fetch hangs, lottie CDN down)
    failsafeRef.current = setTimeout(() => {
      failsafeRef.current = null;
      setLoading(false);
    }, MAX_LOADING_MS);
  }, []);
  
  const stopLoading = useCallback(() => {
    const elapsed = Date.now() - loadingStartRef.current;
    if (stopTimeoutRef.current) {
      clearTimeout(stopTimeoutRef.current);
      stopTimeoutRef.current = null;
    }
    const finish = () => {
      stopTimeoutRef.current = null;
      if (failsafeRef.current) {
        clearTimeout(failsafeRef.current);
        failsafeRef.current = null;
      }
      setLoading(false);
    };
    if (elapsed < MIN_LOADING_MS) {
      stopTimeoutRef.current = setTimeout(finish, MIN_LOADING_MS - elapsed);
    } else {
      finish();
    }
  }, []);

  // The one way state is cleared on sign-out, so no message or personal data
  // reaches the next person who signs in.
  const resetAuthState = useCallback(() => {
    avatarChangeGenerationRef.current += 1;
    setLoading(false);
    setUser(null);
    clearData();
    setApiError(null);
    setAuthErrorModal(null);
    localStorage.removeItem('authUser');
  }, [clearData]);

  const logout = async () => {
    try { await supabaseSignOut(); } catch (e) { console.warn('Supabase signOut error:', e); }
    clearLoginAnimFlag();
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
  // the header falls back to dicebear after every refresh.
  const mergeProfileAvatar = useCallback(async (accessToken, userId) => {
    const generation = avatarChangeGenerationRef.current;
    try {
      const res = await fetch(`${API_BASE_URL}/api/user/profile`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!res.ok) return;
      const data = await res.json().catch(() => ({}));
      if (data && Object.hasOwn(data, 'avatar_url') && generation === avatarChangeGenerationRef.current) {
        setUser((prev) => (prev && prev.id === userId ? { ...prev, photoURL: data.avatar_url || null } : prev));
      }
    } catch (_) { /* avatar is optional — never break auth */ }
  }, []);

  const changeAvatar = useCallback((url) => {
    avatarChangeGenerationRef.current += 1;
    setUser((prev) => (prev ? { ...prev, photoURL: url || null } : prev));
  }, []);

  // Auth persistence listener (Supabase)
  useEffect(() => {
    // Check existing session on mount — silent refresh, no fullscreen animation
    getCurrentSession().then(async (session) => {
      if (session) {
        // Remember who is already signed in. Opening LedgerAI in another tab
        // re-sends SIGNED_IN here; without this it looked like a new login and
        // the full-screen loader threw away whatever was being typed.
        lastSignedInUidRef.current = session.user.id || session.user.email;
        setUser((previous) => keepCurrentAvatar(previous, session.user));
        await Promise.allSettled([
          loadData(session.accessToken),
          mergeProfileAvatar(session.accessToken, session.user.id),
        ]);
        setLoading(false);
        setAuthReady(true);
      }
      // If no session, don't set authReady yet — wait for onAuthChange
      // to fire (handles OAuth redirect where session isn't available immediately)
    });

    // Subscribe to auth state changes
    const subscription = onAuthChange(async (event, session) => {
      if (event === 'SIGNED_OUT') {
        clearLoginAnimFlag();
        lastSignedInUidRef.current = null;
        expectFreshLoginRef.current = false;
        if (stopTimeoutRef.current) {
          clearTimeout(stopTimeoutRef.current);
          stopTimeoutRef.current = null;
        }
        resetAuthState();
        setAuthReady(true);
        return;
      }

      // Supabase re-emits SIGNED_IN on tab/window focus when it recovers the
      // stored session — that is NOT a fresh login. Only animate when:
      // (a) explicit login gesture set expectFreshLoginRef, or
      // (b) OAuth redirect just landed (URL hash has tokens), or
      // (c) a DIFFERENT user signed in.
      if (event === 'SIGNED_IN' && session?.user) {
        const uid = session.user.id || session.user.email;
        const isOAuthRedirect = typeof window !== 'undefined' &&
          (window.location.hash.includes('access_token') ||
           window.location.hash.includes('code=') ||
           window.location.search.includes('code='));
        const isFresh = expectFreshLoginRef.current || isOAuthRedirect ||
          lastSignedInUidRef.current === null || lastSignedInUidRef.current !== uid;
        expectFreshLoginRef.current = false;
        lastSignedInUidRef.current = uid;
        // Clean OAuth hash/code so a later tab switch can't look like a fresh redirect
        if (isOAuthRedirect && typeof window !== 'undefined' && window.history?.replaceState) {
          window.history.replaceState({}, document.title, window.location.pathname);
        }
        setUser((previous) => keepCurrentAvatar(previous, session.user));
        if (isFresh) {
          startLoading(true);
          await Promise.allSettled([
            loadData(session.access_token),
            mergeProfileAvatar(session.access_token, session.user.id),
          ]);
          stopLoading();
        } else {
          await Promise.allSettled([
            loadData(session.access_token),
            mergeProfileAvatar(session.access_token, session.user.id),
          ]);
          setLoading(false);
        }
        setAuthReady(true);
        return;
      }

      // For TOKEN_REFRESHED: silently update tokens without loading animation
      if (event === 'TOKEN_REFRESHED' && session?.user) {
        setUser((previous) => keepCurrentAvatar(previous, session.user));
        setAuthReady(true);
        return;
      }

      // For INITIAL_SESSION and other events with no session
      if (!session) {
        setLoading(false);
        const localUser = localStorage.getItem('authUser');
        if (localUser && localUser.includes("Demo Mode")) {
          try {
            setUser(JSON.parse(localUser));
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
    expectFreshLoginRef.current = true;
    setApiError(null);
    setAuthErrorModal(null);
    const result = await loginWithEmail(email, password);
    if (result?.accessToken) {
      navigate('/dashboard');
    }
    return result;
  };

  const signUpEmail = async (email, password) => {
    expectFreshLoginRef.current = true;
    setApiError(null);
    setAuthErrorModal(null);
    const result = await signUpWithEmail(email, password);
    if (result?.accessToken) {
      navigate('/dashboard');
      return { needsConfirmation: false };
    }
    return { needsConfirmation: true };
  };

  const loginWith = async (provider, start) => {
    expectFreshLoginRef.current = true;
    startLoading(true);
    setApiError(null);
    setAuthErrorModal(null);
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
        setAuthErrorModal({
          type: 'operation-not-allowed',
          message: `${provider} Sign-In is not enabled in your Supabase project.`,
          detail: err.message
        });
      } else {
        setApiError("Authentication failed: " + err.message);
      }
      return false;
    } finally {
      stopLoading();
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
    clearData();
    setAuthErrorModal(null);
  };

  const toggleDemo = () => {
    if (user?.displayName?.includes('Demo Mode')) setUser(null);
    else enterDemoMode();
  };

  return {
    user, authReady, loading, apiError, authErrorModal,
    clearError: () => setApiError(null),
    clearAuthError: () => setAuthErrorModal(null),
    loginEmail, signUpEmail, loginGoogle, loginGitHub, logout, enterDemoMode, toggleDemo,
    changeAvatar, refresh, addMeeting,
  };
}
