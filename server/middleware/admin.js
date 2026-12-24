/**
 * Lets only the people named in ADMIN_EMAILS (comma separated) through. With
 * nobody named, nobody is. The address must be confirmed, so signing up with
 * someone else's address is not enough.
 */
const isAdmin = (user) => {
  const admins = (process.env.ADMIN_EMAILS || '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
  return Boolean(user?.email && user.email_confirmed_at && admins.includes(user.email.toLowerCase()));
};

const requireAdmin = (req, res, next) => (
  isAdmin(req.user) ? next() : res.status(403).json({ error: 'Only the person who runs this server can see this.' })
);

module.exports = { isAdmin, requireAdmin };
