import { lazy, Suspense, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import './App.css';
import Frame from './app/Frame.jsx';
import useLedgerData from './app/useLedgerData.js';
import useSession from './app/useSession.js';
import Navbar from './Navbar.jsx';
import ToastHost from './ui/ToastHost.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import WelcomeLoader from './components/WelcomeLoader.jsx';
import SiteIntro from './components/SiteIntro.jsx';
import LoginDashboard from './pages/LoginDashboard.jsx';
import GitHubAuthRedirect from './pages/GitHubAuthRedirect.jsx';

const LandingPage = lazy(() => import('./LandingPage.jsx'));
const RecruiterDashboard = lazy(() => import('./pages/RecruiterDashboard.jsx'));
const StudentPortal = lazy(() => import('./pages/StudentPortal.jsx'));
const AnalyticsEngine = lazy(() => import('./pages/AnalyticsEngine.jsx'));
const Welcome = lazy(() => import('./pages/Welcome.jsx'));
const PrivacyPolicy = lazy(() => import('./pages/PrivacyPolicy.jsx'));
const TermsOfService = lazy(() => import('./pages/TermsOfService.jsx'));
const PublicFormView = lazy(() => import('./pages/PublicFormView.jsx'));
const UnsubscribeView = lazy(() => import('./pages/UnsubscribeView.jsx'));
// Development and browser tests only; a normal build leaves the page out.
const DevUi = import.meta.env.DEV || import.meta.env.MODE === 'e2e' ? lazy(() => import('./ui/DevUi.jsx')) : null;

const noNavbar = ['/welcome', '/login', '/auth/github', '/unsubscribe'];
const noNavbarUnder = ['/dashboard', '/form/', '/dev/'];

export default function App() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const data = useLedgerData();
  const session = useSession(data);
  const { user, authReady, loading, apiError } = session;

  // Brand intro: only on the landing page, once per browser session, so
  // reloads and deep links (dashboard, login, forms) open instantly.
  const [showIntro, setShowIntro] = useState(() => {
    try {
      return window.location.pathname === '/' && sessionStorage.getItem('led_intro_seen') !== '1';
    } catch {
      return false;
    }
  });

  const signedIn = user && authReady;
  const toLogin = () => navigate('/login');
  const landing = <LandingPage onStartDashboard={toLogin} loading={loading} apiError={apiError} onClearError={session.clearError} />;
  const guarded = (page) => <ProtectedRoute user={user} authReady={authReady}>{page}</ProtectedRoute>;

  return (
    <>
      {showIntro && !pathname.startsWith('/form/') && (
        <SiteIntro onDone={() => {
          try { sessionStorage.setItem('led_intro_seen', '1'); } catch { /* private mode */ }
          setShowIntro(false);
        }} />
      )}
      {!noNavbar.includes(pathname) && !noNavbarUnder.some((p) => pathname.startsWith(p)) && <Navbar />}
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
          <Route path="/" element={signedIn ? <Navigate to="/dashboard" replace /> : landing} />
          <Route path="/security" element={landing} />
          <Route path="/login" element={signedIn ? <Navigate to="/dashboard" replace /> : (
            <LoginDashboard
              onGoogleLogin={session.loginGoogle}
              onEmailLogin={session.loginEmail}
              onEmailSignUp={session.signUpEmail}
              onDemoMode={session.enterDemoMode}
              error={apiError || session.authErrorModal?.message}
              loading={loading}
            />
          )} />
          <Route path="/auth/github" element={<GitHubAuthRedirect onCompleteLogin={session.loginGitHub} loading={loading} />} />
          <Route path="/welcome" element={<Welcome onStartDashboard={toLogin} />} />
          <Route path="/recruiter-flow" element={guarded(<RecruiterDashboard />)} />
          <Route path="/recruiter" element={guarded(<RecruiterDashboard />)} />
          <Route path="/candidate-flow" element={guarded(<StudentPortal />)} />
          <Route path="/analytics" element={guarded(<AnalyticsEngine />)} />
          <Route path="/privacy" element={<PrivacyPolicy />} />
          <Route path="/terms" element={<TermsOfService />} />
          <Route path="/form/:title/:draftId" element={<PublicFormView />} />
          <Route path="/unsubscribe" element={<UnsubscribeView />} />
          {DevUi && <Route path="/dev/ui" element={<DevUi />} />}
          <Route path="/dashboard/*" element={guarded(
            loading && !showIntro && !apiError
              ? <WelcomeLoader subtitle="Syncing your calendar and workspace data..." />
              : <Frame session={session} data={data} />,
          )} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
      <ToastHost />
    </>
  );
}
