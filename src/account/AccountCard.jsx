import { useEffect, useRef } from 'react';
import './account.css';

/** The frame of the sign-in and new password pages. `problem` is read out and gets the focus. */
export default function AccountCard({ title, text, problem, note, children, foot }) {
  const alert = useRef(null);
  useEffect(() => { if (problem) alert.current?.focus(); }, [problem]);
  useEffect(() => { document.title = `${title} - LedgerAI`; return () => { document.title = 'LedgerAI — Meeting Time & Recruiting'; }; }, [title]);
  return (
    <main className="account">
      <div className="account-card">
        <header className="account-head">
          <a href="/" aria-label="LedgerAI home page"><img src="/logo.webp" alt="" width="48" height="48" /></a>
          <h1 className="ui-page-title">{title}</h1>
          {text && <p>{text}</p>}
        </header>
        {problem && <p className="account-message" role="alert" ref={alert} tabIndex={-1}>{problem}</p>}
        {note && <p className="account-message" role="status">{note}</p>}
        {children}
        {foot && <p className="account-foot">{foot}</p>}
      </div>
    </main>
  );
}
