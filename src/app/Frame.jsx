import { Suspense, useEffect, useRef, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { CloudOff } from 'lucide-react';
import { Button, EmptyState, PageHeader, Skeleton } from '../ui';
import DashboardPage from './DashboardPage.jsx';
import PhoneMenu from './PhoneMenu.jsx';
import { useRecorderLink } from './recorder.js';
import { preload } from './pageCode.js';
import SearchDialog from './SearchDialog.jsx';
import Sidebar from './Sidebar.jsx';
import { warmUp } from './warmUp.js';
import { useWaking } from '../utils/server.js';
import { movedTo, pageAt } from './pageList.js';
import './frame.css';

/** A page that is on its way: its real title, at its final place, above grey lines. */
function PageSkeleton({ page }) {
  return (
    <div className="ui-stack">
      <PageHeader title={page?.label || 'LedgerAI'} />
      <Skeleton label={`Loading ${page?.label || 'page'}`} lines={6} />
    </div>
  );
}

/** The menu and the page beside it. It stays on screen while pages change and load. */
export default function Frame({ session, data }) {
  const { user } = session;
  const { pathname, search } = useLocation();
  const main = useRef(null);
  const lastPath = useRef(pathname);
  const [searching, setSearching] = useState(false);
  const waking = useWaking();
  useRecorderLink(user);

  // Unknown addresses have no page and show "Page not found", not Today.
  const page = pageAt(pathname);
  const title = page?.label || 'Page not found';

  useEffect(() => {
    document.title = `${title} · LedgerAI`;
    return () => { document.title = 'LedgerAI'; };
  }, [title]);

  // Its code comes at the same time as the meetings, not after them.
  useEffect(() => { preload(page); }, [page]);

  // Then the other pages, when this one has what it needs and nothing else is going on.
  const settled = Boolean(user && data.ready);
  useEffect(() => {
    if (!settled || session.entering) return undefined; // Opening.jsx does it then
    const t = setTimeout(warmUp, 1500);
    return () => clearTimeout(t);
  }, [settled, session.entering]);

  // Another page starts at its top, and the keyboard continues from there.
  useEffect(() => {
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    main.current.scrollTop = 0;
    if (!main.current.contains(document.activeElement)) main.current.focus({ preventScroll: true });
  }, [pathname]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key.toLowerCase() !== 'k' || !(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
      e.preventDefault(); // Firefox would open its own search
      if (!main.current?.closest('[inert]') && !document.querySelector('dialog[open]')) setSearching(true); // inert: the opening is still in front
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const moved = movedTo({ pathname, search });
  if (moved) return <Navigate to={moved} replace />;

  const waiting = !user || (page?.needsData && !data.ready);
  const retry = <Button onClick={session.refresh}>Try again</Button>;

  let content;
  if (waiting && data.failed) {
    content = (
      <EmptyState icon={CloudOff} level={1} tone="bad" title="Your meetings could not be loaded" action={retry}>
        Nothing is lost. The server did not answer; it can need a minute to wake up.
      </EmptyState>
    );
  } else if (waiting) {
    content = <PageSkeleton page={page} />;
  } else {
    content = (
      <DashboardPage page={page} session={session} data={data} />
    );
  }

  return (
    <div className="frame">
      <a className="frame-skip" href="#page" onClick={(e) => { e.preventDefault(); main.current.focus(); }}>Skip to the page</a>
      <Sidebar page={page} user={user} alerts={data.activeAlerts} />
      <PhoneMenu page={page} user={user} alerts={data.activeAlerts} onSearch={() => setSearching(true)} />
      <main id="page" ref={main} tabIndex={-1} aria-label={title} className="dashboard-viewport">
        <div aria-live="polite">{waking && <p className="frame-notice">The server is waking up. It sleeps when nobody uses LedgerAI, and needs up to a minute.</p>}</div>
        {!waiting && page?.needsData && data.failed && (
          <div role="alert" className="frame-notice">
            <span>Could not refresh your meetings. This is what was loaded earlier.</span>
            {retry}
          </div>
        )}
        <Suspense fallback={<PageSkeleton page={page} />}>{content}</Suspense>
      </main>
      {searching && <SearchDialog user={user} onClose={() => setSearching(false)} />}
    </div>
  );
}
