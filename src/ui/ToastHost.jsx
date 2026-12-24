import { useEffect, useId, useState, useSyncExternalStore } from 'react';
import { X } from 'lucide-react';
import Button from './Button.jsx';
import { addPlace, current, dismiss, subscribe, topPlace } from './toast.js';
import './ui.css';

function Toast({ id, text, tone, undo }) {
  const [held, setHeld] = useState(false);
  // Errors stay. An offer to undo stays longer. Nothing goes away while it is
  // being read with the pointer or the keyboard on it.
  const stay = tone === 'bad' ? null : undo ? 10_000 : 6_000;
  useEffect(() => {
    if (held || !stay) return undefined;
    const timer = setTimeout(() => dismiss(id), stay);
    return () => clearTimeout(timer);
  }, [held, stay, id]);
  return (
    <div
      className={`ui-toast ui-toast-${tone}`}
      onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}
    >
      <span>{text}</span>
      {undo && <Button kind="quiet" onClick={() => { dismiss(id); undo(); }}>Undo</Button>}
      <Button kind="quiet" icon={X} iconOnly label="Dismiss" onClick={() => dismiss(id)} />
    </div>
  );
}

/** Rendered in App and in every open dialog; the newest one shows the messages. The regions exist before any message, or screen readers miss the first. */
export default function ToastHost() {
  const place = useId();
  const top = useSyncExternalStore(subscribe, topPlace, topPlace);
  const all = useSyncExternalStore(subscribe, current, current);
  useEffect(() => addPlace(place), [place]);
  const items = top === place ? all : [];
  const show = (bad) => items.filter((t) => (t.tone === 'bad') === bad).map((t) => <Toast key={t.id} {...t} />);
  return (
    <div className="ui-toasts">
      <div aria-live="assertive">{show(true)}</div>
      <div aria-live="polite">{show(false)}</div>
    </div>
  );
}
