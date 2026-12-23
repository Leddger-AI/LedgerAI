// The website's address, for sending people back after Google. A poisoned or
// mistyped value must not turn that into a redirect to another kind of link.
function safeFrontendUrl() {
  const fallback = 'http://localhost:5173';
  const raw = process.env.FRONTEND_URL || fallback;
  try {
    const u = new URL(raw);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return fallback;
    return raw.replace(/\/$/, '');
  } catch {
    return fallback;
  }
}

module.exports = { safeFrontendUrl };
