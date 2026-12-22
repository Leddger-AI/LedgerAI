const supabaseAdmin = require('../supabaseClient');

const DEV_BYPASS = !supabaseAdmin && process.env.NODE_ENV !== 'production';

if (!supabaseAdmin) {
  console.warn('⚠️ WARNING: Supabase env vars not set. Authentication bypass is available for LOCAL DEV ONLY (disabled in production).');
}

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
    const { data: { user }, error } = await supabaseAdmin.auth.getUser(token);
    if (error || !user) {
      console.error('Error verifying Supabase token:', error?.message || 'No user found');
      return res.status(401).json({ error: 'Unauthorized: Invalid token' });
    }
    req.user = { uid: user.id, email: user.email, ...user };
    next();
  } catch (error) {
    console.error('Error verifying Supabase token:', error.message);
    return res.status(401).json({ error: 'Unauthorized: Invalid token' });
  }
};

module.exports = verifyToken;
