import { useLayoutEffect, useRef, useState } from 'react';
import { Check, FolderPlus, Scale } from 'lucide-react';
import { Button, EmptyState, PageHeader, useMoves } from '../ui';
import ProjectForm from '../components/ProjectForm.jsx';
import useProjects from '../app/useProjects.js';
import { NO_PROJECT, clockTime, formatHours, formatLength, projectOf } from '../app/meetingTime.js';
import './time.css';

const KEYS = [['A', 'accept'], ['C', 'change'], ['S', 'split'], ['Z', 'undo'], ['↑ ↓', 'move']];

function about(m) {
  const when = m.start_time
    ? `${new Date(m.start_time).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })}, ${clockTime(m.start_time)}`
    : 'No date';
  return `${when} · ${formatLength(m.minutes)} · ${m.attendeeCount} ${m.attendeeCount === 1 ? 'person' : 'people'} · ${formatHours(m.hours)}`;
}

/** Shown once somebody has worked through the queue: what they settled, and where to see it. */
function AllDone({ meetings, titleRef }) {
  const hours = formatHours(meetings.reduce((sum, m) => sum + m.hours, 0));
  return (
    <div className="ui-empty">
      <svg className="ui-done" viewBox="0 0 72 72" aria-hidden="true">
        <g className="rays">
          {[0, 45, 90, 135, 180, 225, 270, 315].map((turn) => <path key={turn} pathLength="1" d="M36 6V-4" transform={`rotate(${turn} 36 36)`} />)}
        </g>
        <circle cx="36" cy="36" r="24" />
        <path className="check" pathLength="1" d="M26 37l7 7 13-15" />
      </svg>
      <h2 className="ui-card-title time-done-title" ref={titleRef} tabIndex={-1}>The queue is empty</h2>
      <p>You settled {meetings.length === 1 ? 'one meeting' : `${meetings.length} meetings`}: {hours} now {meetings.length === 1 ? 'counts' : 'count'} for the right project.</p>
      <Button to="/dashboard/command-center">See the time per project</Button>
    </div>
  );
}

/** The meetings whose project needs a person's decision, and nothing else. */
export default function AttributionQueue({ meetings, onDecide }) {
  const { names, failed } = useProjects();
  const [open, setOpen] = useState(null); // { id, split }
  const page = useRef(null);
  const title = useRef(null);
  const done = useRef(null);
  const [touched, setTouched] = useState([]); // the ids of what was decided here
  const focusNext = useRef(null); // the place in the list, or the id of the meeting, to go to next
  const undos = useRef([]);

  const queue = meetings
    .filter((m) => m.status === 'needs_review')
    .sort((a, b) => new Date(b.start_time || 0) - new Date(a.start_time || 0));
  const canChange = names?.length > 0;
  const canSplit = names?.length > 1;
  const canAccept = (m) => projectOf(m) !== NO_PROJECT;

  const settled = meetings.filter((m) => touched.includes(m.id) && m.status !== 'needs_review');
  useMoves(page);

  const focusRow = (row) => row?.querySelector('button:not(:disabled)')?.focus();
  const rows = () => [...page.current.querySelectorAll('li[data-row]')];

  // The decided row is gone, so the keyboard moves to the one that took its place.
  useLayoutEffect(() => {
    const next = focusNext.current;
    if (next === null) return;
    const all = rows();
    const row = typeof next === 'number' ? all[Math.min(next, all.length - 1)] : all.find((r) => r.dataset.row === next);
    if (row) focusRow(row);
    else if (typeof next === 'number') (done.current || title.current)?.focus();
    else return; // not back in the list yet
    focusNext.current = null;
  });

  const decide = (m, choice) => {
    setOpen(null);
    setTouched((ids) => [...ids, m.id]);
    focusNext.current = queue.findIndex((q) => q.id === m.id);
    undos.current.push({ id: m.id, saving: onDecide(m, choice) });
  };

  // Z right after a decision waits until that is saved.
  const undoLast = async () => {
    while (undos.current.length) {
      const { id, saving } = undos.current.pop();
      const undo = await saving;
      focusNext.current = String(id);
      if (undo?.()) return;
      focusNext.current = null; // not saved, or undone already from the message
    }
  };

  const close = (m) => { setOpen(null); focusNext.current = String(m.id); };

  // Only while the keyboard is on this page, and never while typing.
  const onKeyDown = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input, select, textarea')) return;
    const key = e.key.toLowerCase();
    if (key === 'z') { e.preventDefault(); undoLast(); return; }
    const all = rows();
    const at = all.findIndex((r) => r.contains(e.target));
    if (key === 'arrowdown' || key === 'arrowup') {
      e.preventDefault();
      focusRow(all[Math.min(all.length - 1, Math.max(0, at + (key === 'arrowdown' ? 1 : -1)))]);
      return;
    }
    const m = queue[at];
    if (!m || !['a', 'c', 's'].includes(key)) return;
    e.preventDefault();
    if (key === 'a' && canAccept(m)) decide(m, projectOf(m));
    if (key === 'c' && canChange) setOpen({ id: m.id, split: false });
    if (key === 's' && canSplit) setOpen({ id: m.id, split: true });
  };

  return (
    <div className="ui-stack" ref={page} onKeyDown={onKeyDown}>
      <PageHeader
        titleRef={title}
        title="Attribution queue"
        description={queue.length === 0 ? 'Meetings that need a project appear here.'
          : `${queue.length} ${queue.length === 1 ? 'meeting needs' : 'meetings need'} a project you agree with.`}
      />
      {failed && <p className="ui-note ui-note-bad" role="alert">Your projects could not be loaded. {failed}</p>}
      {queue.length > 0 && names?.length === 0 && !failed && (
        <EmptyState icon={FolderPlus} title="You have no projects yet" action={<Button kind="primary" to="/dashboard/projects">Create a project</Button>}>
          Meetings can be given to a project once there is one.
        </EmptyState>
      )}

      {queue.length === 0 && settled.length > 0 ? <AllDone meetings={settled} titleRef={done} /> : queue.length === 0 ? (
        <EmptyState icon={Scale} title={meetings.length ? 'Nothing to review' : 'No meetings yet'} action={<Button to="/dashboard/calendar">Open calendar</Button>}>
          {meetings.length ? 'Every meeting has a project you agreed with.' : 'Meetings you add, time or import come here when it is not clear which project they belong to.'}
        </EmptyState>
      ) : (
        <>
          <p className="time-keys" id="queue-keys">
            {KEYS.map(([key, what]) => <span key={key}><kbd>{key}</kbd> {what}</span>)}
          </p>
          <ul className="time-list ui-card time-queue" aria-describedby="queue-keys">
            {queue.map((m) => {
              const title = m.title || 'Untitled meeting';
              // The weekly meetings have one title, so a button alone would not say which week it is for.
              const name = queue.some((other) => other !== m && other.title === m.title) ? `${title}, ${about(m).split(' · ')[0]}` : title;
              const isOpen = open?.id === m.id;
              return (
                <li key={m.id} data-row={m.id}>
                  <div className="time-queue-row">
                    <div className="time-row-text">
                      <strong>{title}</strong>
                      <span>{about(m)}</span>
                      <span>{canAccept(m) ? <>Suggested: <b>{projectOf(m)}</b>{m.confidence > 0 && `, ${Math.round(m.confidence)}% sure`}</> : 'No project fits its title'}</span>
                    </div>
                    <div className="ui-row">
                      {canAccept(m) && <Button icon={Check} onClick={() => decide(m, projectOf(m))} aria-label={`Accept ${projectOf(m)} for ${name}`}>Accept</Button>}
                      <Button kind={canAccept(m) ? 'quiet' : 'secondary'} disabled={!canChange} aria-expanded={isOpen && !open.split} aria-label={`${canAccept(m) ? 'Change' : 'Choose'} the project of ${name}`} onClick={() => setOpen({ id: m.id, split: false })}>{canAccept(m) ? 'Change' : 'Choose project'}</Button>
                      <Button kind="quiet" disabled={!canSplit} aria-expanded={isOpen && open.split} aria-label={`Split ${name} between two projects`} onClick={() => setOpen({ id: m.id, split: true })}>Split</Button>
                    </div>
                  </div>
                  {isOpen && <ProjectForm key={String(open.split)} meeting={m} names={names} split={open.split} onChoose={(choice) => decide(m, choice)} onCancel={() => close(m)} />}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
