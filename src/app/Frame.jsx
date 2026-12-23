import { Fragment, Suspense, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, Loader2, Menu, X } from 'lucide-react';
import DashboardPage from './DashboardPage.jsx';
import { GROUPS, PAGES, pageAt, pathOf } from './pageList.js';

function AuthErrorDialog({ session }) {
  if (!session.authErrorModal) return null;
  return (
    <div className="modal-overlay">
      <div className="glass-panel modal-content" style={{ maxWidth: '500px', border: '1px solid rgba(244, 63, 94, 0.3)' }}>
        <div className="modal-header">
          <h3 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--color-pink)' }}>
            <AlertCircle size={20} />
            Auth Provider Disabled
          </h3>
          <X className="modal-close-btn" size={18} onClick={() => session.clearAuthError()} />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', fontSize: '13px', lineHeight: '1.5' }}>
          <p style={{ color: 'var(--text-primary)', fontWeight: '600' }}>
            Supabase returned an <code>auth/operation-not-allowed</code> error.
          </p>
          <p style={{ color: 'var(--text-secondary)' }}>
            This means Google Sign-In is not enabled as a sign-in provider in your Supabase project.
          </p>

          <div style={{ backgroundColor: 'rgba(244, 63, 94, 0.05)', padding: '12px 16px', borderRadius: '8px', border: '1px solid rgba(244, 63, 94, 0.15)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <span style={{ fontWeight: 'bold', color: 'var(--text-primary)' }}>How to resolve this in Supabase:</span>
            <ol style={{ margin: '0', paddingLeft: '20px', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <li>Go to your <strong>Supabase Dashboard</strong>.</li>
              <li>Click on <strong>Authentication</strong> in the left sidebar.</li>
              <li>Navigate to the <strong>Providers</strong> tab.</li>
              <li>Find <strong>Google</strong> and toggle it to <strong>Enable</strong>.</li>
            </ol>
          </div>

          <p style={{ color: 'var(--text-muted)' }}>
            To proceed without configuring Supabase right now, you can enter **Sandbox Demo Mode** to explore the complete dashboard and Recharts integrations.
          </p>
        </div>

        <div className="modal-footer" style={{ marginTop: '10px' }}>
          <button 
            className="alert-btn secondary"
            onClick={() => session.clearAuthError()}
            style={{ padding: '10px 18px', fontSize: '13px' }}
          >
            Close
          </button>
          <button 
            className="alert-btn primary"
            onClick={session.enterDemoMode}
            style={{ 
              padding: '10px 18px', 
              fontSize: '13px', 
              backgroundColor: 'var(--color-cyan)', 
              color: 'var(--white)', 
              fontWeight: '600',
              boxShadow: '0 0 10px var(--color-cyan-glow)' 
            }}
          >
            Explore Sandbox Mode
          </button>
        </div>
      </div>
    </div>
  );
}

/** The menu and the page beside it. */
export default function Frame({ session, data }) {
  const { user } = session;
  const location = useLocation();
  const navigate = useNavigate();
  // Sub-navigation drawer for phone/tablet widths (always visible on laptop)
  const [navDrawerOpen, setNavDrawerOpen] = useState(false);

  // Unknown addresses have no page and show "Page not found", not Home.
  const page = pageAt(location.pathname);
  const group = page?.group || 'Home';

  const openPage = (id) => {
    const path = pathOf(id);
    if (path) navigate(path);
    setNavDrawerOpen(false);
  };

  useEffect(() => {
    if (!navDrawerOpen) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setNavDrawerOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navDrawerOpen]);

  return (
    <div className="layout-wrapper">
      {/* MINI SIDEBAR (LEVEL 1) */}
      <aside className="mini-sidebar">
        {/* Avatar Area */}
        <div className="mini-sidebar-header">
          <img 
            src={user?.photoURL || "https://api.dicebear.com/7.x/initials/svg?seed=" + encodeURIComponent(user?.displayName || user?.email || "U")} 
            alt="Profile" 
            className="mini-avatar"
            title={`${user?.displayName || user?.email || "User"}`}
          />
        </div>

        {/* Primary Nav Icons */}
        <nav className="mini-sidebar-nav">
          {GROUPS.map((nav) => {
            const Icon = nav.icon;
            const isActive = group === nav.id;
            return (
              <button
                type="button"
                key={nav.id}
                className={`mini-nav-item ${isActive ? 'active' : ''}`}
                onClick={() => openPage(PAGES.find((p) => p.group === nav.id).id)}
                title={nav.id}
                aria-label={nav.id}
                aria-current={isActive ? 'page' : undefined}
              >
                <Icon size={18} strokeWidth={isActive ? 2.5 : 2} />
                {data.activeAlerts > 0 && nav.id === 'Home' && (
                  <span className="mini-nav-dot" />
                )}
              </button>
            );
          })}
        </nav>
      </aside>

      <div className="app-container">
        {/* Backdrop for the sub-navigation drawer on phone/tablet */}
        {navDrawerOpen && (
          <div className="nav-drawer-backdrop" onClick={() => setNavDrawerOpen(false)} aria-hidden="true" />
        )}
        {/* SECONDARY SIDEBAR (LEVEL 2) — a slide-in drawer below laptop width */}
        <aside className={`secondary-sidebar expanded ${navDrawerOpen ? 'drawer-open' : ''}`} aria-label={`${group} navigation`}>
          <div className="secondary-sidebar-header">
            <h2 className="secondary-title">{group}</h2>
            <button
              type="button"
              className="drawer-close-btn"
              onClick={() => setNavDrawerOpen(false)}
              aria-label="Close menu"
            >
              <X size={18} />
            </button>
          </div>
          
          <div className="secondary-sidebar-content">
            {/* Navigation Groups */}
            <nav className="secondary-nav-group">
              {PAGES.filter((p) => p.group === group).map((item) => {
                const ItemIcon = item.icon;
                const isActive = item === page;
                const color = isActive ? 'var(--ink)' : 'inherit';
                return (
                  <Fragment key={item.id}>
                    {item.lineAbove && <hr style={{ border: 0, borderTop: '1px solid var(--line)', margin: '8px 0' }} />}
                    <button
                      type="button"
                      className={`secondary-nav-item ${isActive ? 'active' : ''}`}
                      onClick={() => openPage(item.id)}
                      aria-current={isActive ? 'page' : undefined}
                    >
                      <ItemIcon size={16} strokeWidth={1.5} style={{ color }} />
                      <span style={{ color }}>{item.label}</span>
                      {item.id === 'Alerts' && data.activeAlerts > 0 && (
                        <span className="nav-count-badge" style={{ color, marginLeft: 'auto', fontSize: '12px' }}>
                          {data.activeAlerts}
                        </span>
                      )}
                    </button>
                  </Fragment>
                );
              })}
            </nav>
          </div>
        </aside>

      {/* --- MAIN WORKSPACE --- */}
      <div className="main-content">
        {/* Compact header shown only below laptop width: opens the section menu */}
        <header className="compact-topbar">
          <button
            type="button"
            className="compact-menu-btn"
            onClick={() => setNavDrawerOpen(true)}
            aria-label={`Open ${group} menu`}
            aria-expanded={navDrawerOpen}
          >
            <Menu size={18} />
          </button>
          <div className="compact-topbar-title">
            <span className="compact-topbar-section">{group}</span>
            <span className="compact-topbar-page">{page?.label || 'Page not found'}</span>
          </div>
        </header>

        {/* --- VIEWPORT --- */}
        <main className="dashboard-viewport">
          {session.apiError && (
            <div className="glass-panel alert-item danger" style={{ marginBottom: '20px', padding: '16px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                <div className="alert-icon-wrapper danger" style={{ width: '32px', height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '50%', backgroundColor: 'rgba(244, 63, 94, 0.1)', color: 'var(--color-pink)' }}>
                  <AlertCircle size={18} />
                </div>
                <div>
                  <h4 style={{ margin: 0, fontWeight: 600, color: 'var(--text-primary)', fontSize: '14px' }}>Sync Error</h4>
                  <p style={{ margin: '2px 0 0 0', color: 'var(--text-secondary)', fontSize: '13px' }}>{session.apiError}</p>
                </div>
              </div>
              <X 
                size={16} 
                style={{ cursor: 'pointer', color: 'var(--text-muted)' }} 
                onClick={() => session.clearError()} 
              />
            </div>
          )}
          
          {/* Main Dashboard Panel — pages load on demand; only this area shows a loader */}
          <Suspense fallback={<div className="page-loading" role="status"><Loader2 size={20} className="spin" /> Loading…</div>}>
            <DashboardPage page={page} session={session} data={data} onNavigate={openPage} />
          </Suspense>
        </main>
      </div>

      <AuthErrorDialog session={session} />
    </div>
    </div>
  );
}
