import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CalendarCheck, CalendarPlus, Loader2, RefreshCw } from 'lucide-react';
import { api } from '../utils/api.js';
import '../pages/HomePages.css';

function ago(time) {
  const minutes = Math.round((Date.now() - new Date(time)) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 48 * 60) return `${Math.round(minutes / 60)} h ago`;
  return new Date(time).toLocaleDateString();
}

const count = (number, word) => `${number} ${word}${number === 1 ? '' : 's'}`;

function describe({ added, updated, removed }) {
  const parts = [added && `${added} added`, updated && `${updated} changed`, removed && `${removed} removed`].filter(Boolean);
  return parts.length ? `Calendar updated: ${parts.join(', ')}.` : 'Your calendar is up to date.';
}

// What Google sent back, once: it is removed from the address straight away.
function takeAnswer() {
  const answer = new URLSearchParams(window.location.hash.slice(1));
  if (!answer.has('calendar_grant')) return null;
  window.history.replaceState(window.history.state, '', window.location.pathname);
  return { code: answer.get('calendar_grant'), state: answer.get('calendar_state') };
}

/** Whether Google Calendar is connected, with the buttons to change that.
    `onChanged` is called after meetings were imported, changed or removed. */
export default function CalendarConnection({ onChanged, canDisconnect = false }) {
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(null);
  const [message, setMessage] = useState(null); // { error?, text }

  const say = (text) => setMessage({ text });
  const fail = (error) => setMessage({ error: true, text: error.message });
  const refresh = useCallback(() => api('/google-calendar/status').then(setStatus, (error) => setStatus({ failed: error.message })), []);

  const sync = useCallback(async (first) => {
    setBusy('sync');
    setMessage(null);
    try {
      const result = await api('/google-calendar/sync', { method: 'POST' });
      say(first ? `Google Calendar connected. ${count(result.added, 'meeting')} imported.` : describe(result));
      onChanged?.();
    } catch (error) {
      fail(error);
    } finally {
      setBusy(null);
      refresh();
    }
  }, [onChanged, refresh]);

  useEffect(() => {
    const answer = takeAnswer();
    (async () => {
      if (answer && !answer.code) fail(new Error('Google Calendar was not connected. You can try again at any time.'));
      if (answer?.code) {
        setBusy('connect');
        try {
          await api('/google-calendar/connect', { method: 'POST', body: answer });
          await refresh();
          await sync(true);
        } catch (error) {
          setBusy(null);
          fail(error);
        }
      }
      refresh();
    })();
    // Google's answer is there only when the page first opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const connect = async () => {
    setBusy('connect');
    setMessage(null);
    try {
      window.location.href = (await api('/google-calendar/auth')).authUrl;
    } catch (error) {
      fail(error);
      setBusy(null);
    }
  };

  const disconnect = async () => {
    if (!window.confirm('Disconnect Google Calendar? Meetings already imported stay here. New ones will not be added.')) return;
    setBusy('disconnect');
    setMessage(null);
    try {
      await api('/google-calendar', { method: 'DELETE' });
      say('Google Calendar disconnected.');
    } catch (error) {
      fail(error);
    } finally {
      setBusy(null);
      refresh();
    }
  };

  const answer = message && <p className="home-meta" role={message.error ? 'alert' : 'status'}>{message.error && <AlertTriangle size={14} aria-hidden="true" />} {message.text}</p>;
  // The same height before and after the answer, so the page below stays still.
  if (!status) return <p className="home-meta calendar-connection" role="status"><Loader2 size={14} className="spin" /> Checking your calendar…</p>;
  if (status.failed) return <p className="home-meta calendar-connection">{status.failed}</p>;
  if (!status.available) return <p className="home-meta calendar-connection">Google Calendar is not set up on this server yet. You can still add meetings by hand.</p>;

  const mustConnect = !status.connected || status.needsReconnect;
  return (
    <div className="calendar-connection" style={{ display: 'grid', gap: '10px' }}>
      <p className="home-meta">
        {status.lastError ? <AlertTriangle size={14} aria-hidden="true" /> : <CalendarCheck size={14} aria-hidden="true" />}{' '}
        {!status.connected && 'Import your meetings from Google Calendar. Access is read-only: nothing in your calendar can be changed.'}
        {status.connected && status.lastError}
        {status.connected && !status.lastError && <>Google Calendar connected{status.email && <> as <strong>{status.email}</strong></>}. {status.lastSyncAt ? `Updated ${ago(status.lastSyncAt)}.` : 'Not updated yet.'}</>}
      </p>
      <div className="home-actions">
        {mustConnect ? (
          <button type="button" className="home-btn" onClick={connect} disabled={Boolean(busy)}>
            {busy ? <Loader2 size={14} className="spin" /> : <CalendarPlus size={14} />} {status.connected ? 'Reconnect' : 'Connect Google Calendar'}
          </button>
        ) : (
          <button type="button" className="home-btn" onClick={() => sync()} disabled={Boolean(busy)}>
            {busy === 'sync' ? <Loader2 size={14} className="spin" /> : <RefreshCw size={14} />} {busy === 'sync' ? 'Updating…' : 'Update now'}
          </button>
        )}
        {canDisconnect && status.connected && <button type="button" className="home-btn" onClick={disconnect} disabled={Boolean(busy)}>Disconnect</button>}
      </div>
      {answer}
    </div>
  );
}
