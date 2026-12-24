import { useRef } from 'react';
import './email.css';

/** One email as the person gets it. The frame runs no scripts and opens no links. */
export default function EmailFrame({ email }) {
  const frame = useRef(null);
  const fit = () => {
    const page = frame.current?.contentDocument?.documentElement;
    if (page) frame.current.style.height = `${Math.min(page.scrollHeight, 460)}px`;
  };
  return (
    <article className="em-mail" data-density="comfortable" aria-label={`Email to ${email.to}`}>
      <div className="em-mail-head">
        <strong>{email.subject || '(no subject)'}</strong>
        <span>To {email.to}</span>
        <span>From {email.from}</span>
      </div>
      <iframe
        ref={frame} title={`Text of the email to ${email.to}`} sandbox="allow-same-origin" onLoad={fit}
        srcDoc={`<!doctype html><html lang="en"><head><title>Email</title><style>html{overflow-wrap:anywhere}body{margin:16px}img{max-width:100%}a{pointer-events:none}</style></head><body>${email.html}</body></html>`}
      />
    </article>
  );
}
