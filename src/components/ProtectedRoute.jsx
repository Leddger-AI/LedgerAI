import { Navigate, useLocation } from 'react-router-dom';
import { Skeleton } from '../ui';

/** Shows its page to signed-in people and sends everyone else to the landing page. */
export default function ProtectedRoute({ user, authReady, children }) {
  const location = useLocation();
  // Still finding out who this is: show the shape of the page, never its data.
  if (!authReady) {
    return <main style={{ padding: 'var(--space-6)' }}><Skeleton label="Opening LedgerAI" lines={6} /></main>;
  }
  if (!user) return <Navigate to="/" state={{ from: location }} replace />;
  return children;
}
