import { useEffect } from 'react';
import './account.css';

export const Contact = () => <a href="mailto:chitkullakshya@gmail.com">chitkullakshya@gmail.com</a>;

/** A long text to read: its date, the short version, a list of its parts, then the parts. sections: [id, title, content] */
export default function Legal({ title, date, short, sections, other }) {
  useEffect(() => {
    const before = document.title;
    document.title = `${title} - LedgerAI`;
    return () => { document.title = before; };
  }, [title]);
  return (
    <div className="legal">
      <div className="legal-page">
        <header className="legal-top">
          <a className="legal-brand" href="/"><img src="/logo.webp" alt="" width="32" height="32" />LedgerAI</a>
          <a className="ui-link" href={other.path}>{other.title}</a>
        </header>
        <div className="legal-title" role="region" aria-labelledby="legal-name">
          <h1 id="legal-name">{title}</h1>
          <p className="legal-date">Last changed on <time dateTime={date}>{new Date(`${date}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</time></p>
        </div>
        <nav className="legal-nav" aria-labelledby="legal-parts">
          <h2 id="legal-parts">On this page</h2>
          <ol>{sections.map(([id, name]) => <li key={id}><a href={`#${id}`}>{name}</a></li>)}</ol>
        </nav>
        <main className="legal-text">
          <section className="legal-short" aria-labelledby="legal-short"><h2 id="legal-short">The short version</h2>{short}</section>
          {sections.map(([id, name, content]) => <section key={id} id={id}><h2>{name}</h2>{content}</section>)}
        </main>
      </div>
    </div>
  );
}
