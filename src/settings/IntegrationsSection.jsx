import { useEffect, useState } from 'react';
import { HardDrive } from 'lucide-react';
import CalendarConnection from '../components/CalendarConnection.jsx';
import MeetConnection from '../components/MeetConnection.jsx';
import { StateBadge } from '../components/Connection.jsx';
import { ago } from '../utils/ago.js';
import { api } from '../utils/api.js';
import RecorderCard from '../components/RecorderCard.jsx';
import { Button, Card, Confirm, toast } from '../ui';
import { useApi } from '../utils/useApi.js';

function driveState({ data, failed }) {
  if (!data) return failed ? ['unknown', failed] : ['checking', 'Asking Google…'];
  if (!data.available) return ['unavailable', 'Google Drive is not set up on this server yet.'];
  if (!data.connected) return ['off', 'Save form analytics to your Drive. LedgerAI sees only the files it made there.'];
  const saved = data.lastSavedAt ? `Last file saved ${ago(data.lastSavedAt)}.` : 'No file saved yet.';
  if (data.needsReconnect) return ['problem', `Google no longer accepts this connection. Connect again to save files. ${saved}`];
  const who = data.email && <> as <strong>{data.email}</strong></>;
  if (data.unchecked) return ['unknown', <>Connected{who}, but Google did not answer just now. {saved}</>];
  return ['on', <>Connected{who}. {saved}</>];
}

function Drive() {
  const status = useApi('/google-drive/status');
  const { data, failed, reload } = status;
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [state, text] = driveState(status);
  const connect = async () => {
    setBusy(true);
    try { window.location.href = (await api('/google-drive/auth')).authUrl; } catch (error) { toast(error.message, { tone: 'bad' }); setBusy(false); }
  };
  useEffect(() => {
    const answer = new URLSearchParams(window.location.search).get('drive');
    if (!answer) return;
    window.history.replaceState(window.history.state, '', window.location.pathname);
    if (answer === 'connected') toast('Google Drive connected.');
    else toast('Google Drive was not connected. You can try again at any time.', { tone: 'bad' });
  }, []);
  return (
    <Card title="Google Drive" actions={<StateBadge state={state} />}>
      <div className="link-state">
        <p className="link-text">{text}</p>
        <span className="ui-row">
          {data?.available && (!data.connected || data.needsReconnect) && <Button icon={HardDrive} busy={busy} onClick={connect}>{data.connected ? 'Reconnect' : 'Connect Google Drive'}</Button>}
          {(failed || data?.unchecked) && <Button onClick={reload}>Check again</Button>}
          {data?.connected && <Button kind="quiet" onClick={() => setAsking(true)}>Disconnect</Button>}
        </span>
      </div>
      {asking && (
        <Confirm
          title="Disconnect Google Drive?" action="Disconnect" kind="primary" onClose={() => setAsking(false)}
          run={async () => { await api('/google-drive/disconnect', { method: 'DELETE' }); toast('Google Drive disconnected.'); reload(); }}
        >
          <p className="link-text">Files already in your Drive stay there. You can connect again at any time.</p>
        </Confirm>
      )}
    </Card>
  );
}

export default function IntegrationsSection({ onMeetingsChanged }) {
  return (
    <>
      <CalendarConnection onChanged={onMeetingsChanged} />
      <MeetConnection />
      <Drive />
      <RecorderCard />
      <p className="ui-note">Addresses you send from are under <a className="ui-link" href="/dashboard/settings/email">Email accounts</a>. Signing in with Google or GitHub is under <a className="ui-link" href="/dashboard/settings/security">Security</a>. The key for Google Gemini is under <a className="ui-link" href="/dashboard/settings/ai">AI settings</a>.</p>
    </>
  );
}
