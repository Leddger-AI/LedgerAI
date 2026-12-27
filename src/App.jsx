import { lazy, Suspense, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import Frame from './app/Frame.jsx';
import Opening from './app/Opening.jsx';
import useLedgerData from './app/useLedgerData.js';
import useSession from './app/useSession.js';
import { front } from './landing/front.js';
import ToastHost from './ui/ToastHost.jsx';
import SignIn from './account/SignIn.jsx';
import { useAppliedAppearance } from './utils/appearance.js';
import { applyWaiting } from './utils/applyReturn.js';

const ApplyPage = lazy(() => import('./pages/ApplyPage.jsx'));
const NewPassword = lazy(() => import('./account/NewPassword.jsx'));
const PrivacyPolicy = lazy(() => import('./account/PrivacyPolicy.jsx'));
const TermsOfService = lazy(() => import('./account/TermsOfService.jsx'));
const PublicFormView = lazy(() => import('./pages/PublicFormView.jsx'));
const UnsubscribeView = lazy(() => import('./pages/UnsubscribeView.jsx'));
// Development and browser tests only; a normal build leaves the page out.
const DevUi = import.meta.env.DEV || import.meta.env.MODE === 'e2e' ? lazy(() => import('./ui/DevUi.jsx')) : null;

// Pages from before they moved into the dashboard. Links to them are still around.
const MOVED = { '/recruiter': '/dashboard/applications', '/recruiter-flow': '/dashboard/applications', '/candidate-flow': '/apply', '/analytics': '/dashboard/analysis' };

export default function App() {
  const { pathname } = useLocation();
  const data = useLedgerData();
  const session = useSession(data);
  const { user, authReady, loading, apiError } = session;

  useAppliedAppearance(pathname);
  const signedIn = user && authReady;
  // index.html hides the front page from people who are about to leave it for the dashboard.
  useEffect(() => { if (authReady && !user) delete document.documentElement.dataset.opening; }, [authReady, user]);
  const landing = <front.Page problem={apiError} onClearProblem={session.clearError} />;
  const entering = session.entering && pathname.startsWith('/dashboard');
  const applying = signedIn && pathname === '/dashboard' && applyWaiting();

  return (
    <>
      {/* While the opening covers the pages, the keyboard cannot reach them either. */}
      <div style={{ display: 'contents' }} inert={Boolean(entering && !applying)}>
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
      </div>
      {entering && !applying && <Opening user={signedIn ? user : null} ready={Boolean(signedIn && (data.ready || data.failed))} onDone={session.entered} />}
      <ToastHost />
    </>
  );
}
