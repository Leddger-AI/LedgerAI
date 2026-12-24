import { useEffect } from 'react';
import { Link, useLocation, useNavigationType } from 'react-router-dom';
import SealedText from './SealedText.jsx';
import './landing.css';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';
const CODE = 'https://github.com/Leddger-AI/LedgerAI';

// Real screens of LedgerAI with example data. [width, height] on a computer, then on a phone.
function Screen({ name, sizes: [[w, h], [pw, ph]], alt, first }) {
  return (
    <picture className="landing-shot">
      <source media="(max-width: 800px)" srcSet={`/landing/${name}-phone.webp`} width={pw} height={ph} />
      <img src={`/landing/${name}.webp`} width={w} height={h} alt={alt} {...(first ? { fetchPriority: 'high' } : { loading: 'lazy' })} />
    </picture>
  );
}

const DAY = [
  ['Weekly planning', '6 people × 1 h', '6 h'],
  ['Design review', '4 people × 45 min', '3 h'],
  ['Checkout workshop', '4 people × 1 h 30 min', '6 h'],
];

const JOBS = [
  {
    title: 'Know where the hours go.',
    facts: [
      ['Bring your meetings.', 'Import them from Google Calendar, read only, or add them by hand.'],
      ['Give each one a project.', 'LedgerAI suggests one. You decide.'],
      ['Set a budget in hours.', 'You get an alert before a project goes over.'],
    ],
    screen: { name: 'budgets', sizes: [[1940, 866], [680, 1172]], alt: 'Time budgets of four example projects. Shop relaunch has used 63 of its 60 hours.' },
  },
  {
    title: 'Follow every candidate.',
    facts: [
      ['Build a form, share the link.', 'Everybody who applies appears on the board.'],
      ['Plan the interview.', 'With a video room and a calendar invitation.'],
      ['See where people drop out.', 'Step by step, from new to hired.'],
    ],
    screen: { name: 'board', sizes: [[2024, 700], [780, 1400]], alt: 'Example candidates for one job, each with the step they have reached.' },
  },
  {
    title: 'Write once. Send to each by name.',
    facts: [
      ['Use your own list.', 'The columns of an Excel or CSV file become personal details.'],
      ['Check before you send.', 'See the email of any person, and send yourself a test.'],
      ['Know what was sent.', 'Every address has its result, and a failed one can be sent again.'],
    ],
    screen: { name: 'email', sizes: [[2024, 948], [780, 1400]], alt: 'An example email with places for the name, the role and the date of each person.' },
  },
];

const BUILDERS = [['Lakshya Chitkul', 'ChitkulLakshya'], ['Eeshitha Gone', 'eesha264'], ['thanmayeereddykotha', 'thanmayeereddykotha']];

const Start = () => <Link className="landing-button" to="/login?new">Start free</Link>;

/** The public front page. The build writes it into index.html (scripts/prerender.mjs), so it is there before any script. */
export default function LandingPage({ problem, onClearProblem }) {
  const { pathname } = useLocation();
  const arrived = useNavigationType();

  useEffect(() => {
    if (pathname === '/security') document.getElementById('security').scrollIntoView();
    else if (arrived !== 'POP') window.scrollTo(0, 0);
  }, [pathname, arrived]);

  // The free server sleeps when nobody uses it. Waking it now saves the wait at the sign-in.
  useEffect(() => { fetch(`${API_BASE_URL}/api/awake`).catch(() => {}); }, []);

  return (
    <div className="landing">
      <header className="landing-wide landing-top">
        <Link className="landing-brand" to="/"><img src="/logo.webp" alt="" width="30" height="30" />LedgerAI</Link>
        <nav aria-label="Main">
          <Link className="landing-extra" to="/apply">Apply with a code</Link>
          <a className="landing-extra" href={CODE}>Code</a>
          <Link to="/login">Sign in</Link>
          <Start />
        </nav>
      </header>
      {problem && (
        <p className="landing-wide landing-problem" role="alert">
          <span>{problem}</span><button type="button" onClick={onClearProblem}>Close</button>
        </p>
      )}
      <main>
        <div className="landing-wide landing-hero">
          <h1>One ledger for your team’s <em>time</em> and hiring.</h1>
          <p className="landing-lead">LedgerAI adds up what your meetings really take, follows every candidate from first form to hired, and sends the emails in between.</p>
          <div className="landing-actions"><Start /><a className="landing-link" href={CODE}>Read the code</a></div>
        </div>
        <figure className="landing-stage">
          <div className="landing-wide">
            <Screen first name="time" sizes={[[2560, 1600], [780, 1520]]} alt="The Time overview: 303 person-hours in 80 example meetings, shown for each of the last twelve weeks and for each project." />
            <figcaption>The real Time overview, filled with example data.</figcaption>
          </div>
        </figure>

        <section className="landing-white">
          <div className="landing-wide">
            <h2 className="landing-narrow">A one-hour meeting with six people takes six hours.</h2>
            <table className="landing-ledger">
              <caption className="ui-hidden">Example: the meetings of one Thursday, in person-hours</caption>
              <thead className="ui-hidden"><tr><th scope="col">Meeting</th><th scope="col">People and length</th><th scope="col">Person-hours</th></tr></thead>
              <tbody>{DAY.map(([name, sum, hours]) => <tr key={name}><th scope="row">{name}</th><td>{sum}</td><td>{hours}</td></tr>)}</tbody>
              <tfoot><tr><th scope="row">One Thursday</th><td>3 meetings</td><td>15 h</td></tr></tfoot>
            </table>
            <p className="landing-small">An example. LedgerAI does this sum for every meeting in your calendar.</p>
          </div>
        </section>

        <section>
          <div className="landing-wide landing-jobs">
            {JOBS.map(({ title, facts, screen }) => (
              <article key={title}>
                <div>
                  <h2>{title}</h2>
                  <ul>{facts.map(([name, text]) => <li key={name}><strong>{name}</strong> {text}</li>)}</ul>
                </div>
                <Screen {...screen} />
              </article>
            ))}
          </div>
        </section>

        <section className="landing-white" id="security">
          <div className="landing-wide">
            <h2 className="landing-narrow">Private applications. Not even we can read them.</h2>
            <SealedText />
            <dl className="landing-three">
              <div><dt>Locked before it leaves</dt><dd>The answers and the resume are encrypted in the candidate’s browser.</dd></div>
              <div><dt>One key, with the recruiter</dt><dd>It is made in the recruiter’s browser and saved as a file. If it is lost, nobody can open the applications.</dd></div>
              <div><dt>Only for private links</dt><dd>Answers to ordinary forms are stored so that the owner of the form can read them.</dd></div>
            </dl>
          </div>
        </section>

        <section className="landing-ink">
          <div className="landing-wide landing-code">
            <div>
              <h2>Read every line.</h2>
              <p className="landing-lead">LedgerAI is free, and the code is public. See how the encryption works, how a sum is made, or what still has to be done.</p>
              <a className="landing-button" href={CODE}>Open the code on GitHub</a>
            </div>
            <dl>
              <dt>Built by</dt>
              {BUILDERS.map(([name, account]) => <dd key={account}><a href={`https://github.com/${account}`}>{name}</a></dd>)}
              <dt>Built with</dt><dd>React, Express, Supabase and MongoDB</dd>
              <dt>Checked by</dt><dd>More than 600 automatic tests on every change</dd>
            </dl>
          </div>
        </section>

        <section className="landing-end">
          <div className="landing-wide">
            <h2>Start with this week’s meetings.</h2>
            <Start />
            <p className="landing-small">Sign in with Google, GitHub or an email address.</p>
          </div>
        </section>
      </main>
      <footer>
        <div className="landing-wide">
          <span>© 2026 LedgerAI</span>
          <Link to="/apply">Apply with a code</Link><a href={CODE}>Code</a><Link to="/privacy">Privacy</Link><Link to="/terms">Terms</Link>
        </div>
      </footer>
    </div>
  );
}
