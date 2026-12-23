import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CalendarCheck, CalendarPlus, Loader2, RefreshCw } from 'lucide-react';
import { api } from '../utils/api.js';
import { confirmAction, showError, showSuccess } from '../utils/feedback.js';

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

/** Whether Google Calendar is connected, with the buttons to change that. */
export default function CalendarConnection({ onChanged, canDisconnect = false }) {
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(null);

  const refresh = useCallback(() => api('/google-calendar/status').then(setStatus, (error) => setStatus({ failed: error.message })), []);

  const sync = useCallback(async (first) => {
    setBusy('sync');
    try {
      const result = await api('/google-calendar/sync', { method: 'POST' });
      showSuccess(first ? `Google Calendar connected. ${count(result.added, 'meeting')} imported.` : describe(result));
      onChanged?.();
    } catch (error) {
      showError(error.message);
    } finally {
      setBusy(null);
      refresh();
    }
  }, [onChanged, refresh]);

  useEffect(() => {
    const answer = takeAnswer();
    (async () => {
      if (answer && !answer.code) showError('Google Calendar was not connected. You can try again at any time.');
      if (answer?.code) {
        setBusy('connect');
        try {
          await api('/google-calendar/connect', { method: 'POST', body: answer });
          await refresh();
          await sync(true);
        } catch (error) {
          setBusy(null);
          showError(error.message);
        }
      }
      refresh();
    })();
    // Google's answer is there only when the page first opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const connect = async () => {
    setBusy('connect');
    try {
      window.location.href = (await api('/google-calendar/auth')).authUrl;
    } catch (error) {
      showError(error.message);
      setBusy(null);
    }
  };

  const disconnect = async () => {
    if (!await confirmAction({ title: 'Disconnect Google Calendar?', message: 'Meetings already imported stay here with their cost. New ones will not be added.', confirmLabel: 'Disconnect' })) return;
    setBusy('disconnect');
    try {
      await api('/google-calendar', { method: 'DELETE' });
      showSuccess('Google Calendar disconnected.');
    } catch (error) {
      showError(error.message);
    } finally {
      setBusy(null);
      refresh();
    }
  };

  if (!status) return <p className="cost-note" role="status"><Loader2 size={14} className="spin" /> Checking your calendar…</p>;
  if (status.failed) return <p className="cost-note">{status.failed}</p>;
  if (!status.available) return <p className="cost-note">Google Calendar is not set up on this server yet. You can still log meetings by hand.</p>;

  const mustConnect = !status.connected || status.needsReconnect;
  return (
    <div className="calendar-connection">
      <p className="cost-note">
        {status.lastError ? <AlertTriangle size={16} aria-hidden="true" /> : <CalendarCheck size={16} aria-hidden="true" />}
        <span>
          {!status.connected && 'Connect Google Calendar to import your meetings. Access is read-only: nothing in your calendar can be changed.'}
          {status.connected && status.lastError}
          {status.connected && !status.lastError && <>Connected{status.email && <> as <strong>{status.email}</strong></>}. {status.lastSyncAt ? `Updated ${ago(status.lastSyncAt)}.` : 'Not updated yet.'}</>}
        </span>
      </p>
      <div className="home-actions">
        {mustConnect ? (
          <button type="button" className="home-btn teal" onClick={connect} disabled={Boolean(busy)}>
            {busy ? <Loader2 size={14} className="spin" /> : <CalendarPlus size={14} />} {status.connected ? 'Reconnect' : 'Connect Google Calendar'}
          </button>
        ) : (
          <button type="button" className="home-btn" onClick={() => sync()} disabled={Boolean(busy)}>
            {busy === 'sync' ? <Loader2 size={14} className="spin" /> : <RefreshCw size={14} />} {busy === 'sync' ? 'Updating…' : 'Update now'}
          </button>
        )}
        {canDisconnect && status.connected && <button type="button" className="home-btn" onClick={disconnect} disabled={Boolean(busy)}>Disconnect</button>}
      </div>
    </div>
  );
}
