import { useEffect, useRef, useState } from 'react';

const EXAMPLE = 'I led the checkout redesign and I am looking for a smaller team. Please keep this between us.';

/** A box to type in, and what the server would get for it. Nothing is sent. The encryption is the one of the real applications. */
export default function SealedText() {
  const place = useRef(null);
  const [text, setText] = useState(EXAMPLE);
  const [sealed, setSealed] = useState(null);
  const [near, setNear] = useState(false);
  const tools = useRef(null);

  // Making a key takes a phone a moment, so only for people who get here.
  useEffect(() => {
    const watch = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { setNear(true); watch.disconnect(); } }, { rootMargin: '400px' });
    watch.observe(place.current);
    return () => watch.disconnect();
  }, []);

  useEffect(() => {
    if (!near) return undefined;
    let current = true;
    const seal = async () => {
      tools.current ??= import('../utils/portalCrypto.js').then(async (all) => ({ ...all, key: (await all.generateRecruiterKeys()).publicJwk }));
      const { encryptForRecruiter, key } = await tools.current;
      const { ciphertext } = await encryptForRecruiter(key, { answer: text });
      if (current) setSealed(ciphertext);
    };
    seal().catch(() => { tools.current = null; if (current) setSealed(''); });
    return () => { current = false; };
  }, [near, text]);

  return (
    <>
      <p className="landing-lead">Type something. This is what our server would get.</p>
      <div className="landing-sealed" ref={place}>
        <div>
          <label htmlFor="landing-answer">On the candidate’s device</label>
          <textarea id="landing-answer" value={text} maxLength={280} onChange={(e) => setText(e.target.value)} />
        </div>
        <div>
          <strong>On our server</strong>
          {sealed ? <><span className="ui-hidden">Text that nobody can read without the key.</span><p aria-hidden="true">{sealed}</p></>
            : <p>{sealed === null ? 'Making a key…' : 'This browser cannot encrypt here, so it could not send a private application either.'}</p>}
        </div>
      </div>
      <p className="landing-small">This is only a demonstration. What you type here is not sent anywhere.</p>
    </>
  );
}
