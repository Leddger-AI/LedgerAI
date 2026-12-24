import { useId, useState } from 'react';
import Button from './Button.jsx';
import { Card } from './Card.jsx';
import Table from './Table.jsx';
import './ui.css';

// One look for every chart: one colour, the value in words next to its bar, a
// sentence that says what it shows, and the same numbers as a table.
const share = (value, max) => `${max > 0 ? (Math.max(0, value) / max) * 100 : 0}%`;

/**
 * One column per item: { key, name, label, value, text, picked, quiet }. `name`
 * and `text` say it in full, `label` is the short one under the column. The
 * largest value is written above its column, or all of them with `everyValue`.
 * With `onPick`, each column is a button; without it, `label` describes the picture.
 */
export function Columns({ label, items, onPick, everyValue = false }) {
  const max = Math.max(...items.map((i) => i.value), 0);
  const top = items.findLastIndex((i) => i.value === max);
  // As many labels as fit side by side, counted from the last column.
  const step = Math.ceil(items.length / 12);
  const phoneStep = Math.max(step, Math.ceil(items.length / (everyValue ? 7 : 4)));
  // On a phone a column is about 31 pixels wide. Values too long for that stay hidden, except the largest.
  const tight = everyValue && items.length * Math.max(...items.map((i) => i.text.length)) > 36;
  const Part = onPick ? 'button' : 'div';
  return (
    <div role={onPick ? 'group' : 'img'} aria-label={label} className={`ui-cols${everyValue ? ' ui-cols-all' : ''}${tight ? ' ui-cols-tight' : ''}`}>
      {items.map((item, i) => {
        const fromEnd = items.length - 1 - i;
        return (
          <Part
            key={item.key}
            className="ui-col"
            title={onPick ? undefined : `${item.name}: ${item.text}`}
            {...(onPick && { type: 'button', 'aria-label': `${item.name}: ${item.text}`, 'aria-pressed': Boolean(item.picked), onClick: () => onPick(item) })}
            data-quiet={item.quiet || undefined}
          >
            <span className="ui-col-room">
              <span className={`ui-col-value${max > 0 && i === top ? ' top' : ''}`}>{item.text}</span>
              <span className="ui-col-bar" style={{ height: share(item.value, max) }} />
            </span>
            <span className={`ui-col-label${fromEnd % step ? ' ui-col-skip' : ''}${fromEnd % phoneStep ? ' ui-col-skip-phone' : ''}`}>{item.label}</span>
          </Part>
        );
      })}
    </div>
  );
}

/** One bar per item: { key, name, value, text, note, picked }, with its name and value in words. `max` is a full bar. */
export function Bars({ items, onPick, max = Math.max(...items.map((i) => i.value), 0) }) {
  return (
    <ul className="ui-bars">
      {items.map((item) => {
        const inside = (
          <>
            <span className="ui-bar-name">{item.name}</span>
            <span className="ui-bar-value">{item.text}</span>
            <span className="ui-bar-track" aria-hidden="true"><span style={{ width: share(item.value, max) }} /></span>
            {item.note && <span className="ui-bar-note">{item.note}</span>}
          </>
        );
        return (
          <li key={item.key ?? item.name}>
            {onPick ? <button type="button" className="ui-bar" aria-pressed={Boolean(item.picked)} onClick={() => onPick(item)}>{inside}</button> : <div className="ui-bar">{inside}</div>}
          </li>
        );
      })}
    </ul>
  );
}

/** A card with a chart. `summary` says what it shows; `table` ({ columns, rows, getKey }) has the same numbers. */
export function ChartCard({ title, summary, table, actions, children }) {
  const [asTable, setAsTable] = useState(false);
  const id = useId();
  return (
    <Card
      title={title}
      actions={<div className="ui-chart-tools">{actions}{table && <Button kind="quiet" className="no-print" aria-expanded={asTable} aria-controls={id} label={`${asTable ? 'Show as chart' : 'Show as table'}: ${title}`} onClick={() => setAsTable(!asTable)}>{asTable ? 'Show as chart' : 'Show as table'}</Button>}</div>}
    >
      {summary && <p className="ui-chart-summary">{summary}</p>}
      <div id={id}>{asTable ? <Table caption={title} {...table} /> : children}</div>
    </Card>
  );
}
