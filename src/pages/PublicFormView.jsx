import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CircleCheck } from 'lucide-react';
import FormPaper from '../forms/FormPaper.jsx';
import { forgetAnswers, keepAnswers, keptAnswers } from '../forms/answers.js';
import { isUpload, questionOf, readForm, visibleQuestions } from '../forms/formModel.js';
import { lookOf, safeCss } from '../forms/formLook.js';
import '../forms/forms.css';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';
const when = (time) => new Date(time).toLocaleString([], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

const CLOSED = {
  missing: () => ['This form does not exist', 'Check that the whole link was copied, or ask the person who sent it for a new one.'],
  early: ({ opensAt }) => ['This form is not open yet', `It opens on ${when(opensAt)}. Come back to this link then.`],
  closed: () => ['This form is not open', 'Ask the person who sent you the link when it opens.'],
  ended: () => ['This form is closed', 'It no longer takes answers. Ask the person who sent you the link if you can still take part.'],
};

/** A message in place of the form. The keyboard and screen readers start at its title. */
function Notice({ title, icon, children, look }) {
  const heading = useRef(null);
  useEffect(() => { heading.current.focus(); window.scrollTo(0, 0); }, []);
  return (
    <main data-theme="light" className="form-page" style={look}>
      <div className="form-paper form-notice">
        {icon}
        <h1 className="form-paper-title" ref={heading} tabIndex={-1}>{title}</h1>
        {children}
      </div>
    </main>
  );
}

function Sent({ title, questions, answers, look }) {
  const given = questions.filter((q) => answers[q.id] !== undefined);
  const words = (q) => {
    if (typeof answers[q.id] === 'boolean') return answers[q.id] ? 'Yes' : 'No';
    return q.options.find((o) => o.value === answers[q.id])?.label || answers[q.id];
  };
  return (
    <Notice title="Your answers were sent" look={look} icon={<CircleCheck size={44} aria-hidden="true" className="form-done" />}>
      <p>“{title}” has arrived. You do not need to do anything else, and you can close this page.</p>
      <details className="form-copy">
        <summary>See what you sent</summary>
        <dl>{given.map((q) => <div key={q.id}><dt>{q.label}</dt><dd>{words(q)}</dd></div>)}</dl>
      </details>
    </Notice>
  );
}

export default function PublicFormView() {
  const { draftId } = useParams();
  const [form, setForm] = useState(null);
  const [closed, setClosed] = useState(null);
  const [failed, setFailed] = useState(false);
  const [slow, setSlow] = useState(false);
  const [sent, setSent] = useState(null);
  const url = `${API_BASE_URL}/api/forms/${encodeURIComponent(draftId)}`;

  const load = useCallback(async () => {
    try {
      const response = await fetch(url, { cache: 'no-store' });
      const data = await response.json();
      if (response.ok) setForm(data);
      else if (CLOSED[data.reason]) setClosed(data);
      else setFailed(true);
    } catch { setFailed(true); }
  }, [url]);
  useEffect(() => { load(); }, [load]);
  // The server may have to wake up first. Say so instead of looking stuck.
  useEffect(() => { const t = setTimeout(() => setSlow(true), 4000); return () => clearTimeout(t); }, []);
  useEffect(() => {
    if (!form) return undefined;
    document.title = form.title;
    return () => { document.title = 'LedgerAI'; };
  }, [form]);

  const ready = useMemo(() => {
    if (!form) return null;
    const { blocks, styles } = readForm(form);
    const questions = visibleQuestions(blocks);
    return {
      questions, look: lookOf(styles), css: safeCss(styles.customCSS), kept: keptAnswers(draftId, questions),
      needsFile: blocks.map(questionOf).some((q) => !q.hidden && q.required && isUpload(q)),
    };
  }, [form, draftId]);

  const send = async (submittedData) => {
    let response;
    try {
      response = await fetch(`${url}/submit`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ submittedData }) });
    } catch {
      throw new Error('Your answers were not sent: there is no connection. They are still here, so try again in a moment.');
    }
    const data = await response.json().catch(() => ({}));
    if (data.reason === 'ended') throw new Error('Your answers were not sent: this form has just closed. Ask the person who sent you the link.');
    if (!response.ok) throw new Error(`Your answers were not sent: ${data.error || 'the server did not answer'}. They are still here, so you can try again.`);
    forgetAnswers(draftId);
    setSent(submittedData);
  };

  if (closed) {
    const [title, text] = CLOSED[closed.reason](closed);
    return <Notice title={title}><p>{text}</p></Notice>;
  }
  if (failed) return <Notice key="failed" title="The form could not be loaded"><p>Check your connection. The server can also need a minute to wake up.</p><button type="button" className="form-btn" onClick={() => { setFailed(false); load(); }}>Try again</button></Notice>;
  if (!ready) {
    return (
      <main data-theme="light" className="form-page">
        <div className="form-paper" role="status">
          <p>Loading the form…</p>
          {slow && <p>This can take up to a minute when nobody has used it for a while.</p>}
        </div>
      </main>
    );
  }
  if (sent) return <Sent title={form.title} questions={ready.questions} answers={sent} look={ready.look} />;
  if (ready.needsFile) return <Notice title={form.title} look={ready.look}><p>This form asks for a file, and files cannot be sent here yet. Please contact the person who sent you the link.</p></Notice>;
  return (
    <main data-theme="light" className="form-page" style={ready.look}>
      {ready.css && <style>{ready.css}</style>}
      <FormPaper title={form.title} questions={ready.questions} kept={ready.kept} onValues={(values) => keepAnswers(draftId, values)} onSend={send}>
        <footer className="form-foot">
          <p>Only answer if you know who sent you this form, and never write passwords or card numbers here.</p>
          <p>Made with LedgerAI · <Link to="/privacy" target="_blank">Privacy</Link></p>
        </footer>
      </FormPaper>
    </main>
  );
}
