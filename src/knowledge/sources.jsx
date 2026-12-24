// How passages of documents are shown.

/** A quote with the words of the question marked: marks are [from, to] in it. */
export function Marked({ text, marks = [] }) {
  const parts = [];
  let at = 0;
  marks.forEach(([from, to]) => {
    if (from > at) parts.push(text.slice(at, from));
    parts.push(<mark key={from}>{text.slice(from, to)}</mark>);
    at = to;
  });
  parts.push(text.slice(at));
  return parts;
}

/** The written answer; each [1] in it is a button that goes to that source. */
export const WithSources = ({ text, count, onPick }) => text.split(/(\[\d+\])/).map((part, i) => {
  const n = Number(/^\[(\d+)\]$/.exec(part)?.[1]);
  return n >= 1 && n <= count ? <button key={i} type="button" className="kb-cite" aria-label={`Source ${n}`} onClick={() => onPick(n - 1)}>{n}</button> : part;
});
