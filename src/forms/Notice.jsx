import { useEffect, useRef, useState } from 'react';
import { CircleCheck } from 'lucide-react';
import './forms.css';

/** A message in place of a form. The keyboard and screen readers start at its title. */
export function Notice({ title, icon, children, look }) {
  const heading = useRef(null);
  useEffect(() => { heading.current.focus(); window.scrollTo(0, 0); }, []);
  return (
    <main className="form-page" style={look}>
      <div className="form-paper form-notice">
        {icon}
        <h1 className="form-paper-title" ref={heading} tabIndex={-1}>{title}</h1>
        {children}
      </div>
    </main>
  );
}

/** After sending: what arrived, with a copy to look at. */
export function Sent({ title, questions, answers, look, children }) {
  const words = (q) => {
    const answer = answers[q.id];
    if (typeof answer === 'boolean') return answer ? 'Yes' : 'No';
    if (answer instanceof File) return answer.name;
    return q.options?.find((o) => o.value === answer)?.label || answer;
  };
  return (
    <Notice title={title} look={look} icon={<CircleCheck size={44} aria-hidden="true" className="form-done" />}>
      {children}
      <details className="form-copy">
        <summary>See what you sent</summary>
        <dl>{questions.filter((q) => answers[q.id] !== undefined).map((q) => <div key={q.id}><dt>{q.label}</dt><dd>{words(q)}</dd></div>)}</dl>
      </details>
    </Notice>
  );
}

/** The server may have to wake up first. Say so instead of looking stuck. */
export function Loading({ children }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => { const t = setTimeout(() => setSlow(true), 4000); return () => clearTimeout(t); }, []);
  return (
    <main className="form-page">
      <div className="form-paper" role="status">
        <p>{children}</p>
        {slow && <p>This can take up to a minute when nobody has used it for a while.</p>}
      </div>
    </main>
  );
}
