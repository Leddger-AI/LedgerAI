import { useEffect, useRef, useState } from 'react';
import { DndContext, PointerSensor, closestCenter, useSensor, useSensors } from '@dnd-kit/core';
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { ArrowDown, ArrowUp, Copy, Eye, EyeOff, GripVertical, Plus, Trash2 } from 'lucide-react';
import { Badge, Button, Field, Switch, toast } from '../ui';
import Question from './Question.jsx';
import { TYPES, isAsked, isChoice, isTyped, isUpload, missingQuestions, newBlock, newId, questionOf, typeLabel } from './formModel.js';

const whole = (text) => (text === '' ? undefined : Math.max(0, Math.round(Number(text))) || undefined);

/** Everything about one block that changes what a visitor sees. */
function EditBlock({ block, q, onChange }) {
  const { payload } = block;
  const set = (values) => onChange({ ...block, payload: { ...payload, ...values } });
  const text = (key) => ({ value: payload[key] ?? '', onChange: (e) => set({ [key]: e.target.value }) });
  const number = (key) => ({ type: 'number', min: 1, inputMode: 'numeric', value: payload[key] ?? '', onChange: (e) => set({ [key]: whole(e.target.value) }) });
  const [choices, setChoices] = useState(() => q.options.map((o) => o.label).join('\n'));
  const typeChoices = (typed) => {
    setChoices(typed);
    const labels = [...new Set(typed.split('\n').map((l) => l.trim()).filter(Boolean))];
    set({ options: labels.map((label) => q.options.find((o) => o.label === label) || { label, value: label }) });
  };

  if (q.type === 'divider') return null;
  if (q.type === 'heading') return <Field label="Heading" {...text('label')} />;
  if (q.type === 'paragraph') return <Field label="Text" multiline value={q.label} onChange={(e) => set({ placeholder: e.target.value, label: e.target.value ? payload.label : '' })} />;
  if (isUpload(q)) return <p>Files cannot be collected yet, so visitors do not see this question.</p>;
  return (
    <>
      <Field label="Question" {...text('label')} />
      <Field label="Help text (optional)" {...text('helpText')} />
      {isChoice(q) && <Field label="Choices, one per line" multiline value={choices} onChange={(e) => typeChoices(e.target.value)} />}
      {q.type === 'rating' && <Field label="Highest number" {...number('maxRating')} min={2} max={10} onChange={(e) => set({ maxRating: Math.min(10, whole(e.target.value) || 5) })} />}
      {isTyped(q) && (
        <details>
          <summary>More options</summary>
          <div className="ui-stack">
            <div className="fb-pair">
              <Field label="Example in the empty field" {...text('placeholder')} />
              <Field label="Already filled in" {...text('startText')} />
            </div>
            <div className="fb-pair">
              <Field label="At least (characters)" {...number('minLength')} />
              <Field label="At most (characters)" {...number('maxLength')} />
            </div>
          </div>
        </details>
      )}
      <Switch label="Needs an answer" checked={q.required} onChange={(isRequired) => set({ isRequired })} />
      <Switch label="Half width" hint="Two of these stand side by side on wide screens." checked={q.half} onChange={(half) => onChange({ ...block, style: { ...block.style, width: half ? 'half' : 'full' } })} />
    </>
  );
}

function Block({ block, place, count, open, onOpen, onChange, onMove, onCopy, onDelete }) {
  const { listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: block.uuid });
  const q = questionOf(block);
  const name = q.label || typeLabel(q);
  const panel = useRef(null);
  // A new question is ready to be typed.
  useEffect(() => {
    if (open === 'new') panel.current?.querySelector('input, textarea')?.focus();
    if (open) panel.current?.scrollIntoView({ block: 'nearest' });
  }, [open]);
  const hide = () => onChange({ ...block, style: { ...block.style, hidden: !q.hidden || undefined } });
  return (
    <li
      ref={setNodeRef} className="fb-block" data-open={open ? '' : undefined} data-moving={isDragging ? '' : undefined}
      style={{ transform: transform ? `translate3d(0, ${Math.round(transform.y)}px, 0)` : undefined, transition }}
    >
      <div className="fb-look" data-hidden={q.hidden || isUpload(q) ? '' : undefined}>
        {(q.hidden || isUpload(q)) && <Badge>{q.hidden ? 'Hidden' : 'Not shown: files cannot be collected yet'}</Badge>}
        <div inert><Question q={{ ...q, id: `look-${q.id}`, label: q.label || `${typeLabel(q)} without words` }} value={q.startText} onChange={() => {}} /></div>
        <button type="button" className="fb-open" aria-expanded={Boolean(open)} aria-label={`Edit ${name}`} onClick={onOpen} />
        <span className="fb-grip" title="Drag to move" aria-hidden="true" {...listeners}><GripVertical size={18} /></span>
      </div>
      {open && (
        <div className="fb-edit" ref={panel} role="group" aria-label={`Settings of ${name}`}>
          <EditBlock block={block} q={q} onChange={onChange} />
          <div className="ui-row">
            <Badge>{typeLabel(q)}</Badge>
            <Button kind="quiet" icon={ArrowUp} iconOnly label={`Move ${name} up`} disabled={place === 0} onClick={() => onMove(-1)} />
            <Button kind="quiet" icon={ArrowDown} iconOnly label={`Move ${name} down`} disabled={place === count - 1} onClick={() => onMove(1)} />
            <Button kind="quiet" icon={Copy} iconOnly label={`Duplicate ${name}`} onClick={onCopy} />
            <Button kind="quiet" icon={q.hidden ? Eye : EyeOff} iconOnly label={`${q.hidden ? 'Show' : 'Hide'} ${name}`} onClick={hide} />
            <Button kind="quiet" icon={Trash2} iconOnly label={`Delete ${name}`} onClick={onDelete} />
          </div>
        </div>
      )}
    </li>
  );
}

// Dragging is for pointers. What moved is said in our own words below, not with internal ids.
const silent = () => undefined;
const QUIET = { announcements: { onDragStart: silent, onDragOver: silent, onDragEnd: silent, onDragCancel: silent } };

/** The questions of a form, as visitors see them. Choose one to change it. */
export function BlockList({ blocks, open, setOpen, setBlocks }) {
  const [said, setSaid] = useState('');
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));
  const move = (from, to) => {
    setBlocks((all) => arrayMove(all, from, to));
    setSaid(`Moved to place ${to + 1} of ${blocks.length}.`);
  };
  const remove = (block, place) => {
    setBlocks((all) => all.filter((b) => b.uuid !== block.uuid));
    setOpen(null);
    toast(`Deleted ${questionOf(block).label || typeLabel(block)}.`, { undo: () => setBlocks((all) => [...all.slice(0, place), block, ...all.slice(place)]) });
  };
  const copy = (block, place) => {
    const twin = { ...block, uuid: newId(), payload: { ...block.payload } };
    setBlocks((all) => [...all.slice(0, place + 1), twin, ...all.slice(place + 1)]);
    setOpen({ id: twin.uuid, isNew: true });
  };
  return (
    <DndContext
      sensors={sensors} accessibility={QUIET} collisionDetection={closestCenter}
      onDragEnd={({ active, over }) => { if (over && active.id !== over.id) move(...[active, over].map((x) => blocks.findIndex((b) => b.uuid === x.id))); }}
    >
      <SortableContext items={blocks.map((b) => b.uuid)} strategy={verticalListSortingStrategy}>
        <ol className="fb-list" aria-label="Questions">
          {blocks.map((block, place) => (
            <Block
              key={block.uuid} block={block} place={place} count={blocks.length} open={open?.id === block.uuid && (open.isNew ? 'new' : 'open')}
              onOpen={() => setOpen(open?.id === block.uuid ? null : { id: block.uuid })}
              onChange={(next) => setBlocks((all) => all.map((b) => (b.uuid === next.uuid ? next : b)))}
              onMove={(by) => move(place, place + by)} onCopy={() => copy(block, place)} onDelete={() => remove(block, place)}
            />
          ))}
        </ol>
      </SortableContext>
      <p className="ui-hidden" role="status">{said}</p>
    </DndContext>
  );
}

/** What can be added: after the open question, or at the end. */
export function AddBlock({ kind, blocks, open, setOpen, setBlocks }) {
  const add = (block) => {
    const at = blocks.findIndex((b) => b.uuid === open?.id);
    setBlocks((all) => (at < 0 ? [...all, block] : [...all.slice(0, at + 1), block, ...all.slice(at + 1)]));
    setOpen({ id: block.uuid, isNew: true });
  };
  const missing = missingQuestions(kind, blocks);
  const types = Object.entries(TYPES);
  const group = (label, asked) => (
    <div className="ui-row" role="group" aria-label={label}>
      {types.filter(([type]) => isAsked({ type }) === asked).map(([type, t]) => <Button key={type} icon={t.icon} onClick={() => add(newBlock(type))}>{t.label}</Button>)}
    </div>
  );
  return (
    <div className="fb-add">
      <h2>Add a question</h2>
      {group('Add a question', true)}
      {missing.length > 0 && (
        <details>
          <summary>Ready-made questions ({missing.length})</summary>
          <div className="ui-row" role="group" aria-label="Ready-made questions">
            {missing.map((b) => <Button key={b.uuid} kind="quiet" icon={Plus} onClick={() => add(b)}>{b.payload.label.replace(/:$/, '')}</Button>)}
          </div>
        </details>
      )}
      <h2>Add something to read</h2>
      {group('Add something to read', false)}
    </div>
  );
}
