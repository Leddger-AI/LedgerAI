import { useRef, useState } from 'react';
import { Download, KeyRound, Upload } from 'lucide-react';
import { Button, Card, toast } from '../ui';
import { api, saveFile } from '../utils/api.js';
import { keyFile, loadKeyFile } from '../utils/portalCrypto.js';

const today = () => new Date().toISOString().slice(0, 10);

/**
 * Saves the key file, and only then goes on. `openable` are the links whose key is
 * in this browser: the file holds all of their keys, so all of them count as saved.
 */
export function KeyStep({ openable, onSaved }) {
  const [downloaded, setDownloaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const save = () => { saveFile(keyFile(openable), `ledgerai-keys-${today()}.json`); setDownloaded(true); };
  const confirm = async () => {
    setBusy(true);
    try {
      const saved = await Promise.all(openable.map((l) => api(`/recruiter/codes/${l.code}`, { method: 'PATCH', body: { keySaved: true } })));
      onSaved(saved.map((r) => r.code));
    } catch (e) { toast(e.message, { tone: 'bad' }); }
    setBusy(false);
  };
  return (
    <Card title="Save your key first" className="app-key">
      <p>
        Applications are locked with a key that exists only in this browser. If you clear the browser, or use another computer, you need the key file to read them.
        {' '}<strong>Without the key, nobody can open them, not even LedgerAI.</strong>
      </p>
      <p className="ui-note">{openable.length > 1 ? `The file holds the keys of your ${openable.length} links in this browser. ` : ''}Whoever has the file can read your applications, so keep it like a password.</p>
      <div className="ui-row">
        <Button kind={downloaded ? 'secondary' : 'primary'} icon={Download} onClick={save}>Download key file</Button>
        <Button kind={downloaded ? 'primary' : 'secondary'} disabled={!downloaded} busy={busy} onClick={confirm}>The file is saved</Button>
      </div>
    </Card>
  );
}

/** Reads a key file, for links that came from another browser. */
export function LoadKeys({ links, onLoaded, kind }) {
  const input = useRef(null);
  const read = async (file) => {
    if (!file) return;
    try {
      const n = loadKeyFile(await file.text(), links);
      toast(n ? `Keys loaded. This browser can now open ${n === 1 ? 'one more link' : `${n} more links`}.` : 'This file has no key that was missing here.', n ? undefined : { tone: 'bad' });
      if (n) onLoaded();
    } catch (e) { toast(e.name === 'QuotaExceededError' ? 'This browser has no room to keep the keys.' : e.message, { tone: 'bad' }); }
  };
  return (
    <>
      <Button kind={kind} icon={Upload} onClick={() => input.current.click()}>Load a key file</Button>
      <input ref={input} type="file" hidden aria-label="Key file" accept=".json,application/json" onChange={(e) => { const [file] = e.target.files; e.target.value = ''; read(file); }} />
    </>
  );
}

export function MissingKeys({ count, links, onLoaded }) {
  return (
    <div className="app-notice" role="status">
      <KeyRound size={20} aria-hidden="true" />
      <span><strong>{count === 1 ? 'One application is' : `${count} applications are`} locked here.</strong> The key is in the browser where you made the link, and in the key file you saved.</span>
      <LoadKeys links={links} onLoaded={onLoaded} />
    </div>
  );
}
