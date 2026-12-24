import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button } from '../ui';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

export default function UnsubscribeView() {
  const [params] = useSearchParams();
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');
  const token = params.get('token');

  const unsubscribe = async () => {
    setStatus('loading'); setError('');
    try {
      const res = await fetch(`${API_BASE_URL}/api/email/unsubscribe`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not unsubscribe');
      setStatus('done');
    } catch (err) { setError(err.message); setStatus('idle'); }
  };

  return (
    <main className="ui-alone">
      <section className="ui-card ui-stack">
        <h1 className="ui-card-title">Email preferences</h1>
        <p role="status">{status === 'done' ? 'You have been unsubscribed from this sender.' : 'Stop receiving emails that this sender sends to many people at once.'}</p>
        {!token && <p role="alert">This unsubscribe link is incomplete. Open it again from the email you received.</p>}
        {error && <p role="alert">{error}</p>}
        {status !== 'done' && <Button kind="primary" disabled={!token} busy={status === 'loading'} onClick={unsubscribe}>Unsubscribe</Button>}
      </section>
    </main>
  );
}
