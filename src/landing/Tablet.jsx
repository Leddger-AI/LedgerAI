import { useEffect, useRef, useState } from 'react';
import useStory, { useSeen, wantsCalm } from './useStory.js';

// The same as in landing.css: here the tablet stays in place and its screens slide past.
// The space decides, not the kind of device. The same words stand in landing.css.
// Wide and high enough: the tablet on its side, with two panes.
const TURNING = '(orientation: landscape) and (min-width: 1000px) and (min-height: 600px)';
// Upright, or wide but low: one pane at a time.
const FLIPPING = '(orientation: portrait) and (min-height: 540px), (orientation: landscape) and (min-height: 300px)';
// How long a screen stays, and how long sliding takes, in window heights. The heights in landing.css follow from these.
const MODES = { turn: { dwell: 0.7, turn: 0.55, count: 3 }, flip: { dwell: 0.55, turn: 0.4, count: 6 } };
const lengthOf = ({ dwell, turn, count }) => count * dwell + (count - 1) * turn;

const clamp = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => x * x * (3 - 2 * x);

const TABS = ['Meetings', 'Projects', 'Hiring'];
/** The top of the screen: which part of LedgerAI is open. */
const Bar = ({ tab }) => (
  <div className="landing-bar" aria-hidden="true">
    <img src="/logo.webp" alt="" width="30" height="30" />
    {TABS.map((name, i) => <span key={name} data-on={i === tab || undefined}>{name}</span>)}
    <svg viewBox="0 0 46 14"><path d="M0 9h3v5H0zM5 6h3v8H5zM10 3h3v11h-3zM15 0h3v14h-3z" /><path d="M25 1h16a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H25a3 3 0 0 1-3-3V4a3 3 0 0 1 3-3zm0 2a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1V4a1 1 0 0 0-1-1zM25.5 4.5h11v5h-11z" fillRule="evenodd" /></svg>
  </div>
);

function Screen({ tab, left, right, over }) {
  return (
    <div className="landing-tablet">
      <Bar tab={tab} />
      <div className="landing-pane landing-pane-left">{left}</div>
      <div className="landing-pane landing-pane-right">{right}</div>
      <div className="landing-over">{over}</div>
    </div>
  );
}

const Person = () => <svg viewBox="0 0 20 26" aria-hidden="true"><circle cx="10" cy="6" r="5.4" /><path d="M0 26c0-8 4-12.4 10-12.4S20 18 20 26z" /></svg>;

const PEOPLE = [1000, 420, 420, 420, 420, 4200];
function Time({ playing }) {
  const { step, go } = useStory(PEOPLE, playing);
  const [chosen, setChosen] = useState(null);
  const people = chosen ?? step + 1;
  return (
    <Screen
      tab={0}
      left={(
        <>
          <h3>Weekly planning</h3>
          <p className="landing-quiet">Every Thursday, 1 hour</p>
          <p className="landing-alone" aria-hidden="true">1 h × {people} = <b key={people}>{people} h</b></p>
          <div className="landing-crowd" aria-hidden="true">{Array.from({ length: 12 }, (_, i) => <span key={i} data-in={i < people || undefined}><Person /></span>)}</div>
          <label className="landing-slider">People in the meeting: <strong>{people}</strong>
            <input type="range" min="1" max="12" value={people} onChange={(e) => { setChosen(Number(e.target.value)); go(PEOPLE.length - 1); }} />
          </label>
        </>
      )}
      right={(
        <table className="landing-rows">
          <caption>Thursday</caption>
          <thead className="ui-hidden"><tr><th scope="col">Meeting</th><th scope="col">Person-hours</th></tr></thead>
          <tbody>
            <tr><th scope="row">Design review</th><td>3 h</td></tr>
            <tr><th scope="row">Checkout workshop</th><td>6 h</td></tr>
            <tr className="landing-fresh"><th scope="row">Weekly planning, {`1\u00a0h\u00a0×\u00a0${people}`}</th><td key={people}>{people} h</td></tr>
          </tbody>
          <tfoot><tr><th scope="row">Together</th><td key={people}>{people + 9} h</td></tr></tfoot>
        </table>
      )}
    />
  );
}

const MEETINGS = [
  { name: 'Checkout workshop', text: '90 minutes, 4 people', hours: 6, project: 0, sure: 92 },
  { name: 'Login bug', text: '30 minutes, 4 people', hours: 2, project: 1, sure: 88 },
  { name: 'Interview with Ada', text: '1 hour, 3 people', hours: 3, project: 2, sure: 95 },
];
const PROJECTS = [['Shop', 21], ['App', 12], ['Hiring', 8]];
const FILING = [...MEETINGS.flatMap(() => [900, 1500, 420, 1100]), 2600]; // it comes, it waits, it is pressed, it flies
function Projects({ playing }) {
  const { step, go, release } = useStory(FILING, playing);
  const at = Math.floor(step / 4);
  const phase = ['in', 'ask', 'press', 'fly'][step % 4];
  const meeting = MEETINGS[at];
  const filed = at + (phase === 'fly' && meeting ? 1 : 0);
  return (
    <Screen
      tab={1}
      left={(
        <>
          <h3>Waiting for a project</h3>
          <ul className="landing-waiting">{MEETINGS.map(({ name, text }, i) => <li key={name} data-gone={i < filed || undefined} data-up={i === at || undefined}><strong>{name}</strong>{text}</li>)}</ul>
        </>
      )}
      right={(
        <>
          <h3>Projects</h3>
          <ul className="landing-projects">
            {PROJECTS.map(([name, hours], i) => {
              const sum = hours + MEETINGS.filter((m, k) => m.project === i && k < filed).reduce((all, m) => all + m.hours, 0);
              return <li key={name} data-project={i}><span>{name}</span><b key={sum}>{sum} h</b><i style={{ '--part': sum / 30 }} /></li>;
            })}
          </ul>
        </>
      )}
      over={meeting && (
        <div className="landing-slip landing-ask" key={meeting.name} data-phase={phase} data-to={meeting.project}>
          <strong>{meeting.name}</strong>
          <span>{meeting.text}</span>
          <em>{PROJECTS[meeting.project][0]}? {meeting.sure}% sure</em>
          <button type="button" onClick={() => { go(at * 4 + 3); release(); }}>Accept</button>
          <i className="landing-touch" />
        </div>
      )}
    />
  );
}

const STAGES = ['New', 'Screening', 'Interview', 'Offer', 'Hired'];
const NOTES = ['Applied today', 'You read the answers', 'Video room for Tuesday, 10:00', 'Email sent', 'Welcome, Ada'];
const HIRING = [500, 1000, 1000, 1300, 700, 1300, 1300, 1600, 1300, 3800];
const HALVES = [[0, 5], [5, 9]]; // the form with its answers sent, and the steps after that
function Hiring({ playing, side }) {
  const { step, go } = useStory(HIRING, playing, HALVES[side]);
  const stage = step - 5;
  return (
    <Screen
      tab={2}
      left={(
        <div className="landing-form" data-sent={step >= 5 || undefined}>
          <h3>Product designer</h3>
          <p className="landing-quiet">Your form, behind one link</p>
          <dl>
            {[['Your name', 'Ada Berger'], ['Your city', 'Hamburg'], ['Why us?', 'I like small teams.']].map(([name, value], i) => (
              <div key={name}><dt>{name}</dt><dd data-typed={step > i || undefined}><span>{value}</span></dd></div>
            ))}
          </dl>
          <span className="landing-send" data-pressed={step === 4 || undefined}>{step >= 5 ? 'Sent' : 'Send answers'}</span>
        </div>
      )}
      right={(
        <ol className="landing-stages" aria-label="Steps of an application">
          {STAGES.map((name, i) => <li key={name} data-done={i < stage || undefined}><button type="button" aria-pressed={i === stage} onClick={() => go(i + 5)}>{name}</button></li>)}
        </ol>
      )}
      over={(
        <div className="landing-slip landing-person" data-at={Math.max(stage, -1)} style={{ '--at': Math.max(stage, 0) }}>
          <div key={stage}>
            <strong>Ada Berger</strong>
            <span>{NOTES[Math.max(stage, 0)]}</span>
            {stage === 4 && <b className="landing-hired">Hired</b>}
          </div>
        </div>
      )}
    />
  );
}

const SPREADS = [
  { Scene: Time, title: ['A one-hour meeting with six people takes ', 'six hours.'], text: 'LedgerAI does this sum for every meeting in your calendar.' },
  { Scene: Projects, title: ['It suggests the project. ', 'You decide.'], text: 'Every meeting finds its place, and nothing is filed behind your back.' },
  { Scene: Hiring, title: ['From first form to ', 'hired.'], text: 'Forms, candidates and interviews, one step after the other.' },
];

function Spread({ index, mode, active, sectionSeen, onFocus, Scene, title, text }) {
  const place = useRef(null);
  const seen = useSeen(place);
  const side = mode === 'flip' ? active % 2 : undefined; // which of its two panes is there
  const mine = (mode === 'flip' ? Math.floor(active / 2) : active) === index;
  return (
    <article className="landing-spread" ref={place} onFocus={(e) => onFocus(index, e.target.closest('.landing-pane-right, .landing-person') ? 1 : 0)}>
      <div className="landing-words"><h2>{title[0]}<em>{title[1]}</em></h2><p className="landing-lead">{text}</p></div>
      <Scene playing={mode ? sectionSeen && mine : seen} side={side} />
    </article>
  );
}

const put = (spread, values) => Object.entries(values).forEach(([name, value]) => spread.style.setProperty(name, value));

/** x = 1.5 is between the second and the third screen. Each one stands beside the one before it. */
function layTurn(spreads, x) {
  spreads.forEach((spread, i) => {
    const d = x - i;
    const away = `${(-d * 100).toFixed(2)}cqw`;
    put(spread, { '--left': away, '--right': away, '--words': clamp(1 - Math.abs(d) * 4).toFixed(3), '--shift': `${(-d * 40).toFixed(1)}px` });
    spread.dataset.away = Math.abs(d) >= 0.25 ? 'true' : 'false';
  });
}

/** The same with one pane at a time: x = 1.5 is between the second and the third pane. */
function layFlip(spreads, x) {
  spreads.forEach((spread, i) => {
    const far = Math.max(0, i * 2 - x, x - i * 2 - 1); // 0 while one of its two panes is there
    put(spread, {
      '--left': `${((i * 2 - x) * 100).toFixed(2)}cqw`, '--right': `${((i * 2 + 1 - x) * 100).toFixed(2)}cqw`,
      '--words': clamp(1 - far * 4).toFixed(3), '--shift': `${(Math.sign(i * 2 + 0.5 - x) * far * 30).toFixed(1)}px`,
    });
    spread.dataset.away = far >= 0.25 ? 'true' : 'false';
    spread.dataset.top = x < i * 2 + 0.5 ? 'left' : 'right';
  });
}

/** One tablet. While you scroll it stands up, stays, and shows one part of LedgerAI after the other. */
export default function Tablet() {
  const place = useRef(null);
  const stage = useRef(null);
  const sectionSeen = useSeen(stage, { threshold: 0.6 });
  const [mode, setMode] = useState(null); // 'turn', 'flip', or null: the scenes simply follow each other
  const [active, setActive] = useState(0);

  useEffect(() => {
    const [turn, flip] = [matchMedia(TURNING), matchMedia(FLIPPING)];
    const check = () => setMode(wantsCalm() ? null : turn.matches ? 'turn' : flip.matches ? 'flip' : null);
    check();
    [turn, flip].forEach((query) => query.addEventListener('change', check));
    return () => [turn, flip].forEach((query) => query.removeEventListener('change', check));
  }, []);

  useEffect(() => {
    if (!mode) return undefined;
    const { dwell, turn, count } = MODES[mode];
    const spreads = [...stage.current.querySelectorAll('article')];
    let frame = 0;
    const lay = () => {
      frame = 0;
      if (!stage.current) return; // the visitor has just gone to another page
      const way = place.current.offsetHeight - stage.current.offsetHeight; // not the window: a phone's changes while scrolling
      const { top } = place.current.getBoundingClientRect();
      stage.current.style.setProperty('--tilt', smooth(clamp(top / stage.current.offsetHeight)).toFixed(3)); // it lies down until it is here
      const scrolled = clamp(-top / way) * lengthOf(MODES[mode]);
      const n = Math.min(count - 1, Math.floor(scrolled / (dwell + turn)));
      const x = n === count - 1 ? n : n + smooth(clamp((scrolled - n * (dwell + turn) - dwell) / turn));
      (mode === 'flip' ? layFlip : layTurn)(spreads, x);
      setActive(Math.round(x));
    };
    const ask = () => { frame ||= requestAnimationFrame(lay); };
    lay();
    window.addEventListener('scroll', ask, { passive: true });
    window.addEventListener('resize', ask);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', ask); window.removeEventListener('resize', ask);
      spreads.forEach((spread) => { spread.removeAttribute('style'); delete spread.dataset.away; delete spread.dataset.top; });
    };
  }, [mode]);

  // Somebody who comes here with the Tab key sees the screen they are on.
  const show = (index, side) => {
    if (!mode) return;
    const spread = stage.current.querySelectorAll('article')[index];
    if (spread.dataset.away === 'false' && (mode === 'turn' || spread.dataset.top === (side ? 'right' : 'left'))) return;
    const { dwell, turn } = MODES[mode];
    const page = mode === 'flip' ? index * 2 + side : index;
    const way = place.current.offsetHeight - stage.current.offsetHeight;
    const top = place.current.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: top + ((page * (dwell + turn) + dwell / 2) / lengthOf(MODES[mode])) * way, behavior: 'instant' });
  };

  return (
    <section className="landing-demo" ref={place} data-mode={mode}>
      <div className="landing-demo-stage" ref={stage}>
        <div className="landing-spread landing-cover" aria-hidden="true"><div className="landing-words" /><div className="landing-tablet"><Bar tab={mode === 'flip' ? Math.floor(active / 2) : active} /></div></div>
        {SPREADS.map((spread, i) => <Spread key={spread.text} {...spread} index={i} mode={mode} active={active} sectionSeen={sectionSeen} onFocus={show} />)}
      </div>
    </section>
  );
}
