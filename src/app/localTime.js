import { dayKey } from './meetingTime.js';

const pad = (n) => String(n).padStart(2, '0');
/** A date as a datetime-local field writes it, in the time zone of this device. */
export const local = (date) => `${dayKey(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
export const inDays = (days, hours, minutes = 0) => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days, hours, minutes); };
