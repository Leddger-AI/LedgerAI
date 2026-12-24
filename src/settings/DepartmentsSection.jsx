import { useRef, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { api } from '../utils/api.js';
import { Button, Card, EmptyState, Field, Skeleton, toast } from '../ui';
import { useApi } from '../utils/useApi.js';

const send = (departments) => api('/user/departments', { method: 'POST', body: { departments } });

export default function DepartmentsSection() {
  const { data, failed, reload } = useApi('/user/departments');
  const [changed, setChanged] = useState(null);
  const latest = useRef(null);
  const saving = useRef(Promise.resolve());
  const [name, setName] = useState('');
  const [error, setError] = useState(null);
  const list = changed || data?.departments;
  if (failed && !list) return <EmptyState tone="bad" title="Your departments could not be loaded" action={<Button onClick={reload}>Try again</Button>}>{failed}</EmptyState>;
  if (!list) return <Skeleton label="Loading your departments" />;

  // Undo takes back one change and keeps the ones made after it. Saves wait for each other.
  const change = async (edit, back, text, last = false) => {
    const show = (next) => { latest.current = next; setChanged(next); };
    show(edit(latest.current || list));
    saving.current = saving.current.catch(() => {}).then(() => send(latest.current));
    try { await saving.current; } catch (err) {
      show(back(latest.current));
      toast(err.message, { tone: 'bad' });
      return;
    }
    toast(text, last ? {} : { undo: () => change(back, edit, 'Changed back.', true) });
  };
  const without = (name) => (all) => all.filter((d) => d !== name);
  const remove = (name) => {
    const at = list.indexOf(name);
    change(without(name), (all) => (all.includes(name) ? all : all.toSpliced(at, 0, name)), `${name} was removed.`);
  };
  const add = (e) => {
    e.preventDefault();
    const next = name.trim().replace(/\s+/g, ' ');
    if (!next) { setError('Type a name first.'); return; }
    if (list.some((d) => d.toLowerCase() === next.toLowerCase())) { setError(`${next} is already in the list.`); return; }
    setError(null);
    setName('');
    change((all) => [...all, next], without(next), `${next} was added.`);
  };
  return (
    <Card title={list.length ? `${list.length} ${list.length === 1 ? 'department' : 'departments'}` : 'No departments yet'} className="set-card">
      <p className="set-text">Offered as you type when you add a person on the <a className="ui-link" href="/dashboard/teams">Team page</a>. Taking one off this list changes nobody who is already in it.</p>
      {list.length > 0 && (
        <ul className="set-chips">
          {list.map((d) => (
            <li key={d}>{d}<Button kind="quiet" icon={X} iconOnly label={`Remove ${d}`} onClick={() => remove(d)} /></li>
          ))}
        </ul>
      )}
      <form className="set-add" onSubmit={add} noValidate>
        <Field label="New department" value={name} maxLength={60} error={error} onChange={(e) => { setName(e.target.value); setError(null); }} />
        <Button type="submit" icon={Plus}>Add</Button>
      </form>
    </Card>
  );
}
