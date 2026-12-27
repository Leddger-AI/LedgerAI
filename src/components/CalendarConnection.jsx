import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { Button, Card, Confirm, GoogleCalendar, toast } from '../ui';
import { api } from '../utils/api.js';
import { ago } from '../utils/ago.js';
import { StateBadge } from './Connection.jsx';
import '../settings/settings.css';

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

function describeState(status, busy) {
  if (busy === 'connect') return ['checking', 'Connecting to Google…'];
  if (!status) return ['checking', 'Checking your calendar…'];
  if (status.failed) return ['unknown', status.failed];
  if (!status.available) return ['unavailable', 'Google Calendar is not set up on this server yet. You can still add meetings by hand.'];
  if (!status.connected) return ['off', 'Import your meetings from Google Calendar. Access is read-only: nothing in your calendar can be changed.'];
  if (status.lastError) return ['problem', status.lastError];
  const text = <>Google Calendar connected{status.email && <> as <strong>{status.email}</strong></>}. {status.lastSyncAt ? `Updated ${ago(status.lastSyncAt)}, and again every 15 minutes.` : 'Not updated yet.'}</>;
  return ['on', text];
}

/** Whether Google Calendar is connected, with the buttons to change that.
    `onChanged` is called after meetings were imported, changed or removed.
    `short` is one line, for above the calendar; the card in Settings can also disconnect. */
export default function CalendarConnection({ onChanged, short = false }) {
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(null);
  const [asking, setAsking] = useState(false);

  const fail = (error) => toast(error.message, { tone: 'bad' });
  const refresh = useCallback(() => api('/google-calendar/status').then(setStatus, (error) => setStatus({ failed: error.message })), []);

  const sync = useCallback(async (first) => {
    setBusy('sync');
    try {
      const result = await api('/google-calendar/sync', { method: 'POST' });
      toast(first ? `Google Calendar connected. ${count(result.added, 'meeting')} imported.` : describe(result));
      onChanged?.();
    } catch (error) {
      fail(error);
    } finally {
      await refresh();
      setBusy(null);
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
          await sync(true);
          return;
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
    try {
      window.location.href = (await api('/google-calendar/auth')).authUrl;
    } catch (error) {
      fail(error);
      setBusy(null);
    }
  };

  const disconnect = async () => {
    await api('/google-calendar', { method: 'DELETE' });
    toast('Google Calendar disconnected.');
    refresh();
  };

  const [state, text] = describeState(status, busy);
  const mustConnect = !status?.connected || status.needsReconnect;
  const buttons = (
    <>
      {status?.available && (mustConnect
        ? <Button icon={GoogleCalendar} busy={Boolean(busy)} onClick={connect}>{status.connected ? 'Reconnect' : 'Connect Google Calendar'}</Button>
        : <Button icon={RefreshCw} busy={Boolean(busy)} onClick={() => sync()}>{busy === 'sync' ? 'Updating…' : 'Update now'}</Button>)}
      {!short && status?.available && status.connected && <Button kind="quiet" disabled={Boolean(busy)} onClick={() => setAsking(true)}>Disconnect</Button>}
      {status?.failed && <Button onClick={refresh}>Check again</Button>}
    </>
  );
  if (short) return <div className="ui-card link-short"><span className="link-named"><GoogleCalendar size={24} /><p className="link-text">{text}</p></span><span className="ui-row">{buttons}</span></div>;
  return (
    <Card title="Google Calendar" icon={GoogleCalendar} actions={<StateBadge state={state} />}>
      <div className="link-state"><p className="link-text">{text}</p><span className="ui-row">{buttons}</span></div>
      {asking && (
        <Confirm title="Disconnect Google Calendar?" action="Disconnect" kind="primary" run={disconnect} onClose={() => setAsking(false)}>
          <p className="link-text">Meetings already imported stay here. New ones will not be added. You can connect again at any time.</p>
        </Confirm>
      )}
    </Card>
  );
}
