import { TriangleAlert } from 'lucide-react';
import PdfInput from './PdfInput.jsx';

const INPUTS = { email: 'email', phone: 'tel', url: 'text', date: 'date' };
const complete = (q) => ({ email: 'email', phone: 'tel' }[q.type] || (q.id === 'fullName' ? 'name' : undefined));

/** One question of a form, or a heading, text or line between them. */
export default function Question({ q, value, error, onChange }) {
  if (q.type === 'heading') return <h2 className="canvas-heading">{q.label}</h2>;
  if (q.type === 'divider') return <hr className="canvas-divider" />;
  if (q.type === 'paragraph') return <p className="canvas-paragraph">{q.label}</p>;

  const help = q.help || (q.type === 'rating' ? `From 1 (low) to ${q.maxRating} (high)` : '');
  const notes = [help && `${q.id}-help`, error && `${q.id}-error`].filter(Boolean).join(' ') || undefined;
  const common = { id: q.id, 'aria-describedby': notes, 'aria-invalid': error ? true : undefined, required: q.required };
  const words = <>{q.label}{q.required && <span className="form-star" aria-hidden="true"> *</span>}</>;
  const helpText = help && <p id={`${q.id}-help`} className="form-help">{help}</p>;
  const errorText = error && <p id={`${q.id}-error`} className="form-error"><TriangleAlert size={16} aria-hidden="true" />{error}</p>;
  const className = `form-field ${q.half ? 'half' : 'full'}`;

  if (q.type === 'rating' || q.type === 'radio') {
    const options = q.type === 'radio' ? q.options : Array.from({ length: q.maxRating }, (_, i) => ({ label: String(i + 1), value: String(i + 1) }));
    return (
      <fieldset className={className} role="radiogroup" aria-labelledby={`${q.id}-label`} aria-describedby={notes} aria-required={q.required || undefined} aria-invalid={error ? true : undefined}>
        <legend id={`${q.id}-label`} className="form-label">{words}</legend>
        {helpText}{errorText}
        <div className={q.type === 'rating' ? 'form-rating' : 'form-options'}>
          {options.map((o, i) => (
            <label key={o.value} className="form-option">
              <input
                id={i ? `${q.id}-${i}` : q.id} required={q.required} type="radio" name={q.id} value={o.value} checked={value === o.value}
                onChange={() => onChange(o.value)}
              />
              <span>{o.label}</span>
            </label>
          ))}
        </div>
        {!q.required && value && <button type="button" className="form-clear" onClick={() => onChange('')}>Clear this answer</button>}
      </fieldset>
    );
  }
  if (q.type === 'checkbox') {
    return (
      <div className={className}>
        <label className="form-option">
          <input {...common} type="checkbox" checked={value === true} onChange={(e) => onChange(e.target.checked)} />
          <span>{words}</span>
        </label>
        {helpText}{errorText}
      </div>
    );
  }

  if (q.type === 'pdf') {
    return (
      <div className={className}>
        <label className="form-label" htmlFor={q.id}>{words}</label>
        {helpText}
        <PdfInput id={q.id} value={value} error={error} describedBy={help ? `${q.id}-help` : undefined} required={q.required} onChange={onChange} />
      </div>
    );
  }

  const text = { ...common, value: value ?? '', placeholder: q.placeholder, onChange: (e) => onChange(e.target.value) };
  let input = <input {...text} className="form-input" type={INPUTS[q.type] || 'text'} inputMode={q.type === 'url' ? 'url' : undefined} autoCapitalize={q.type === 'url' ? 'none' : undefined} autoComplete={complete(q)} />;
  if (q.type === 'textarea') input = <textarea {...text} className="form-textarea" rows={4} />;
  if (q.type === 'dropdown') {
    input = (
      <select {...text} className="form-input" placeholder={undefined}>
        <option value="">Choose…</option>
        {q.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    );
  }
  return (
    <div className={className}>
      <label className="form-label" htmlFor={q.id}>{words}</label>
      {helpText}{errorText}{input}
    </div>
  );
}
