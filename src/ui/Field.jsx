import { useId } from 'react';
import './ui.css';

function Labelled({ label, hideLabel, hint, error, className = '', children }) {
  const id = useId();
  const note = error || hint;
  return (
    <div className={`ui-field ${className}`.trim()}>
      <label htmlFor={id} className={hideLabel ? 'ui-hidden' : 'ui-label'}>{label}</label>
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': note ? `${id}-note` : undefined })}
      {note && <p id={`${id}-note`} className={error ? 'ui-note ui-note-bad' : 'ui-note'}>{error || hint}</p>}
    </div>
  );
}

/** A text input, or a longer one with `multiline`. Every field has a label. */
export function Field({ label, hideLabel, hint, error, icon: Icon, multiline = false, className, ...rest }) {
  const Tag = multiline ? 'textarea' : 'input';
  return (
    <Labelled {...{ label, hideLabel, hint, error, className }}>
      {(ids) => (
        <span className="ui-input-wrap">
          {Icon && <Icon size={16} aria-hidden="true" className="ui-input-icon" />}
          <Tag {...rest} {...ids} className={`ui-input ${Icon ? 'ui-input-with-icon' : ''}`.trim()} />
        </span>
      )}
    </Labelled>
  );
}

/** options: [{ value, label }] */
export function Select({ label, hideLabel, hint, error, options, className, ...rest }) {
  return (
    <Labelled {...{ label, hideLabel, hint, error, className }}>
      {(ids) => (
        <select {...rest} {...ids} className="ui-input ui-select">
          {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      )}
    </Labelled>
  );
}

/** Takes effect at once, without a save button. onChange gets the new value. */
export function Switch({ label, hint, checked, onChange, disabled }) {
  const id = useId();
  return (
    <div className="ui-switch-row">
      <div>
        <span id={id} className="ui-label">{label}</span>
        {hint && <p id={`${id}-note`} className="ui-note">{hint}</p>}
      </div>
      <button
        type="button" role="switch" aria-checked={!!checked} aria-labelledby={id}
        aria-describedby={hint ? `${id}-note` : undefined}
        disabled={disabled} className="ui-switch" onClick={() => onChange(!checked)}
      >
        <span className="ui-switch-thumb" />
      </button>
    </div>
  );
}
