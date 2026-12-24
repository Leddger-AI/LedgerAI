import { useState } from 'react';
import { Button, Field, Select } from '../ui';
import { partsOf } from '../app/meetingTime.js';

/**
 * Chooses the project of a meeting, or divides it between two.
 * onChoose gets a project name, or [{ project, pct }, { project, pct }].
 */
export default function ProjectForm({ meeting, names, split = false, onChoose, onCancel }) {
  const now = partsOf(meeting);
  const first = names.includes(now[0].project) ? now[0].project : names[0];
  const [a, setA] = useState(first);
  const [b, setB] = useState(names.includes(now[1]?.project) ? now[1].project : names.find((n) => n !== first));
  const [share, setShare] = useState(String(now[1] ? now[0].pct : 50));
  const options = names.map((name) => ({ value: name, label: name }));

  const pct = Number(share);
  const whole = Number.isInteger(pct) && pct >= 1 && pct <= 99;
  const problem = !split ? null : a === b ? 'Choose two different projects.' : !whole ? 'The share is a whole number from 1 to 99.' : null;

  const submit = (e) => {
    e.preventDefault();
    if (!problem) onChoose(split ? [{ project: a, pct }, { project: b, pct: 100 - pct }] : a);
  };

  return (
    <form
      className="time-choose" onSubmit={submit}
      onKeyDown={(e) => { if (e.key === 'Escape' && onCancel) { e.preventDefault(); e.stopPropagation(); onCancel(); } }}
    >
      <Select label={split ? 'First project' : 'Project'} options={options} value={a} onChange={(e) => setA(e.target.value)} data-autofocus autoFocus />
      {split && (
        <>
          <Field label="Its share (%)" type="number" min="1" max="99" step="1" inputMode="numeric" required value={share} onChange={(e) => setShare(e.target.value)} />
          <Select label={`Second project${whole ? ` (${100 - pct}%)` : ''}`} options={options} value={b} onChange={(e) => setB(e.target.value)} error={problem} />
        </>
      )}
      <div className="ui-row">
        <Button type="submit" kind="primary">{split ? 'Save split' : 'Save project'}</Button>
        {onCancel && <Button kind="quiet" onClick={onCancel}>Cancel</Button>}
      </div>
    </form>
  );
}
