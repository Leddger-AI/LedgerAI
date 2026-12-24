import { useId, useLayoutEffect, useRef } from 'react';
import { X } from 'lucide-react';
import Button from './Button.jsx';
import ToastHost from './ToastHost.jsx';
import './ui.css';

/**
 * Show it by rendering it; hide it by not rendering it. Built on the
 * browser's own <dialog>: it keeps focus inside, makes the page behind it
 * unreachable, and gives focus back when it goes. Escape, the X and a click
 * outside call onClose, except while `busy`. Mark the control that should be
 * focused first with data-autofocus (Cancel, when the action cannot be undone).
 */
export function Dialog({ title, onClose, busy = false, error, actions, children, className = '' }) {
  const ref = useRef(null);
  const pressedOutside = useRef(false);
  const id = useId();

  // A layout effect, because it is cleaned up while the element still exists:
  // close() is what returns focus to the control that opened the dialog.
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    dialog.querySelector('[data-autofocus]')?.focus();
    return () => dialog.close();
  }, []);

  const close = () => { if (!busy) onClose(); };
  return (
    <dialog
      ref={ref}
      className={`ui-dialog ${className}`.trim()}
      aria-labelledby={id}
      onKeyDown={(e) => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); close(); } }}
      // The Android back button. File inputs inside send this event too.
      onCancel={(e) => { if (e.target === ref.current) { e.preventDefault(); close(); } }}
      onPointerDown={(e) => { pressedOutside.current = e.target === ref.current; }}
      onClick={(e) => { if (e.target === ref.current && pressedOutside.current) close(); }}
    >
      <div className="ui-dialog-inside">
        <div className="ui-dialog-head">
          <h2 id={id} className="ui-dialog-title">{title}</h2>
          <Button kind="quiet" icon={X} iconOnly label="Close" onClick={close} />
        </div>
        <div className="ui-dialog-body">
          {children}
          {error && <p role="alert" className="ui-note ui-note-bad">{error}</p>}
        </div>
        {actions && <div className="ui-dialog-actions">{actions}</div>}
      </div>
      <ToastHost />
    </dialog>
  );
}

/** Details of one record, next to the list it came from. */
export function SidePanel(props) {
  return <Dialog {...props} className="ui-panel" />;
}
