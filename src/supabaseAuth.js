import { supabase } from './supabaseClient';

// Opt-in local UI testing against the API's development auth bypass.
// Vite removes this branch from production builds because DEV is false.
const localEmailTest = import.meta.env.DEV && import.meta.env.VITE_LOCAL_EMAIL_TEST === 'true';
const localTestToken = 'demo-access-token';
const localTestUser = {
  id: 'local-email-test',
  email: 'local-email-test@example.invalid',
  user_metadata: { full_name: 'Local Email Test' },
};

/**
 * Google OAuth login.
 * @returns {Promise<{user: any, accessToken: string, providerToken: string|null}>}
 */
export const loginWithGoogleAndCalendar = async () => {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${window.location.origin}/dashboard`,
    },
  });

  if (error) {
    console.error('Google/Supabase login error:', error);
    throw error;
  }

  return data;
};

/**
 * GitHub OAuth login.
 * @returns {Promise<{user: any, accessToken: string, providerToken: string|null}>}
 */
export const loginWithGitHub = async () => {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'github',
    options: {
      redirectTo: `${window.location.origin}/dashboard`,
    },
  });

  if (error) {
    console.error('GitHub/Supabase login error:', error);
    throw error;
  }

  return data;
};

/**
 * Email/Password login.
 * @returns {Promise<{user: any, accessToken: string}>}
 */
export const loginWithEmail = async (email, password) => {
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) {
    console.error('Email/Password login error:', error);
    throw error;
  }

  return {
    user: data.user,
    accessToken: data.session?.access_token,
  };
};

/**
 * Email/Password sign-up.
 * @returns {Promise<{user: any, accessToken: string|null}>}
 */
export const signUpWithEmail = async (email, password) => {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
  });

  if (error) {
    console.error('Sign-up error:', error);
    throw error;
  }

  return {
    user: data.user,
    accessToken: data.session?.access_token || null,
  };
};

const orThrow = ({ data, error }) => { if (error) throw error; return data; };

/** Sends a link that leads to /reset-password. The answer is the same whether or not the address has an account. */
export const requestPasswordReset = async (email) => orThrow(await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/dashboard` }));

/** Sends the "confirm your address" email once more. */
export const resendConfirmation = async (email) => orThrow(await supabase.auth.resend({ type: 'signup', email }));

export const changePassword = async (password) => orThrow(await supabase.auth.updateUser({ password }));

/** Signs out this browser, or every device with 'global'. */
export const signOut = async (scope = 'local') => {
  const { error } = await supabase.auth.signOut({ scope });
  if (error) {
    console.error('Sign-out error:', error);
    throw error;
  }
};

/**
 * Get the current session (user + access token).
 * Returns null if no active session.
 */
export const getCurrentSession = async () => {
  if (localEmailTest) return { user: localTestUser, accessToken: localTestToken, providerToken: null };
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return null;

  return {
    user: session.user,
    accessToken: session.access_token,
    providerToken: session.provider_token || null,
  };
};

/**
 * Get the current user's access token for API calls.
 * Replaces auth.currentUser.getIdToken() from Firebase.
 * @returns {Promise<string|null>}
 */
export const getAuthToken = async () => {
  if (localEmailTest) return localTestToken;
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return null;

  // Proactive refresh if the access token expires within 90 seconds
  const nowSec = Math.floor(Date.now() / 1000);
  if (session.expires_at && session.expires_at - nowSec < 90) {
    try {
      const { data: refreshed, error } = await supabase.auth.refreshSession();
      if (!error && refreshed?.session?.access_token) {
        return refreshed.session.access_token;
      }
    } catch (_) {
      // Fall back to existing token if refresh call fails transiently
    }
  }

  return session.access_token || null;
};

/**
 * Force-refresh the current Supabase session and return the new access token.
 * @returns {Promise<string|null>}
 */
export const refreshAuthToken = async () => {
  if (localEmailTest) return localTestToken;
  try {
    const { data, error } = await supabase.auth.refreshSession();
    if (error || !data?.session?.access_token) return null;
    return data.session.access_token;
  } catch {
    return null;
  }
};

/**
 * Get the current user object.
 * Replaces auth.currentUser from Firebase.
 * @returns {Promise<object|null>}
 */
export const getCurrentUser = async () => {
  if (localEmailTest) return localTestUser;
  const { data: { user } } = await supabase.auth.getUser();
  return user;
};

/**
 * Subscribe to auth state changes.
 * @param {(event: string, session: any) => void} callback
 * @returns {{unsubscribe: () => void}} subscription
 */
export const onAuthChange = (callback) => {
  if (localEmailTest) {
    const timer = setTimeout(() => callback('INITIAL_SESSION', { user: localTestUser, access_token: localTestToken }), 0);
    return { unsubscribe: () => clearTimeout(timer) };
  }
  const { data: { subscription } } = supabase.auth.onAuthStateChange(callback);
  return subscription;
};

/**
 * Get the current user's linked OAuth identities.
 * @returns {Promise<Array>} Array of identity objects with provider info
 */
export const getUserIdentities = async () => {
  const { data: { user } } = await supabase.auth.getUser();
  return user?.identities || [];
};

/**
 * Add an OAuth provider to the account that is signed in now. Unlike signing in
 * again, this can never switch the user to a different account.
 * Needs "Allow manual linking" turned on in Supabase > Authentication.
 * @param {'github'|'google'} provider
 */
export const linkProvider = async (provider) => {
  const { error } = await supabase.auth.linkIdentity({
    provider,
    options: { redirectTo: `${window.location.origin}/dashboard` },
  });
  if (error) throw error;
};

/**
 * Unlink an OAuth provider from the current user.
 * @param {object} identity - one entry from getUserIdentities()
 * @returns {Promise<{error: string|null}>}
 */
export const unlinkProvider = async (identity) => {
  const { error } = await supabase.auth.unlinkIdentity(identity);
  if (error) {
    console.error(`Failed to unlink ${identity.provider}:`, error);
    return { error: error.message };
  }
  return { error: null };
};
