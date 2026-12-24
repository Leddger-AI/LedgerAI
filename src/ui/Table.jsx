import { useEffect, useId, useRef, useState } from 'react';
import useMoves from './useMoves.js';
import './ui.css';

/**
 * columns: [{ key, label, render(row), number, tight: true to
 * keep short values on one line, phone: false to hide on phones,
 * hideLabel for the actions column }]. The first column names the row.
 */
export default function Table({ caption, columns, rows, getKey }) {
  const cls = (c) => [c.number && 'ui-num', (c.number || c.tight) && 'ui-tight', c.phone === false && 'ui-wide-only'].filter(Boolean).join(' ') || undefined;
  const wrap = useRef(null);
  const body = useRef(null);
  const id = useId();
  const [wide, setWide] = useState(false); // wider than its place: the arrow keys must be able to scroll it
  useMoves(body);
  useEffect(() => {
    const box = wrap.current;
    const look = new ResizeObserver(() => setWide(box.scrollWidth > box.clientWidth + 1));
    look.observe(box);
    look.observe(box.firstChild);
    return () => look.disconnect();
  }, []);
  return (
    <div ref={wrap} className="ui-table-wrap" {...(wide && { tabIndex: 0, role: 'region', 'aria-labelledby': id })}>
      <table className="ui-table">
        <caption id={id} className="ui-hidden">{caption}</caption>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} scope="col" className={cls(c)}>{c.hideLabel ? <span className="ui-hidden">{c.label}</span> : c.label}</th>
            ))}
          </tr>
        </thead>
        <tbody ref={body}>
          {rows.map((row) => (
            <tr key={getKey(row)} data-row={getKey(row)}>
              {columns.map((c, i) => (i === 0
                ? <th key={c.key} scope="row" className={cls(c)}>{c.render(row)}</th>
                : <td key={c.key} className={cls(c)}>{c.render(row)}</td>))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
