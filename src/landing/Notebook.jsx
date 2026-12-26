import { useEffect, useRef, useState } from 'react';
import useStory, { useSeen, wantsCalm } from './useStory.js';

// The same as in landing.css: here the notebook stays on the screen and its pages turn.
const TURNING = '(min-width: 1000px) and (min-height: 620px) and (prefers-reduced-motion: no-preference)';
const DWELL = 0.7; // how long a spread stays, and how long turning a page takes, in window heights
const TURN = 0.55;
const COUNT = 3;
const LENGTH = COUNT * DWELL + (COUNT - 1) * TURN;

const clamp = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => x * x * (3 - 2 * x);

function Book({ left, right, over }) {
  return (
    <div className="landing-book">
      <div className="landing-page landing-page-left">{left}</div>
      <div className="landing-page landing-page-right">{right}</div>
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
    <Book
      left={(
        <>
          <h3>Weekly planning</h3>
          <p className="landing-quiet">Every Thursday, 1 hour</p>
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
            <tr className="landing-fresh"><th scope="row">Weekly planning, 1 h × {people}</th><td key={people}>{people} h</td></tr>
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
    <Book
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
          <svg className="landing-cursor" viewBox="0 0 20 24" aria-hidden="true"><path d="M1 1v19l5-4.6 3.4 7.4 3.5-1.6L9.6 14H17z" /></svg>
        </div>
      )}
    />
  );
}

const STAGES = ['New', 'Screening', 'Interview', 'Offer', 'Hired'];
const NOTES = ['Applied today', 'You read the answers', 'Video room for Tuesday, 10:00', 'Email sent', 'Welcome, Ada'];
const HIRING = [500, 1000, 1000, 1300, 700, 1300, 1300, 1600, 1300, 3800];
function Hiring({ playing }) {
  const { step, go } = useStory(HIRING, playing);
  const stage = step - 5;
  return (
    <Book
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

function Spread({ index, turning, active, sectionSeen, onFocus, Scene, title, text }) {
  const place = useRef(null);
  const seen = useSeen(place);
  return (
    <article className="landing-spread" ref={place} onFocus={() => onFocus(index)}>
      <div className="landing-words"><h2>{title[0]}<em>{title[1]}</em></h2><p className="landing-lead">{text}</p></div>
      <Scene playing={turning ? sectionSeen && active === index : seen} />
    </article>
  );
}

/** One notebook, three double pages. On a large screen it stays in its place and the pages turn while you scroll. */
export default function Notebook() {
  const place = useRef(null);
  const stage = useRef(null);
  const sectionSeen = useSeen(stage, { threshold: 0.6 });
  const [turning, setTurning] = useState(false);
  const [active, setActive] = useState(0);

  useEffect(() => {
    const query = matchMedia(TURNING);
    const check = () => setTurning(query.matches && !wantsCalm());
    check();
    query.addEventListener('change', check);
    return () => query.removeEventListener('change', check);
  }, []);

  useEffect(() => {
    if (!turning) return undefined;
    const spreads = [...stage.current.querySelectorAll('article')];
    let frame = 0;
    const lay = () => {
      frame = 0;
      const scrolled = Math.min(LENGTH, Math.max(0, -place.current.getBoundingClientRect().top / window.innerHeight));
      const n = Math.min(COUNT - 1, Math.floor(scrolled / (DWELL + TURN)));
      const x = n + smooth(clamp((scrolled - n * (DWELL + TURN) - DWELL) / TURN)); // 1.5: between the second and the third spread
      spreads.forEach((spread, i) => {
        const d = Math.min(n === COUNT - 1 ? COUNT - 1 : x, COUNT - 1) - i;
        const set = (name, value) => spread.style.setProperty(name, value);
        set('--left', `${d < 0 ? Math.min(90, -d * 180) : 0}deg`);
        set('--right', `${d > 0 ? Math.max(-90, -d * 180) : 0}deg`);
        set('--left-seen', d > -0.5 && d < 1 ? 1 : 0);
        set('--right-seen', d > -1 && d < 0.5 ? 1 : 0);
        set('--words', clamp(1 - Math.abs(d) * 4).toFixed(3));
        set('--shift', `${(-d * 40).toFixed(1)}px`);
        spread.style.zIndex = Math.abs(d) < 0.5 ? 2 : 1;
        spread.dataset.away = Math.abs(d) >= 0.25 ? 'true' : 'false';
      });
      setActive(Math.round(x));
    };
    const ask = () => { frame ||= requestAnimationFrame(lay); };
    lay();
    window.addEventListener('scroll', ask, { passive: true });
    window.addEventListener('resize', ask);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', ask); window.removeEventListener('resize', ask);
      spreads.forEach((spread) => { spread.removeAttribute('style'); delete spread.dataset.away; });
    };
  }, [turning]);

  // Somebody who comes here with the Tab key sees the spread they are on.
  const show = (index) => {
    if (!turning || stage.current.querySelectorAll('article')[index].dataset.away !== 'true') return;
    const top = place.current.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: top + (index * (DWELL + TURN) + DWELL / 2) * window.innerHeight, behavior: 'instant' });
  };

  return (
    <section className="landing-note" ref={place}>
      <div className="landing-note-stage" ref={stage}>
        <div className="landing-spread landing-cover" aria-hidden="true"><div className="landing-words" /><div className="landing-book" /></div>
        {SPREADS.map((spread, i) => <Spread key={spread.text} {...spread} index={i} turning={turning} active={active} sectionSeen={sectionSeen} onFocus={show} />)}
      </div>
    </section>
  );
}
