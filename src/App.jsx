import { lazy, Suspense, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import './App.css';
import Frame from './app/Frame.jsx';
import useLedgerData from './app/useLedgerData.js';
import useSession from './app/useSession.js';
import Navbar from './Navbar.jsx';
import ToastHost from './ui/ToastHost.jsx';
import SiteIntro from './components/SiteIntro.jsx';
import SignIn from './account/SignIn.jsx';
import { useAppliedAppearance } from './utils/appearance.js';
import { applyWaiting } from './utils/applyReturn.js';

const LandingPage = lazy(() => import('./LandingPage.jsx'));
const ApplyPage = lazy(() => import('./pages/ApplyPage.jsx'));
const Welcome = lazy(() => import('./pages/Welcome.jsx'));
const NewPassword = lazy(() => import('./account/NewPassword.jsx'));
const PrivacyPolicy = lazy(() => import('./account/PrivacyPolicy.jsx'));
const TermsOfService = lazy(() => import('./account/TermsOfService.jsx'));
const PublicFormView = lazy(() => import('./pages/PublicFormView.jsx'));
const UnsubscribeView = lazy(() => import('./pages/UnsubscribeView.jsx'));
// Development and browser tests only; a normal build leaves the page out.
const DevUi = import.meta.env.DEV || import.meta.env.MODE === 'e2e' ? lazy(() => import('./ui/DevUi.jsx')) : null;

const noNavbar = ['/welcome', '/login', '/reset-password', '/privacy', '/terms', '/unsubscribe'];
const noNavbarUnder = ['/dashboard', '/form/', '/apply', '/dev/'];
// Pages from before they moved into the dashboard. Links to them are still around.
const MOVED = { '/recruiter': '/dashboard/applications', '/recruiter-flow': '/dashboard/applications', '/candidate-flow': '/apply', '/analytics': '/dashboard/analysis' };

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

  useAppliedAppearance(pathname);
  const signedIn = user && authReady;
  const toLogin = () => navigate('/login');
  const landing = <LandingPage onStartDashboard={toLogin} loading={loading} apiError={apiError} onClearError={session.clearError} />;
  const applying = signedIn && pathname === '/dashboard' && applyWaiting();

  return (
    <>
      {showIntro && !pathname.startsWith('/form/') && (
        <SiteIntro onDone={() => {
          try { sessionStorage.setItem('led_intro_seen', '1'); } catch { /* private mode */ }
          setShowIntro(false);
        }} />
      )}
      {!noNavbar.includes(pathname) && !noNavbarUnder.some((p) => pathname.startsWith(p)) && <Navbar />}
      <Suspense fallback={<div role="status" style={{ minHeight: '100vh' }}><span className="ui-hidden">Opening the page</span></div>}>
        <Routes>
          <Route path="/" element={signedIn ? <Navigate to="/dashboard" replace /> : landing} />
          <Route path="/security" element={landing} />
          <Route path="/login" element={signedIn ? <Navigate to="/dashboard" replace /> : (
            <SignIn
              onGoogle={session.loginGoogle} onGitHub={session.loginGitHub}
              onSignIn={session.loginEmail} onSignUp={session.signUpEmail}
              onClearError={session.clearError} error={apiError} loading={loading}
            />
          )} />
          <Route path="/reset-password" element={<NewPassword user={user} authReady={authReady} />} />
          <Route path="/welcome" element={<Welcome onStartDashboard={toLogin} />} />
          {Object.entries(MOVED).map(([from, to]) => <Route key={from} path={from} element={<Navigate to={to} replace />} />)}
          <Route path="/apply/:code?" element={<ApplyPage user={user} authReady={authReady} />} />
          <Route path="/privacy" element={<PrivacyPolicy />} />
          <Route path="/terms" element={<TermsOfService />} />
          <Route path="/form/:title/:draftId" element={<PublicFormView />} />
          <Route path="/unsubscribe" element={<UnsubscribeView />} />
          {DevUi && <Route path="/dev/ui" element={<DevUi />} />}
          {/* The frame waits for the sign-in check itself, so it is there from the first moment. */}
          <Route path="/dashboard/*" element={authReady && !user
            ? <Navigate to={apiError ? '/login' : '/'} state={{ from: pathname }} replace />
            : applying ? <Navigate to={applying} replace /> : <Frame session={session} data={data} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
      <ToastHost />
    </>
  );
}
