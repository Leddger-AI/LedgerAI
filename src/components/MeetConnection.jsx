import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Video } from 'lucide-react';
import { Button, Card, Confirm, toast } from '../ui';
import { api } from '../utils/api.js';
import { connectMeet, takeAnswer } from '../app/meet.js';
import { useApi } from '../utils/useApi.js';
import { StateBadge } from './Connection.jsx';
import '../settings/settings.css';

function describe({ data, failed }, busy) {
  if (busy) return ['checking', 'Connecting to Google…'];
  if (!data) return failed ? ['unknown', failed] : ['checking', 'Checking Google Meet…'];
  if (!data.available) return ['unavailable', 'Google Meet is not set up on this server yet. You can still use your own meeting links.'];
  if (!data.connected) return ['off', 'LedgerAI makes the video calls of your interviews in your own Google account. A normal Gmail account and Google Workspace both work. It sees only the calls it made.'];
  if (data.needsReconnect) return ['problem', 'Google no longer accepts this connection. Connect it again to make new calls.'];
  return ['on', <>Google Meet connected{data.email && <> as <strong>{data.email}</strong></>}. New interviews get a call in this account.</>];
}

/** The card in Settings. Google also sends the person back here. */
export default function MeetConnection() {
  const status = useApi('/google-meet/status');
  const { data, failed, reload } = status;
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const answer = takeAnswer();
    if (!answer) return;
    const refused = (message) => toast(message, { tone: 'bad' });
    (async () => {
      if (!answer.body.code) { refused('Google Meet was not connected. You can try again at any time.'); return; }
      setBusy(true);
      try {
        await api('/google-meet/connect', { method: 'POST', body: answer.body });
        toast('Google Meet connected.');
        if (answer.from) { navigate(answer.from, { replace: true }); return; }
      } catch (error) { refused(error.message); }
      setBusy(false);
      reload();
    })();
    // Google's answer is there only when the page first opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const connect = async () => {
    setBusy(true);
    try { await connectMeet(); } catch (error) { toast(error.message, { tone: 'bad' }); setBusy(false); }
  };
  const [state, text] = describe(status, busy);
  return (
    <Card title="Google Meet" actions={<StateBadge state={state} />}>
      <div className="link-state">
        <p className="link-text">{text}</p>
        <span className="ui-row">
          {data?.available && (!data.connected || data.needsReconnect) && <Button icon={Video} busy={busy} onClick={connect}>{data.connected ? 'Reconnect' : 'Connect Google Meet'}</Button>}
          {failed && <Button onClick={reload}>Check again</Button>}
          {data?.connected && <Button kind="quiet" onClick={() => setAsking(true)}>Disconnect</Button>}
        </span>
      </div>
      {asking && (
        <Confirm
          title="Disconnect Google Meet?" action="Disconnect" kind="primary" onClose={() => setAsking(false)}
          run={async () => { await api('/google-meet', { method: 'DELETE' }); toast('Google Meet disconnected.'); reload(); }}
        >
          <p className="link-text">Interviews that are booked keep their links. You cannot end their calls from here any more, and new interviews need your own link.</p>
        </Confirm>
      )}
    </Card>
  );
}
