// Where meetings go in the week view. Minutes are counted from local midnight.
const DAY = 24 * 60;
export const SNAP = 15; // minutes a drag moves by
const SHORTEST = 25; // a shorter meeting is still drawn this tall, so its title fits

const minuteOf = (d, day) => {
  const next = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
  if (d <= day) return 0;
  return d >= next ? DAY : d.getHours() * 60 + d.getMinutes();
};

/** The parts of meetings on one day: { meeting, from, to, column, columns }. Those at the same time sit side by side. */
export function layoutDay(meetings, day) {
  const next = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
  const parts = meetings
    .map((meeting) => {
      const start = new Date(meeting.start_time);
      return { meeting, start, end: new Date(start.getTime() + Math.max(1, meeting.minutes) * 60_000) };
    })
    .filter(({ start, end }) => start < next && end > day)
    .map(({ meeting, start, end }) => {
      const from = Math.min(minuteOf(start, day), DAY - SHORTEST);
      return { meeting, from, to: Math.max(from + SHORTEST, minuteOf(end, day)) };
    })
    .sort((a, b) => a.from - b.from || b.to - a.to);

  let group = [];
  let groupEnd = -1;
  const close = () => {
    const columns = Math.max(0, ...group.map((p) => p.column)) + 1;
    group.forEach((p) => { p.columns = columns; });
    group = [];
  };
  for (const part of parts) {
    if (part.from >= groupEnd) { close(); groupEnd = -1; }
    const taken = new Set(group.filter((p) => p.to > part.from).map((p) => p.column));
    part.column = 0;
    while (taken.has(part.column)) part.column += 1;
    group.push(part);
    groupEnd = Math.max(groupEnd, part.to);
  }
  close();
  return parts;
}

/** The hours to show: 8 to 18, and more when a meeting is outside them. */
export function hoursToShow(days) {
  const parts = days.flat();
  return [
    Math.min(8, ...parts.map((p) => Math.floor(p.from / 60))),
    Math.max(18, ...parts.map((p) => Math.ceil(p.to / 60))),
  ];
}

/** The minutes chosen by a drag from `a` to `b`; a click alone chooses half an hour. */
export function dragRange(a, b) {
  const snap = (m) => Math.floor(m / SNAP) * SNAP;
  const from = Math.min(DAY - SNAP, Math.max(0, snap(Math.min(a, b))));
  const to = Math.min(DAY, snap(Math.max(a, b)) + SNAP);
  return { from, minutes: Math.abs(a - b) < 5 ? Math.min(30, DAY - from) : Math.max(SNAP, to - from) };
}
