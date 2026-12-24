import { useLayoutEffect, useRef } from 'react';

const MOST = 200; // longer lists change at once

/** The place on the page, as if nothing were scrolled or moving. */
function placeOf(el) {
  let [x, y] = [0, 0];
  for (let at = el; at; at = at.offsetParent) { x += at.offsetLeft; y += at.offsetTop; }
  return { x, y };
}
const milliseconds = (time) => parseFloat(time) * (time.trim().endsWith('ms') ? 1 : 1000) || 0;

/**
 * Shows where things went. When one [data-row] inside the element comes, goes
 * or changes place, the others move to their new place instead of jumping, and
 * a new one appears softly. Nothing moves when a list first appears or is
 * replaced by another, nor for people who ask for less motion (--motion-panel).
 */
export default function useMoves(ref) {
  const before = useRef(null);
  useLayoutEffect(() => {
    const root = ref.current;
    const rows = root ? [...root.querySelectorAll('[data-row]')] : [];
    const was = before.current;
    const start = root && placeOf(root);
    const now = new Map(rows.length > MOST ? [] : rows.map((row) => {
      const { x, y } = placeOf(row);
      return [row.dataset.row, { x: x - start.x, y: y - start.y, list: row.parentElement }];
    }));
    before.current = now;
    if (!was?.size || !now.size) return;
    const came = [...now.keys()].filter((key) => !was.has(key));
    const went = [...was.keys()].filter((key) => !now.has(key));
    const sameLists = !came.length && !went.length && [...now].every(([key, { list }]) => list === was.get(key).list)
      && [...now.keys()].join() === [...was.keys()].join();
    if (sameLists || came.length + went.length > 2) return;
    const style = getComputedStyle(root);
    const timing = { duration: milliseconds(style.getPropertyValue('--motion-panel')), easing: style.getPropertyValue('--ease').trim() };
    if (!timing.duration) return;
    for (const row of rows) {
      const from = was.get(row.dataset.row);
      const to = now.get(row.dataset.row);
      if (!from) row.animate([{ opacity: 0 }, { opacity: 1 }], timing);
      else if (from.x !== to.x || from.y !== to.y) row.animate([{ transform: `translate(${from.x - to.x}px, ${from.y - to.y}px)` }, { transform: 'none' }], timing);
    }
  });
}
