import { useEffect, useRef, useState } from 'react';
import Question from './Question.jsx';
import { problemWith, problemsWith, startValues, toSend } from './answers.js';
import { isAsked } from './formModel.js';
import './forms.css';

/**
 * A form as a visitor fills it in; the builder shows the same one as preview.
 * `kept` are answers from an earlier visit, onValues gets every change and
 * onSend the checked answers. When onSend fails, everything typed stays.
 * `intro` stands under the title.
 */
export default function FormPaper({ title, level = 1, questions, kept, onValues, onSend, sendLabel = 'Send answers', intro, children }) {
  const Title = `h${level}`;
  const [values, setValues] = useState(() => ({ ...startValues(questions), ...kept }));
  const [restored, setRestored] = useState(Boolean(kept));
  const [errors, setErrors] = useState({});
  const [summary, setSummary] = useState([]);
  const [failed, setFailed] = useState(null);
  const [busy, setBusy] = useState(false);
  const summaryBox = useRef(null);

  // The person is taken to the list of what to correct.
  useEffect(() => { if (summary.length) summaryBox.current.focus(); }, [summary]);

  const change = (q) => (value) => {
    const next = { ...values, [q.id]: value };
    setValues(next);
    onValues?.(next);
    // Answers are checked when they are sent. A message that appeared on leaving a
    // field would move the button away from the finger. It goes once the answer is right.
    if (errors[q.id]) setErrors({ ...errors, [q.id]: problemWith(q, value) });
  };
  const startAgain = () => {
    const first = startValues(questions);
    setValues(first); setErrors({}); setSummary([]); setRestored(false);
    onValues?.(first);
  };

  const send = async (e) => {
    e.preventDefault();
    if (busy) return;
    const found = problemsWith(questions, values);
    setErrors(found);
    setFailed(null);
    setSummary(questions.filter((q) => found[q.id]).map((q) => ({ id: q.id, label: q.label, text: found[q.id] })));
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      await onSend(toSend(questions, values));
    } catch (err) {
      setFailed(err.message);
    }
    setBusy(false);
  };

  return (
    <div className="form-paper">
      <Title className="form-paper-title">{title}</Title>
      {intro}
      {questions.some((q) => q.required) && <p className="form-paper-subtitle">Questions with a <span className="form-star">*</span> need an answer.</p>}
      {restored && (
        <p className="form-note" role="status">
          Your earlier answers are still here. They are only kept on this device.
          <button type="button" className="form-clear" onClick={startAgain}>Start again</button>
        </p>
      )}
      {summary.length > 0 && (
        <div className="form-summary" ref={summaryBox} tabIndex={-1} role="alert" aria-labelledby="form-summary-title">
          <h2 id="form-summary-title">{summary.length === 1 ? 'One answer needs' : `${summary.length} answers need`} another look</h2>
          <ul>
            {summary.map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`} onClick={(e) => { e.preventDefault(); document.getElementById(s.id).focus(); }}>{s.label}</a>: {s.text}
              </li>
            ))}
          </ul>
        </div>
      )}
      <form onSubmit={send} noValidate className="form-grid-2">
        {questions.map((q) => <Question key={q.id} q={q} value={values[q.id]} error={errors[q.id]} onChange={change(q)} />)}
        {questions.some(isAsked) && (
          <div className="form-end">
            {failed && <p role="alert" className="form-error">{failed}</p>}
            <button type="submit" className="form-btn submit" aria-disabled={busy || undefined}>{busy ? 'Sending…' : sendLabel}</button>
          </div>
        )}
      </form>
      {children}
    </div>
  );
}
