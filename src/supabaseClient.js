// Only the sign-in part of Supabase: the data comes from our own server, and the
// whole library is more than twice as large.
import { AuthClient } from '@supabase/auth-js';

const defaultSupabaseUrl = 'https://tcoxhlhxhsqktztlwqvw.supabase.co';
const defaultAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRjb3hobGh4aHNxa3R6dGx3cXZ3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODYzNjQ2MDksImV4cCI6MjEwMTk0MDYwOX0.q3asDVQaAoCedrDr1xINCrZP7bjg8bcUGY-JXMGzdzo';

export const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || defaultSupabaseUrl;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || defaultAnonKey;

if (!import.meta.env.VITE_SUPABASE_URL || !import.meta.env.VITE_SUPABASE_ANON_KEY) {
  console.warn('VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY not set in environment; using fallback configuration.');
}

let client;
try {
  const { href, hostname } = new URL('auth/v1', `${supabaseUrl.replace(/\/+$/, '')}/`);
  client = {
    auth: new AuthClient({
      url: href,
      headers: { apikey: supabaseAnonKey, Authorization: `Bearer ${supabaseAnonKey}` },
      storageKey: `sb-${hostname.split('.')[0]}-auth-token`, // as the whole library names it, so everybody stays signed in
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      flowType: 'implicit',
    }),
  };
} catch (error) {
  console.error('Supabase client initialization failed, falling back to mock client:', error);
  client = {
    auth: {
      signInWithOAuth: async () => ({ data: null, error: new Error('Supabase client unavailable') }),
      signInWithPassword: async () => ({ data: {}, error: new Error('Supabase client unavailable') }),
      signUp: async () => ({ data: {}, error: new Error('Supabase client unavailable') }),
      signOut: async () => ({ error: null }),
      getSession: async () => ({ data: { session: null }, error: null }),
      getUser: async () => ({ data: { user: null }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
      unlinkIdentity: async () => ({ error: new Error('Supabase client unavailable') }),
    },
  };
}

export const supabase = client;
