import { useState } from 'react';
import { api } from '../utils/api.js';
import { readKey, saveKey, withKey } from '../utils/geminiKey.js';
import { Badge, Button, Card, EmptyState, Field, Gemini, Select, Skeleton, toast } from '../ui';
import { useApi } from '../utils/useApi.js';
import { saveAtOnce } from './saveAtOnce.js';

const LEVELS = [30, 40, 50, 60, 70, 80, 90];
const NOTES = { 30: ' (asks rarely)', 70: ' (usual)', 90: ' (asks often)' };
const send = (reviewBelow) => api('/user/settings', { method: 'PUT', body: { reviewBelow } });

function Asking({ saved }) {
  const [level, setLevel] = useState(saved);
  const levels = [...new Set([...LEVELS, level])].sort((a, b) => a - b);
  return (
    <Card title="When to ask you" className="set-card">
      <p className="set-text">LedgerAI suggests a project for each new meeting and says how sure it is. Below this number the meeting waits for you in the <a className="ui-link" href="/dashboard/attribution">Attribution queue</a>. Meetings you have already are not changed.</p>
      <Select
        className="set-field" label="Ask me when it is less sure than" value={level}
        options={levels.map((n) => ({ value: n, label: `${n}%${NOTES[n] || ''}` }))}
        onChange={(e) => saveAtOnce({ from: level, to: Number(e.target.value), show: setLevel, send, text: (n) => `You are asked below ${n}%.` })}
      />
    </Card>
  );
}

function GeminiKey({ serverHasOne }) {
  const [own, setOwn] = useState(readKey);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const test = async (key) => {
    setBusy(true);
    setResult(null);
    try {
      const { ok, reason } = await api('/ai/test-key', { method: 'POST', headers: withKey(key) });
      setResult(ok ? { good: true, text: 'The key works.' } : { text: reason });
    } catch (error) { setResult({ text: error.message }); } finally { setBusy(false); }
  };
  const save = (e) => {
    e.preventDefault();
    const key = typed.trim();
    if (!key) { setResult({ text: 'Paste a key first.' }); return; }
    saveKey(key);
    setOwn(key);
    setTyped('');
    toast('The key was saved in this browser.');
    test(key);
  };
  const remove = () => { saveKey(''); setOwn(''); setResult(null); toast('The key was removed from this browser.', { undo: () => { saveKey(own); setOwn(own); } }); };
  const status = own ? <Badge tone="good">Your key is used</Badge> : serverHasOne ? <Badge tone="good">This site&apos;s key is used</Badge> : <Badge>No key</Badge>;
  return (
    <Card title="Google Gemini" icon={Gemini} actions={status} className="set-card">
      <p className="set-text">
        Gemini is Google&apos;s AI. LedgerAI asks it which project a meeting you add by hand belongs to, and to answer questions about your documents.
        {!own && !serverHasOne && ' Without a key, suggestions come from comparing words, and the knowledge base finds passages but writes no answers.'}
      </p>
      <ul className="set-list">
        <li>For a meeting, Google gets its title, its length, the number of people, and the names and descriptions of your projects.</li>
        <li>For a question, Google gets the question and the passages of your documents that match it.</li>
        <li>Meetings from Google Calendar are never sent. With a free key, Google may use what it gets to improve its products.</li>
      </ul>
      {own ? (
        <div className="set-row">
          <div><strong>Key ending in {own.slice(-4)}</strong><p className="ui-note">Kept in this browser only. The server uses it for a request and then forgets it.</p></div>
          <span className="ui-row"><Button busy={busy} onClick={() => test(own)}>Test key</Button><Button kind="quiet" disabled={busy} onClick={remove}>Remove key</Button></span>
        </div>
      ) : (
        <form className="set-add" onSubmit={save} noValidate>
          <Field label="Your own key" type="password" autoComplete="off" spellCheck={false} value={typed} onChange={(e) => { setTyped(e.target.value); setResult(null); }} />
          <Button type="submit" kind="primary">Save key</Button>
          <Button busy={busy} onClick={() => (typed.trim() ? test(typed.trim()) : setResult({ text: 'Paste a key first.' }))}>Test key</Button>
          <p className="ui-note">Optional. <a className="ui-link" href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">Make a key at Google</a>. It stays in this browser.</p>
        </form>
      )}
      {result && <p className="set-text" role={result.good ? 'status' : 'alert'}><Badge tone={result.good ? 'good' : 'bad'}>{result.good ? 'Works' : 'Does not work'}</Badge> {result.text}</p>}
    </Card>
  );
}

export default function AISection() {
  const { data, failed, reload } = useApi('/user/settings');
  if (failed && !data) return <EmptyState tone="bad" title="Your settings could not be loaded" action={<Button onClick={reload}>Try again</Button>}>{failed}</EmptyState>;
  if (!data) return <Skeleton label="Loading your settings" lines={6} />;
  return <><Asking saved={data.reviewBelow} /><GeminiKey serverHasOne={data.serverHasAiKey} /></>;
}
