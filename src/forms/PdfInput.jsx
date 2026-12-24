import { useEffect, useRef, useState } from 'react';
import { TriangleAlert } from 'lucide-react';
import { pdfProblem, sizeText } from './pdf.js';

/** Chooses one PDF. onChange gets the checked File, or undefined when there is none. */
export default function PdfInput({ id, value, error, describedBy, required, onChange }) {
  const input = useRef(null);
  const [problem, setProblem] = useState(null);
  const latest = useRef(null);
  // "Start again" and "Remove" empty the browser's own field too.
  useEffect(() => { if (!value && !problem && input.current) input.current.value = ''; }, [value, problem]);

  const choose = async (file) => {
    latest.current = file;
    if (!file) return; // the person closed the file window: what was chosen before stays
    const found = await pdfProblem(file);
    if (latest.current !== file) return; // another file was chosen meanwhile
    setProblem(found || null);
    onChange(found ? undefined : file);
  };
  const shown = problem || error;
  return (
    <>
      {shown && <p id={`${id}-error`} className="form-error" role={problem ? 'alert' : undefined}><TriangleAlert size={16} aria-hidden="true" />{shown}</p>}
      <input
        ref={input} id={id} type="file" accept=".pdf,application/pdf" className="form-input form-file" required={required}
        aria-describedby={[describedBy, shown && `${id}-error`].filter(Boolean).join(' ') || undefined} aria-invalid={shown ? true : undefined}
        onChange={(e) => choose(e.target.files[0])}
      />
      {value && (
        <p className="form-help form-chosen" role="status">
          <span>{value.name}, {sizeText(value.size)}</span>
          <button type="button" className="form-clear" onClick={() => { latest.current = null; onChange(undefined); input.current.focus(); }}>Remove</button>
        </p>
      )}
    </>
  );
}
