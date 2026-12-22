import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

/**
 * A pop-up window over the page. The browser's <dialog> keeps the Tab key
 * inside, closes on Escape and hides the page behind from screen readers.
 * `className` styles the backdrop, as the old overlay <div>s did.
 */
export default function Modal({ className = 'modal-overlay', label, onClose, closeOnBackdrop = false, children }) {
  const ref = useRef(null);

  useEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement;
    dialog.showModal();
    dialog.querySelector('[data-autofocus]')?.focus();
    return () => {
      dialog.close();
      opener?.focus?.();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className={`modal-root ${className}`}
      aria-label={label}
      onCancel={(event) => {
        if (event.target !== ref.current) return; // a file picker inside was cancelled
        event.preventDefault(); // React removes it, so the two cannot disagree
        onClose();
      }}
      onMouseDown={(event) => { if (closeOnBackdrop && event.target === ref.current) onClose(); }}
    >
      {children}
    </dialog>
  );
}

export function CloseButton({ onClick, size = 18, className = '', ...rest }) {
  return (
    <button type="button" aria-label="Close" className={`plain-button modal-x ${className}`} onClick={onClick} {...rest}>
      <X size={size} />
    </button>
  );
}
