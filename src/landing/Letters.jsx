import { useRef, useState } from 'react';
import useStory, { useSeen } from './useStory.js';

const GUESTS = [['Noor', 'Tuesday'], ['Ada', 'Monday'], ['Leo', 'Friday']];
const BEATS = [1000, 900, 1900, 1000, 1950, 2200]; // one letter, three, each with a name, the stamp, away, and home

/** One letter becomes three, each gets its name, and they fly as paper planes into LedgerAI, where all of it is kept. */
export default function Letters() {
  const place = useRef(null);
  const { step, go } = useStory(BEATS, useSeen(place));
  const [name, setName] = useState('');
  // The page from the build shows the letters, not the empty desk after they have left.
  const [touched, setTouched] = useState(false);
  const shown = !touched && step === BEATS.length - 1 ? 'rest' : step;
  if (!touched && step === 0) setTouched(true);
  const filled = shown === 'rest' || step >= 2;
  return (
    <section className="landing-letters" ref={place}>
      <div className="landing-wide">
        <div className="landing-words">
          <h2>One message, <em>made personal.</em></h2>
          <p className="landing-lead">Write it once. Your own list fills in the names, and it leaves at the time you choose.</p>
          <label className="landing-try">Try a name
            <input type="text" value={name} maxLength={14} placeholder="Noor" autoComplete="off" onChange={(e) => { setName(e.target.value); setTouched(true); go(3); }} />
          </label>
        </div>
        <div className="landing-desk" data-step={shown}>
          {GUESTS.map(([guest, day], i) => (
            <div className="landing-flight" key={guest} style={{ '--i': i - 1 }}>
              <div className="landing-letter">
                <p><b>Hello <mark key={`${filled}`}>{filled ? (i === 0 && name.trim()) || guest : '{{name}}'}</mark>,</b></p>
                <p>we liked your work. Would <mark key={`${filled} day`}>{filled ? day : '{{day}}'}</mark> suit you for a first talk?</p>
                <i /><i />
                <span className="landing-stamp" aria-hidden="true">Mon<br />9:00</span>
              </div>
            </div>
          ))}
          <div className="landing-home" aria-hidden="true">
            <img src="/logo.webp" alt="" width="112" height="112" />
            <span>Sent, and kept in one place.</span>
          </div>
          <div className="landing-sky" aria-hidden="true">
            {GUESTS.map(([guest], i) => <svg key={guest} className="landing-plane" style={{ '--i': i - 1 }} viewBox="0 0 120 80"><path className="landing-plane-far" d="M118 4 40 50 52 76z" /><path d="M118 4 2 34l38 16z" /><path className="landing-plane-near" d="M118 4 40 50l12 26 8-18 26 12z" /></svg>)}
          </div>
        </div>
      </div>
    </section>
  );
}
