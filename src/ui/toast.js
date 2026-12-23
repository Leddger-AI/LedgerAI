// toast('Deleted "Roster.xlsx".')
// toast('Meeting moved to Hiring.', { undo: () => moveBack() })
// toast('Could not save. Try again.', { tone: 'bad' })   stays until closed
let items = [];
let nextId = 1;
const listeners = new Set();
const set = (next) => { items = next; listeners.forEach((l) => l()); };

export const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l); };
export const current = () => items;
export const dismiss = (id) => set(items.filter((t) => t.id !== id));
export function toast(text, { tone = 'plain', undo } = {}) {
  const id = nextId++;
  set([...items.slice(-2), { id, text, tone, undo }]); // three at most
  return id;
}
