import { useEffect, useRef } from 'react';
import { Link, useLocation, useNavigationType } from 'react-router-dom';
import { wakeServer } from '../utils/server.js';
import Hourglass from './Hourglass.jsx';
import Letters from './Letters.jsx';
import Tablet from './Tablet.jsx';
import keepPlace from './keepPlace.js';
import Opening from './Opening.jsx';
import Sealed from './Sealed.jsx';
import { GitHub, Google } from '../ui/Brand.jsx';
import './landing.css';

const CODE = 'https://github.com/Leddger-AI/LedgerAI';

// Their GitHub pictures, kept here so that a visitor's browser does not have to ask GitHub for them.
const BUILDERS = [
  ['Lakshya Chitkul', 'ChitkulLakshya', 'Full-stack developer'],
  ['Eeshitha Gone', 'eesha264', 'UI/UX designer'],
  ['Thanmayee Reddy Kotha', 'thanmayeereddykotha', 'Front-end developer'],
  ['Prabhakar Aditya', 'Prabhakar-aditya', 'Quality and testing'],
  ['Prakash', 'prakash76b', 'Brand and motion designer'],
  ['V Sai Karthik', 'saikarthik1314', 'Researcher'],
  ['Manasa', 'manasavadd', 'Researcher'],
];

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
  useEffect(wakeServer, []);

  const page = useRef(null);
  useEffect(() => keepPlace(page.current), []);

  return (
    <div className="landing" ref={page}>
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
        <Opening>
          {/* Three lines, from the left over the middle to the right, that sink into each other. */}
          <h1 className="landing-title">
            <span><i data-font="serif">One</i> <b>ledger</b></span>{' '}
            <span><i data-font="hand">for your</i> <i data-font="plain">team’s</i></span>{' '}
            <span><em data-font="serif">time</em> <i data-font="hand">and</i> <b>hiring.</b></span>
          </h1>
          <p className="landing-lead">LedgerAI adds up what your meetings really take, follows every candidate from first form to hired, and sends the emails in between.</p>
          <div className="landing-actions"><Start /><a className="landing-link" href={CODE}>Read the code</a></div>
          <p className="landing-free">Free to use. The code is public.</p>
        </Opening>
        <Tablet />
        <Letters />
        <Hourglass />
        <Sealed />

        <section className="landing-ink">
          <div className="landing-wide">
            <h2>Built by us.</h2>
            <ul className="landing-faces">
              {BUILDERS.map(([name, account, role]) => (
                <li key={account}>
                  <a href={`https://github.com/${account}`}><img src={`/landing/people/${account}.webp`} alt="" width="200" height="200" loading="lazy" /><strong>{name}</strong></a>
                  <span>{role}</span>
                </li>
              ))}
            </ul>
            <p className="landing-lead">LedgerAI is free, and the code is public: <a href={CODE}>read every line on <span className="ui-named landing-pale"><GitHub size={20} />GitHub</span></a>.</p>
          </div>
        </section>

        <section className="landing-end">
          <div className="landing-wide">
            <h2>Start with this week’s meetings.</h2>
            <Start />
            <p className="landing-small">Sign in with <span className="ui-named"><Google size={16} />Google</span>, <span className="ui-named"><GitHub size={16} />GitHub</span> or an email address.</p>
          </div>
        </section>
      </main>
      <footer>
        <div className="landing-wide">
          <span>© 2026 LedgerAI. All names and numbers in the pictures are examples.</span>
          <Link to="/apply">Apply with a code</Link><a href={CODE}>Code</a><Link to="/privacy">Privacy</Link><Link to="/terms">Terms</Link>
        </div>
      </footer>
    </div>
  );
}
