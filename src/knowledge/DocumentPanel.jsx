import { useEffect, useRef } from 'react';
import { Button, SidePanel, Skeleton } from '../ui';
import { useApi } from '../utils/useApi.js';

/** The text of a document. With a `quote` it opens at that passage. */
export default function DocumentPanel({ id, name, quote, onClose }) {
  const { data, failed, reload } = useApi(`/kb/documents/${encodeURIComponent(id)}`);
  const here = useRef(null);
  useEffect(() => {
    if (!data || !here.current) return;
    here.current.scrollIntoView({ block: 'center' });
    here.current.focus({ preventScroll: true });
  }, [data]);
  const text = data?.document.text || '';
  const at = quote ? text.indexOf(quote) : -1;
  return (
    <SidePanel title={name} onClose={onClose}>
      {failed && !data ? <p role="alert" className="ui-note ui-note-bad">{failed} <Button onClick={reload}>Try again</Button></p>
        : !data ? <Skeleton label="Opening the document" lines={5} />
          : at < 0 ? <p className="kb-text">{text}</p> : (
            <p className="kb-text">{text.slice(0, at)}<span ref={here} tabIndex={-1} className="kb-here">{quote}</span>{text.slice(at + quote.length)}</p>
          )}
    </SidePanel>
  );
}
