const supabaseAdmin = require('../supabaseClient');

const DEV_BYPASS = !supabaseAdmin && process.env.NODE_ENV !== 'production';

if (!supabaseAdmin) {
  console.warn('⚠️ WARNING: Supabase env vars not set. Authentication bypass is available for LOCAL DEV ONLY (disabled in production).');
}

// A page asks for several things at once, and Supabase is a trip across the internet:
// one check counts for half a minute. A sign-in that ends elsewhere is noticed then.
const KNOWN_FOR = 30_000;
const MOST_KNOWN = 1000;
const known = new Map(); // token -> { answer, until }

function whoIs(token) {
  const now = Date.now();
  const before = known.get(token);
  if (before && before.until > now) return before.answer;
  const answer = supabaseAdmin.auth.getUser(token).then(({ data, error }) => {
    if (error || !data?.user) throw new Error(error?.message || 'No user found');
    return data.user;
  });
  known.delete(token);
  if (known.size >= MOST_KNOWN) known.delete(known.keys().next().value); // the oldest
  known.set(token, { answer, until: now + KNOWN_FOR });
  answer.catch(() => { if (known.get(token)?.answer === answer) known.delete(token); }); // only a yes is remembered
  return answer;
}
/** After an account is deleted, or its details changed. */
const forgetUser = (uid) => Promise.all([...known].map(([token, { answer }]) => answer.then((user) => { if (user.id === uid) known.delete(token); }, () => {})));

const verifyToken = async (req, res, next) => {
  // Already verified earlier in this request (large-body routes check twice).
  if (req.user) return next();

  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Missing or invalid token format' });
  }

  const token = authHeader.split('Bearer ')[1];

  if (!supabaseAdmin) {
    // Fail closed in production: never mint users from attacker-supplied tokens.
    if (!DEV_BYPASS) {
      return res.status(503).json({ error: 'Authentication is not configured on this server' });
    }
    // Local-dev convenience only (NODE_ENV !== 'production')
    req.user = { uid: "DEV_MOCK_UID_" + token.substring(0, 5), email: "dev@localhost" };
    return next();
  }

  try {
    const user = await whoIs(token);
    req.user = { uid: user.id, email: user.email, ...user };
    next();
  } catch (error) {
    console.error('Error verifying Supabase token:', error.message);
    return res.status(401).json({ error: 'Unauthorized: Invalid token' });
  }
};

module.exports = verifyToken;
module.exports.forgetUser = forgetUser;
