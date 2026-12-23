import './ui.css';

/**
 * columns: [{ key, label, render(row), number, tight: true to
 * keep short values on one line, phone: false to hide on phones,
 * hideLabel for the actions column }]. The first column names the row.
 */
export default function Table({ caption, columns, rows, getKey }) {
  const cls = (c) => [c.number && 'ui-num', (c.number || c.tight) && 'ui-tight', c.phone === false && 'ui-wide-only'].filter(Boolean).join(' ') || undefined;
  return (
    <div className="ui-table-wrap">
      <table className="ui-table">
        <caption className="ui-hidden">{caption}</caption>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} scope="col" className={cls(c)}>{c.hideLabel ? <span className="ui-hidden">{c.label}</span> : c.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={getKey(row)}>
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
