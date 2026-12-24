import { STATES } from '../forms/formState.js';

/** Analytics stores the state of a link in other words than the Forms page shows. */
export const formState = (status) => STATES.find((s) => s.id === ({ active: 'live', expired: 'ended' }[status] || status)) || STATES[0];
/** "collegeEmail" → "College email", for questions that have no label. */
export const nameOf = (detail, id) => detail.fieldLabels?.[id] || id.replace(/([A-Z])/g, (_, c) => ` ${c.toLowerCase()}`).replace(/^./, (c) => c.toUpperCase());
export const valueOf = (value) => {
  if (value === undefined || value === null || value === '' || (Array.isArray(value) && !value.length)) return '–';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (Array.isArray(value)) return value.map(valueOf).join(', ');
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
};

/** Answers per day, or per 7 days when there are more than fit side by side. */
export function columnsOf(trends) {
  const size = trends.length > 31 ? 7 : 1;
  const short = (day) => new Date(`${day}T00:00:00`).toLocaleDateString([], { day: 'numeric', month: 'short' });
  const items = [];
  // Counted from today, so only the first group can have fewer days.
  for (let end = trends.length; end > 0; end -= size) {
    const part = trends.slice(Math.max(0, end - size), end);
    const count = part.reduce((sum, d) => sum + d.count, 0);
    items.unshift({ key: part[0].date, label: short(part[0].date), name: part.length > 1 ? `${short(part[0].date)} to ${short(part.at(-1).date)}` : short(part[0].date), value: count, text: count.toLocaleString() });
  }
  return { items, unit: size === 1 ? 'day' : 'week' };
}
