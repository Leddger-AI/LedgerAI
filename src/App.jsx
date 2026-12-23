import { useState, useMemo, lazy, Suspense, useEffect, useRef, useCallback } from 'react';
import { Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Sparkles, AlertCircle, X } from 'lucide-react';
import './App.css';
import './DashboardShell.css';
import { NOT_LIVE, PATH_TAB_MAP, TAB_PATH_MAP } from './dashboardTabs.js';
import { loginWithGoogleAndCalendar, loginWithGitHub, onAuthChange, signOut as supabaseSignOut, getCurrentSession } from './supabaseAuth';
import DashboardShell from './DashboardShell.jsx';
import Navbar from './Navbar.jsx';
import ProjectsView from './ProjectsView.jsx';
import TeamsView from './TeamsView.jsx';
import CalendarView from './CalendarView.jsx';
import AlertsView from './AlertsView.jsx';
import SettingsView from './SettingsView.jsx';
import FilesView from './FilesView.jsx';
import MeetView from './MeetView.jsx';
import ExportView from './ExportView.jsx';
// Heavy route views load lazily so the initial chunk stays small
const LandingPage = lazy(() => import('./LandingPage.jsx'));
const KnowledgeBase = lazy(() => import('./KnowledgeBase.jsx'));
const ReportsView = lazy(() => import('./ReportsView.jsx'));
const SourcingView = lazy(() => import('./SourcingView.jsx'));
const BulkCampaignView = lazy(() => import('./BulkCampaignView.jsx'));
const RosterStudioView = lazy(() => import('./RosterStudioView.jsx'));
const EmailAutomationView = lazy(() => import('./EmailAutomationView.jsx'));
const AnalysisView = lazy(() => import('./AnalysisView.jsx'));
import AnalyticsPage from './pages/AnalyticsPage.jsx';
import AttributionQueue from './pages/AttributionQueue.jsx';
import LiveTicker from './pages/LiveTicker.jsx';
import Budgets from './pages/Budgets.jsx';
import OverviewDashboard from './pages/OverviewDashboard.jsx';
import DashboardHome from './pages/DashboardHome.jsx';
import PreviewStudio from './pages/PreviewStudio.jsx';
import StudentTemplateBuilder from './pages/StudentTemplateBuilder.jsx';
import EmployeeTemplateBuilder from './pages/EmployeeTemplateBuilder.jsx';
import TeamTemplateBuilder from './pages/TeamTemplateBuilder.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import WelcomeLoader from './components/WelcomeLoader.jsx';
import SiteIntro from './components/SiteIntro.jsx';
import LoginDashboard from './pages/LoginDashboard.jsx';
import GitHubAuthRedirect from './pages/GitHubAuthRedirect.jsx';
import ActiveLinksView from './pages/ActiveLinksView.jsx';
import EmailBodyEditor from './pages/EmailBodyEditor.jsx';
import Modal, { CloseButton } from './components/Modal.jsx';
import { api, timeZone } from './utils/api.js';
import { showError } from './utils/feedback.js';
import { UNASSIGNED, costPerProject, spentThisMonth, toMeeting } from './utils/meetings.js';
const SentView = lazy(() => import('./pages/SentView.jsx'));
const ScheduleView = lazy(() => import('./pages/ScheduleView.jsx'));
const ScheduledFormsView = lazy(() => import('./pages/ScheduledFormsView.jsx'));

const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

// When Google or GitHub refuses a sign-in or link, Supabase returns here with
// the reason in the address. Read once, before the auth client clears it.
function readRedirectError() {
  for (const part of [window.location.search, window.location.hash]) {
    const reason = new URLSearchParams(part.replace(/^[?#]/, '')).get('error_description');
    if (reason) return `Your account could not be connected: ${reason}`;
  }
  return null;
}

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

// Lazy loaded page components to resolve startup slow-loading (buffering) warnings
const RecruiterDashboard = lazy(() => import('./pages/RecruiterDashboard.jsx'));
const StudentPortal = lazy(() => import('./pages/StudentPortal.jsx'));
const AnalyticsEngine = lazy(() => import('./pages/AnalyticsEngine.jsx'));
const Welcome = lazy(() => import('./pages/Welcome.jsx'));
const PrivacyPolicy = lazy(() => import('./pages/PrivacyPolicy.jsx'));
const TermsOfService = lazy(() => import('./pages/TermsOfService.jsx'));
const PublicFormView = lazy(() => import('./pages/PublicFormView.jsx'));
const UnsubscribeView = lazy(() => import('./pages/UnsubscribeView.jsx'));
const DraftsView = lazy(() => import('./pages/DraftsView.jsx'));


const SETTINGS_SECTIONS = {
  SettingsProfile: 'profile',
  SettingsDepartments: 'departments',
  SettingsEmail: 'email',
  SettingsAI: 'ai',
  SettingsIntegrations: 'integrations',
  SettingsAppearance: 'appearance',
  SettingsSecurity: 'security',
};

export default function App() {
  const location = useLocation();
  const navigate = useNavigate();

  const activeTab = PATH_TAB_MAP[location.pathname] || 'Home';

  // Authentication & API state
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [, setTokens] = useState(null);
  // Starts false: the fullscreen WelcomeLoader may ONLY appear via an
  // explicit login (startLoading(true)). Reloads/restores stay silent.
  const [loading, setLoading] = useState(false);
  const [showIntro, setShowIntro] = useState(true);
  const [apiError, setApiError] = useState(readRedirectError);
  const [authErrorModal, setAuthErrorModal] = useState(null);
  
  // Minimum loading display time (5 seconds) for welcome animation — login only
  const MIN_LOADING_MS = 5000;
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
  
  // Custom interactive data stats
  const [meetings, setMeetings] = useState([]);
  const [projects, setProjects] = useState([]);
  const [alerts, setAlerts] = useState([]);

  // Single cleanup path for sign-out (listener + manual logout share it so
  // no modal, banner, or per-user state leaks to the next session).
  // (Declared before the auth listener effect that uses it.)
  const resetAuthState = useCallback(() => {
    avatarChangeGenerationRef.current += 1;
    setLoading(false);
    setUser(null);
    setTokens(null);
    setMeetings([]);
    setProjects([]);
    setAlerts([]);
    setApiError(null);
    setAuthErrorModal(null);
    localStorage.removeItem('authUser');
  }, []);

  // Auth persistence listener (Supabase)
  useEffect(() => {
    // Check existing session on mount — silent refresh, no fullscreen animation
    getCurrentSession().then(async (session) => {
      if (session) {
        setUser((previous) => keepCurrentAvatar(previous, session.user));
        setTokens({
          accessToken: session.accessToken
        });
        await Promise.allSettled([
          loadWorkspace(session.accessToken),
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
          (window.location.hash.includes('access_token') || window.location.hash.includes('code='));
        const isFresh = expectFreshLoginRef.current || isOAuthRedirect ||
          lastSignedInUidRef.current === null || lastSignedInUidRef.current !== uid;
        expectFreshLoginRef.current = false;
        lastSignedInUidRef.current = uid;
        // Clean OAuth hash so a later tab switch can't look like a fresh redirect
        if (isOAuthRedirect && typeof window !== 'undefined' && window.history?.replaceState) {
          window.history.replaceState({}, document.title, window.location.pathname + window.location.search);
        }
        setUser((previous) => keepCurrentAvatar(previous, session.user));
        setTokens({
          accessToken: session.access_token
        });
        if (isFresh) {
          startLoading(true);
          await Promise.allSettled([
            loadWorkspace(session.access_token),
            mergeProfileAvatar(session.access_token, session.user.id),
          ]);
          stopLoading();
        } else {
          await Promise.allSettled([
            loadWorkspace(session.access_token),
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
        setTokens({
          accessToken: session.access_token
        });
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

  // --- AUTHENTICATION & SYNC HANDLERS ---
  // NOTE: email/password login lives in supabaseAuth.loginWithEmail but has
  // no UI wired (LoginDashboard is Google/GitHub only), so no handler here.
  const handleLogin = async () => {
    expectFreshLoginRef.current = true;
    startLoading(true);
    setApiError(null);
    setAuthErrorModal(null);
    try {
      // Supabase OAuth redirects — this call returns after redirect
      // The actual session is picked up by onAuthChange listener
      await loginWithGoogleAndCalendar();
      // After redirect, session will be set by the auth state change listener
      return true;
    } catch (err) {
      console.error("Login Error:", err);
      if (err.message?.includes('popup') || err.message?.includes('cancelled')) {
        return false;
      } else if (err.message?.includes('provider') || err.message?.includes('not enabled')) {
        setAuthErrorModal({
          type: 'operation-not-allowed',
          message: 'Google Sign-In is not enabled in your Supabase project.',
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

  const handleGitHubLogin = async () => {
    expectFreshLoginRef.current = true;
    startLoading(true);
    setApiError(null);
    setAuthErrorModal(null);
    try {
      await loginWithGitHub();
      return true;
    } catch (err) {
      console.error("GitHub Login Error:", err);
      if (err.message?.includes('popup') || err.message?.includes('cancelled')) {
        return false;
      } else if (err.message?.includes('provider') || err.message?.includes('not enabled')) {
        setAuthErrorModal({
          type: 'operation-not-allowed',
          message: 'GitHub Sign-In is not enabled in your Supabase project.',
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

  const handleAvatarChange = useCallback((url) => {
    avatarChangeGenerationRef.current += 1;
    setUser((prev) => (prev ? { ...prev, photoURL: url || null } : prev));
  }, []);

  const enterDemoMode = () => {
    const demoUser = {
      displayName: "Sarah Jenkins (Demo Mode)",
      photoURL: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=100&h=100&q=80",
      email: "demo@ledgerai.co"
    };
    setUser(demoUser);
    setTokens({
      accessToken: "demo-access-token"
    });
    localStorage.setItem('authUser', JSON.stringify(demoUser));
    setMeetings([]);
    setAlerts([]);
    setAuthErrorModal(null);
  };

  const handleLogout = async () => {
    try { await supabaseSignOut(); } catch (e) { console.warn('Supabase signOut error:', e); }
    clearLoginAnimFlag();
    resetAuthState();
    navigate('/');
  };

  // Meetings, projects and alerts, shared by every page that shows a cost.
  const loadWorkspace = useCallback(async (token) => {
    try {
      const [saved, owned, notices] = await Promise.all([api('/meetings', { token }), api('/projects', { token }), api('/alerts', { token })]);
      setMeetings(saved.meetings.map(toMeeting));
      setProjects(owned.projects);
      setAlerts(notices.alerts.map((alert) => ({
        id: alert.id, type: alert.type, title: alert.title, desc: alert.description, resolved: alert.resolved,
        key: alert.dedupe_key, createdAt: alert.created_at, resolvedAt: alert.resolved_at,
      })));
    } catch (error) {
      // Dead session (expired/revoked token): sign out so the login screen
      // explains itself instead of showing empty pages.
      if (error.status === 401) handleLogout();
      else setApiError(`Your meetings could not be loaded. ${error.message}`);
    }
    // Only uses state setters and sign-out, which do not change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const reloadWorkspace = useCallback(() => loadWorkspace(), [loadWorkspace]);

  // The server needs to know where a month starts for this person.
  const signedInId = user?.id;
  useEffect(() => {
    if (!signedInId || !authReady) return;
    api('/meeting-settings')
      .then((settings) => settings.timeZone || api('/meeting-settings', { method: 'PUT', body: { timeZone: timeZone() } }))
      .catch(() => { /* the server uses UTC until this works */ });
  }, [signedInId, authReady]);

  // This month's figures. Costs come from the server and are only added up here.
  const dynamicData = useMemo(() => {
    const spent = spentThisMonth(meetings);
    const total = (list) => Math.round(list.reduce((sum, meeting) => sum + meeting.cost, 0) * 100) / 100;
    const unassigned = spent.filter((meeting) => meeting.project === UNASSIGNED && meeting.projectCosts.length < 2);
    const weeks = Math.ceil(new Date().getDate() / 7);
    return {
      totalCost: total(spent),
      // null is shown as "—": no meetings means no figure, never a made-up one.
      accuracy: spent.length ? Math.round(spent.reduce((sum, meeting) => sum + meeting.confidence, 0) / spent.length) : null,
      anomalies: meetings.filter((meeting) => meeting.status === 'needs_review').length,
      unattributedHours: Math.round(unassigned.reduce((sum, meeting) => sum + meeting.minutes, 0) / 6) / 10,
      costOverTime: spent.length ? Array.from({ length: weeks }, (_, week) => ({
        date: `Wk ${week + 1}`,
        cost: total(spent.filter((meeting) => Math.ceil(Number(meeting.day.slice(8)) / 7) === week + 1)),
      })) : [],
      expenditureByProject: costPerProject(spent),
    };
  }, [meetings]);

  // Total project spend percentages for top project spends side list
  const projectSpendsSum = useMemo(() => {
    const total = dynamicData.expenditureByProject.reduce((acc, curr) => acc + curr.cost, 0);
    return dynamicData.expenditureByProject.map((item, idx) => ({
      ...item,
      percentage: Math.round((item.cost / (total || 1)) * 100),
      colorClass: idx % 2 === 0 ? 'cyan' : 'purple'
    }));
  }, [dynamicData]);

  const handleResolveAlert = async (id) => {
    try {
      await api(`/alerts/${id}/resolve`, { method: 'PUT' });
    } catch (error) {
      showError(error.message);
    }
    reloadWorkspace();
  };

  const handleResetData = () => {
    setMeetings([]);
    setProjects([]);
    setAlerts([]);
  };

  const handleToggleDemo = () => {
    if (user && user.displayName.includes("Demo Mode")) {
      setUser(null);
      setTokens(null);
    } else {
      enterDemoMode();
    }
  };

  // Count active alerts
  const activeAlertsCount = useMemo(() => {
    return alerts.filter(a => !a.resolved).length;
  }, [alerts]);

  // Navigation click handler
  const handleNavClick = (tab) => {
    const path = TAB_PATH_MAP[tab];
    if (path) navigate(path);
  };

  const handleStartDashboard = async () => { navigate('/login'); };

  const dashboardUI = (
    <>
      <DashboardShell activeTab={activeTab} alertsCount={activeAlertsCount} user={user}>
          {apiError && (
            <div className="glass-panel alert-item danger" style={{ marginBottom: '20px', padding: '16px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                <div className="alert-icon-wrapper danger" style={{ width: '32px', height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '50%', backgroundColor: 'rgba(244, 63, 94, 0.1)', color: 'var(--text-danger)' }}>
                  <AlertCircle size={18} />
                </div>
                <div>
                  <h4 style={{ margin: 0, fontWeight: 600, color: 'var(--text-primary)', fontSize: '14px' }}>Something went wrong</h4>
                  <p style={{ margin: '2px 0 0 0', color: 'var(--text-secondary)', fontSize: '13px' }}>{apiError}</p>
                </div>
              </div>
              <X 
                size={16} 
                style={{ cursor: 'pointer', color: 'var(--text-muted)' }} 
                onClick={() => setApiError(null)} 
              />
            </div>
          )}
          
          {NOT_LIVE[activeTab] && (
            <div className="not-live-notice" role="note" aria-label="Not live yet">
              <AlertCircle size={16} aria-hidden="true" />
              <p><strong>Not live yet.</strong> {NOT_LIVE[activeTab]}</p>
            </div>
          )}

          {/* Main Dashboard Panel */}
          {activeTab === 'Home' ? (
            <DashboardHome
              user={user}
              meetings={meetings}
              dynamicData={dynamicData}
              projectSpendsSum={projectSpendsSum}
              alertsCount={activeAlertsCount}
              onNavigate={handleNavClick}
            />
          ) : activeTab === 'Command Center' ? (
            <OverviewDashboard
              dynamicData={dynamicData}
              projectSpendsSum={projectSpendsSum}
              meetings={meetings}
              onChanged={reloadWorkspace}
              onNavigate={handleNavClick}
            />
          ) : activeTab === 'Knowledge Base' ? (
            <KnowledgeBase />
          ) : activeTab === 'Student Template' ? (
            <StudentTemplateBuilder />
          ) : activeTab === 'Employee Template' ? (
            <EmployeeTemplateBuilder />
          ) : activeTab === 'Team Template' ? (
            <TeamTemplateBuilder />
          ) : activeTab === 'Email Body' ? (
            <EmailBodyEditor />
          ) : activeTab === 'Drafts' ? (
            <DraftsView />
          ) : activeTab === 'Active Links' ? (
            <ActiveLinksView />
          ) : activeTab === 'Scheduled Forms' ? (
            <ScheduledFormsView />
          ) : activeTab === 'Preview Studio' ? (
            <PreviewStudio />
          ) : activeTab === 'Projects' ? (
            <ProjectsView meetings={meetings} projects={projects} onChanged={reloadWorkspace} />
          ) : activeTab === 'Teams' ? (
            <TeamsView meetings={meetings} onChanged={reloadWorkspace} />
          ) : activeTab === 'Calendar' ? (
            <CalendarView meetings={meetings} projects={projects} onChanged={reloadWorkspace} />
          ) : activeTab === 'Reports' ? (
            <ReportsView meetings={meetings} />
          ) : activeTab === 'Sourcing' ? (
            <SourcingView />
          ) : activeTab === 'Bulk Campaign' ? (
            <BulkCampaignView />
          ) : activeTab === 'Roster Studio' ? (
            <RosterStudioView />
          ) : activeTab === 'Files' ? (
            <FilesView />
          ) : activeTab === 'Meet' ? (
            <MeetView meetings={meetings} onNavigate={handleNavClick} />
          ) : activeTab === 'Export' ? (
            <ExportView meetings={meetings} />
          ) : activeTab === 'Email Automation' ? (
            <EmailAutomationView />
          ) : activeTab === 'Sent' ? (
            <SentView />
          ) : activeTab === 'Schedule' ? (
            <ScheduleView />
          ) : activeTab === 'Template Analytics' ? (
            <AnalyticsPage user={user} />
          ) : activeTab === 'Analysis' ? (
            <AnalysisView />
          ) : activeTab === 'Alerts' ? (
            <AlertsView alerts={alerts} onResolveAlert={handleResolveAlert} onNavigate={handleNavClick} />
          ) : activeTab === 'Attribution' ? (
            <AttributionQueue meetings={meetings} projects={projects} onChanged={reloadWorkspace} onNavigate={handleNavClick} />
          ) : activeTab === 'Live Ticker' ? (
            <LiveTicker onChanged={reloadWorkspace} />
          ) : activeTab === 'Budgets' ? (
            <Budgets meetings={meetings} projects={projects} onChanged={reloadWorkspace} onNavigate={handleNavClick} />
          ) : SETTINGS_SECTIONS[activeTab] ? (
            <SettingsView
              section={SETTINGS_SECTIONS[activeTab]}
              user={user}
              onChanged={reloadWorkspace}
              onResetData={handleResetData}
              onToggleDemo={handleToggleDemo}
              demoActive={Boolean(user?.displayName?.includes('Demo Mode'))}
              onLogout={handleLogout}
              onAvatarChange={handleAvatarChange}
            />
          ) : (
            // Simple mockup tabs for navigation
            <div style={{ textAlign: 'center', padding: '80px 20px' }} className="glass-panel">
              <Sparkles size={48} style={{ color: 'var(--color-cyan)', marginBottom: '16px', filter: 'drop-shadow(0 0 8px var(--color-cyan-glow))' }} />
              <h2 style={{ fontFamily: 'var(--font-display)', marginBottom: '8px' }}>{activeTab} Workspace</h2>
              <p style={{ color: 'var(--text-secondary)', maxWidth: '400px', margin: '0 auto 24px auto', fontSize: '14px' }}>
                This dashboard section is mock-configured. Click back to "Home" in the sidebar to view live analytics.
              </p>
              <button
                className="table-action-btn"
                style={{ padding: '8px 20px', fontSize: '13px' }}
                onClick={() => handleNavClick('Home')}
              >
                Return to Home
              </button>
            </div>
          )}
      </DashboardShell>

      {/* --- AUTH ERROR / CONFIGURATION MODAL --- */}
      {authErrorModal && (
        <Modal label="Sign-in provider disabled" onClose={() => setAuthErrorModal(null)}>
          <div className="glass-panel modal-content" style={{ maxWidth: '500px', border: '1px solid rgba(244, 63, 94, 0.3)' }}>
            <div className="modal-header">
              <h3 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-danger)' }}>
                <AlertCircle size={20} />
                Auth Provider Disabled
              </h3>
              <CloseButton className="modal-close-btn" onClick={() => setAuthErrorModal(null)} />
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
                onClick={() => setAuthErrorModal(null)}
                style={{ padding: '10px 18px', fontSize: '13px' }}
              >
                Close
              </button>
              <button 
                className="alert-btn primary"
                onClick={enterDemoMode}
                style={{ 
                  padding: '10px 18px', 
                  fontSize: '13px', 
                  backgroundColor: 'var(--color-cyan)', 
                  color: '#FFFFFF', 
                  fontWeight: '600',
                  boxShadow: '0 0 10px var(--color-cyan-glow)' 
                }}
              >
                Explore Sandbox Mode
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );

  return (
    <>
      {showIntro && !location.pathname.startsWith('/form/') && <SiteIntro onDone={() => setShowIntro(false)} />}
      {location.pathname !== '/welcome' && location.pathname !== '/login' && location.pathname !== '/auth/github' && !location.pathname.startsWith('/dashboard') && !location.pathname.startsWith('/form/') && (
        <Navbar />
      )}
      <Suspense fallback={
        <div style={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          minHeight: '80vh',
          color: 'var(--color-cyan)',
          fontFamily: 'var(--font-display)',
          fontSize: '18px'
        }}>
          <div className="animate-spin" style={{
            marginRight: '12px',
            width: '24px',
            height: '24px',
            border: '3px solid rgba(215, 254, 250, 0.1)',
            borderTopColor: 'var(--color-cyan)',
            borderRadius: '50%'
          }} />
          Loading LedgerAI Portal...
        </div>
      }>
        <Routes>
          <Route path="/" element={
            user && authReady ? <Navigate to="/dashboard" replace /> :
            <LandingPage 
              onStartDashboard={handleStartDashboard}
              loading={loading}
              apiError={apiError}
              onClearError={() => setApiError(null)}
            />
          } />
                      <Route path="/security" element={
            <LandingPage 
              onStartDashboard={handleStartDashboard}
              loading={loading}
              apiError={apiError}
              onClearError={() => setApiError(null)}
            />
          } />
            <Route path="/login" element={
              user && authReady ? <Navigate to="/dashboard" replace /> :
              <LoginDashboard 
                onGoogleLogin={async () => {
                  const success = await handleLogin();
                  if (success) {
                    navigate('/dashboard');
                  }
                }} 
                loading={loading} 
              />
            } />
            <Route path="/auth/github" element={
              <GitHubAuthRedirect 
                onCompleteLogin={async () => {
                  const success = await handleGitHubLogin();
                  if (success) {
                    navigate('/dashboard');
                  }
                }} 
                loading={loading} 
              />
            } />
          <Route path="/welcome" element={<Welcome onStartDashboard={handleStartDashboard} />} />
          <Route path="/recruiter-flow" element={<ProtectedRoute user={user} authReady={authReady}><RecruiterDashboard /></ProtectedRoute>} />
          <Route path="/recruiter" element={<ProtectedRoute user={user} authReady={authReady}><RecruiterDashboard /></ProtectedRoute>} />
          <Route path="/candidate-flow" element={<ProtectedRoute user={user} authReady={authReady}><StudentPortal /></ProtectedRoute>} />
          <Route path="/analytics" element={<ProtectedRoute user={user} authReady={authReady}><AnalyticsEngine /></ProtectedRoute>} />
          <Route path="/privacy" element={<PrivacyPolicy />} />
          <Route path="/terms" element={<TermsOfService />} />
          <Route path="/form/:title/:draftId" element={<PublicFormView />} />
          <Route path="/unsubscribe" element={<UnsubscribeView />} />
          
          <Route path="/dashboard/*" element={
            <ProtectedRoute user={user} authReady={authReady}>
              {loading && !showIntro && !apiError ? (
                <WelcomeLoader subtitle="Loading your workspace..." />
              ) : (
                dashboardUI
              )}
            </ProtectedRoute>
          } />
          
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </>
  );
}










