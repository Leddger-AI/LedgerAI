// New passwords need this many characters. Older, shorter ones still work.
export const PASSWORD_LENGTH = 12;

const PROBLEMS = {
  // The same words for a wrong address and a wrong password, so nobody can find
  // out here who has an account.
  invalid_credentials: 'The email address or the password is not right.',
  email_not_confirmed: 'Confirm your email address first: open the link in the email we sent you.',
  user_already_exists: 'This address already has an account. Sign in, or reset the password.',
  email_exists: 'This address already has an account. Sign in, or reset the password.',
  weak_password: 'Choose a longer password that is harder to guess.',
  same_password: 'This is your current password. Choose a different one.',
  email_address_invalid: 'Check the email address.',
  validation_failed: 'Check the email address.',
  signup_disabled: 'New accounts are turned off on this site at the moment.',
  over_request_rate_limit: 'Too many tries. Wait a few minutes, then try again.',
  over_email_send_rate_limit: 'Too many emails were asked for. Wait a few minutes, then try again.',
  otp_expired: 'This link has expired or was used before. Ask for a new one.',
  access_denied: 'You were not signed in. Try again, and allow access when you are asked.',
  provider_disabled: 'This way of signing in is not set up on this site.',
  reauthentication_needed: 'Sign out, sign in again, and then change the password.',
  session_not_found: 'You are not signed in any more. Sign in and try again.',
};

/** What went wrong while signing in, in words that say what to do next. */
export function signInProblem(error, provider) {
  if (PROBLEMS[error?.code]) return PROBLEMS[error.code];
  if (/provider is not enabled|unsupported provider/i.test(error?.message)) return `Signing in with ${provider || 'this service'} is not set up on this site.`;
  if (/fetch|network/i.test(error?.message)) return 'The sign-in service could not be reached. Check your connection and try again.';
  return 'That did not work. Try again in a moment.';
}
