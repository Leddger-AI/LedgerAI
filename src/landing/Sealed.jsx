import { useEffect, useRef, useState } from 'react';
import useStory, { useSeen, wantsCalm } from './useStory.js';

const EXAMPLE = 'I led the checkout redesign and I am looking for a smaller team. Please keep this between us.';
const STEPS = [
  { name: 'The candidate writes', where: 'In the candidate’s browser' },
  { name: 'The browser locks it', where: 'In the candidate’s browser' },
  { name: 'It arrives, sealed', where: 'On our server' },
  { name: 'We open it', where: 'On our server' },
  { name: 'The recruiter opens it', where: 'In the recruiter’s browser' },
];
const BEATS = [2600, 3000, 2800, 5200, 5200];
const FITS = 190; // letters on the sheet

const SIGNS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz0123456789+/';
const anySign = () => SIGNS[Math.floor(Math.random() * SIGNS.length)];

/** Text that turns into other text from left to right, sign by sign. */
function Changing({ text }) {
  const [shown, setShown] = useState(text);
  const now = useRef(text);
  useEffect(() => {
    if (now.current === text) return undefined;
    const from = now.current;
    const began = performance.now();
    const time = wantsCalm() ? 1 : 1300;
    let frame;
    const tick = (t) => {
      const part = Math.min(1, Math.max(0, t - began) / time);
      const done = Math.floor(part * text.length);
      const rest = Math.max(text.length, from.length) - done;
      now.current = part === 1 ? text : text.slice(0, done) + Array.from({ length: Math.min(8, rest) }, anySign).join('') + from.slice(done + 8);
      setShown(now.current);
      if (part < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [text]);
  return shown;
}

/**
 * A letter that is locked, sent, opened by us and opened by the recruiter. All of it
 * really happens in this browser, with the code that locks the real applications.
 */
export default function Sealed() {
  const place = useRef(null);
  const tools = useRef(null);
  const near = useSeen(place, { threshold: 0, rootMargin: '400px' });
  const seen = useSeen(place, { threshold: 0.3 });
  const [text, setText] = useState(EXAMPLE);
  const [sealed, setSealed] = useState(null); // { cipher, plain } or false when this browser cannot
  const { step, go } = useStory(BEATS, seen && Boolean(sealed));

  // Making a key takes a phone a moment, so only for people who get here.
  useEffect(() => {
    if (!near) return undefined;
    let current = true;
    const seal = async () => {
      tools.current ??= import('../utils/portalCrypto.js').then(async (all) => ({ ...all, keys: await all.generateRecruiterKeys() }));
      const { encryptForRecruiter, openAnswers, keys } = await tools.current;
      const box = await encryptForRecruiter(keys.publicJwk, { answer: text });
      const { answer } = await openAnswers(keys.privateJwk, box);
      if (current) setSealed({ cipher: box.ciphertext, plain: answer });
    };
    seal().catch(() => { tools.current = null; if (current) setSealed(false); });
    return () => { current = false; };
  }, [near, text]);

  const readable = step === 0 || step === 4 || !sealed;
  const letter = readable ? (step === 4 && sealed ? sealed.plain : text) : sealed.cipher.slice(0, FITS);
  return (
    <section className="landing-private" id="security" ref={place}>
      <div className="landing-wide">
        <div className="landing-vault">
          <div className="landing-vault-side">
            <div className="landing-words">
              <h2>Private applications. <em>Not even we can read them.</em></h2>
              <p className="landing-lead">Write something and watch what happens to it. This is the real encryption, working in your browser right now.</p>
            </div>
            <label htmlFor="landing-answer">Your message</label>
            <textarea id="landing-answer" value={text} maxLength={140} onFocus={() => go(0)} onChange={(e) => { setText(e.target.value); go(0); }} />
            {sealed === false && <p>This browser cannot encrypt here, so it could not send a private application either.</p>}
            <ol>
              {STEPS.map(({ name }, i) => (
                <li key={name}><button type="button" disabled={!sealed} aria-pressed={i === step} onClick={() => go(i)}><b aria-hidden="true">{i + 1}</b>{name}</button></li>
              ))}
            </ol>
          </div>
          <div className="landing-mail" data-step={step}>
            <p className="landing-where"><span key={STEPS[step].where}>{STEPS[step].where}</span></p>
            <div className="landing-envelope">
              <i className="landing-env-back" />
              <div className="landing-secret" data-readable={readable || undefined}>
                {!readable && <span className="ui-hidden">Text that nobody can read without the key.</span>}
                <p aria-hidden={!readable || undefined}><Changing text={letter} /></p>
              </div>
              <i className="landing-env-front" />
              <i className="landing-env-flap" />
              <svg className="landing-wax" viewBox="0 0 80 80" aria-hidden="true"><path d="M40 3c7 0 10 5 16 7s12 3 15 9 1 11 3 17 5 10 2 16-9 7-13 12-6 11-13 12-10-3-16-3-11 2-17-2-6-10-9-15-7-9-6-16 6-9 8-15 2-12 8-16S33 3 40 3z" /><circle cx="40" cy="40" r="23" /><path className="landing-wax-lock" d="M33 37v-5a7 7 0 0 1 14 0v5M30 37h20v15H30z" /></svg>
              <svg className="landing-key" viewBox="0 0 120 50" aria-hidden="true"><path fillRule="evenodd" d="M25 3a22 22 0 1 0 20.5 30H74v11h11V33h9v9h11V33h11V18H45.500A22 22 0 0 0 25 3zm0 14a8 8 0 1 1 0 16 8 8 0 0 1 0-16z" /></svg>
            </div>
            <p className="landing-verdict" data-kind={step === 4 ? 'good' : step === 3 ? 'none' : undefined}>
              {['Still a normal message.', 'Locked before it leaves.', 'This is all we ever get.', 'We opened it. We still can’t read it.', 'Only the recruiter’s key opens it.'][step]}
            </p>
          </div>
        </div>
        <p className="landing-small">Nothing you write here is sent anywhere. This is for private links only: the owner of an ordinary form can read its answers. The key is a file that only the recruiter has. If it is lost, nobody can open the applications.</p>
      </div>
    </section>
  );
}
