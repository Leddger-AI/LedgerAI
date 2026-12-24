import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, EmptyState, Field, PageHeader, Skeleton } from '../ui';
import DocumentPanel from '../knowledge/DocumentPanel.jsx';
import Documents from '../knowledge/Documents.jsx';
import { Marked, WithSources } from '../knowledge/sources.jsx';
import { api } from '../utils/api.js';
import '../insights/insights.css';

/** The person's own Gemini key from AI settings. It is kept in this browser only. */
const withKey = () => {
  let key = null;
  try { key = localStorage.getItem('GEMINI_API_KEY')?.trim(); } catch { /* storage is blocked */ }
  return key ? { 'X-Gemini-Api-Key': key } : undefined;
};
const settings = <Link className="ui-link" to="/dashboard/settings/ai">AI settings</Link>;

/** What was found, and always where. */
function Result({ result, onOpen }) {
  const list = useRef(null);
  const { by, ai, answer, sources } = result;
  const title = { ai: 'Answer', passages: 'Matching passages', none: 'No answer found in your documents', empty: 'You have no documents yet' }[by];
  return (
    <>
      <h2 className="ui-card-title">{title}</h2>
      {by === 'ai' && <p className="kb-answer"><WithSources text={answer} count={sources.length} onPick={(i) => list.current.children[i].focus()} /></p>}
      {by === 'passages' && (
        <p className="ui-note">
          {ai === 'failed' ? 'Google Gemini did not give an answer that names its sources, so here are the passages that match your question.' : <>These are the passages that match your question, not a written answer. For one, add a Gemini key in {settings}.</>}
        </p>
      )}
      {by === 'none' && <p>{sources.length ? 'These passages come closest, but they do not answer the question.' : 'Try other words, or add a document that covers this.'}</p>}
      {by === 'empty' && <p>Add a document below, then ask again.</p>}
      {sources.length > 0 && (
        <>
          {by === 'ai' && <h3 className="ui-card-title">Sources</h3>}
          <ol ref={list} className="kb-sources" role="list">
            {sources.map((s, i) => (
              <li key={i} className="kb-source" tabIndex={-1}>
                <span className="ui-label">{by === 'ai' && `${i + 1}. `}{s.file_name}</span>
                <blockquote><Marked text={s.quote} marks={s.marks} /></blockquote>
                <Button label={`Show in the document: ${s.file_name}`} onClick={() => onOpen(s)}>Show in the document</Button>
              </li>
            ))}
          </ol>
        </>
      )}
    </>
  );
}

/** Questions about the person's own documents. */
export default function KnowledgePage() {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(null);
  const [question, setQuestion] = useState('');
  const [asked, setAsked] = useState(null); // { question, result } or { error }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [open, setOpen] = useState(null);

  const load = useCallback(() => api('/kb/documents', { headers: withKey() }).then((d) => { setData(d); setFailed(null); }, (e) => setFailed(e.message)), []);
  useEffect(() => { load(); }, [load]);

  const ask = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (!question.trim()) { setError('Write a question first.'); return; }
    setError(null);
    setBusy(true);
    try {
      setAsked(await api('/kb/ask', { method: 'POST', body: { question }, headers: withKey() }));
    } catch (err) { setAsked(null); setError(err.message); } finally { setBusy(false); }
  };

  let content;
  if (failed && !data) content = <EmptyState tone="bad" title="Your documents could not be loaded" action={<Button onClick={load}>Try again</Button>}>{failed}</EmptyState>;
  else if (!data) content = <Skeleton label="Loading your documents" lines={5} />;
  else {
    content = (
      <>
        <form className="kb-ask" onSubmit={ask} noValidate>
          <div className="kb-ask-row">
            <Field label="Your question" value={question} onChange={(e) => { setQuestion(e.target.value); setError(null); }} maxLength={1000} autoComplete="off" enterKeyHint="send" />
            <Button kind="primary" type="submit" busy={busy}>Ask</Button>
          </div>
          {error && <p role="alert" className="ui-note ui-note-bad">{error}</p>}
          <p className="ui-note">
            {data.ai ? 'Google Gemini writes the answer. It gets your question and the passages that match it, not whole documents.'
              : <>Shows matching passages from your documents. With a Gemini key in {settings}, an answer is written from them.</>}
          </p>
        </form>
        <div className="kb-result" aria-live="polite" aria-busy={busy}>{asked && <Result key={JSON.stringify(asked)} result={asked} onOpen={setOpen} />}</div>
        <Documents documents={data.documents} onChange={load} onOpen={setOpen} />
      </>
    );
  }
  return (
    <div className="ui-stack">
      <PageHeader title="Knowledge base" description="Ask about your own documents. Every answer shows where it comes from." />
      {content}
      {open && <DocumentPanel id={open.document_id} name={open.file_name} quote={open.quote} onClose={() => setOpen(null)} />}
    </div>
  );
}
