// toast('Deleted "Roster.xlsx".')
// toast('Meeting moved to Hiring.', { undo: () => moveBack() })
// toast('Could not save. Try again.', { tone: 'bad' })   stays until closed
let items = [];
let nextId = 1;
const listeners = new Set();
const set = (next) => { items = next; listeners.forEach((l) => l()); };

export const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l); };
export const current = () => items;

// An open dialog makes the page behind it unreachable, its messages too. So a
// dialog brings a place for messages, and only the newest place shows them.
let places = [];
export const topPlace = () => places.at(-1);
export const addPlace = (place) => {
  places = [...places, place];
  listeners.forEach((l) => l());
  return () => { places = places.filter((p) => p !== place); listeners.forEach((l) => l()); };
};
export const dismiss = (id) => set(items.filter((t) => t.id !== id));
export function toast(text, { tone = 'plain', undo } = {}) {
  const id = nextId++;
  set([...items.slice(-2), { id, text, tone, undo }]); // three at most
  return id;
}
