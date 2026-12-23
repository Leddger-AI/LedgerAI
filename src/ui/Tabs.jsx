import { useId, useRef } from 'react';
import './ui.css';

/** tabs: [{ id, label, content }]. Arrow keys, Home and End move between them. */
export default function Tabs({ label, tabs, value, onChange }) {
  const id = useId();
  const list = useRef(null);
  const at = Math.max(0, tabs.findIndex((t) => t.id === value));
  const move = (e) => {
    const next = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    const index = (next + tabs.length) % tabs.length;
    onChange(tabs[index].id);
    list.current.children[index].focus();
  };
  return (
    <div>
      <div role="tablist" aria-label={label} className="ui-tabs" ref={list} onKeyDown={move}>
        {tabs.map((t, i) => (
          <button
            key={t.id} type="button" role="tab" id={`${id}-${t.id}`} className="ui-tab"
            aria-selected={i === at} aria-controls={i === at ? `${id}-panel` : undefined} tabIndex={i === at ? 0 : -1}
            onClick={() => onChange(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${tabs[at].id}`} tabIndex={0} className="ui-tabpanel">
        {tabs[at].content}
      </div>
    </div>
  );
}
