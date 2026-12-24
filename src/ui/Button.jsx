import { Link } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import './ui.css';

/**
 * kind: primary (one per screen), secondary, quiet, danger.
 * `to` makes it a link, `href` a link to another site in a new tab. `iconOnly` hides the words but keeps them for screen
 * readers and as a tooltip. While `busy` it ignores clicks and keeps focus.
 */
export default function Button({ kind = 'secondary', icon: Icon, iconOnly = false, busy = false, to, children, label, href, className = '', onClick, ...rest }) {
  const Shown = busy ? Loader2 : Icon;
  const props = {
    ...rest,
    className: `ui-btn ui-btn-${kind} ${iconOnly ? 'ui-btn-icon' : ''} ${className}`.trim(),
    ...(label && { 'aria-label': label, title: label }),
  };
  const inside = (
    <>
      {Shown && <Shown size={16} aria-hidden="true" className={busy ? 'ui-spin' : undefined} />}
      {!iconOnly && <span>{children}</span>}
    </>
  );
  if (to) return <Link {...props} to={to} onClick={onClick}>{inside}</Link>;
  if (href) return <a {...props} href={href} target="_blank" rel="noopener noreferrer" onClick={onClick}>{inside}</a>;
  return (
    <button
      type="button"
      {...props}
      aria-busy={busy || undefined}
      aria-disabled={busy || undefined}
      onClick={(e) => { if (busy) e.preventDefault(); else onClick?.(e); }}
    >
      {inside}
    </button>
  );
}
