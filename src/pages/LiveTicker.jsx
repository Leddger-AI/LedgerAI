import { useState } from 'react';
import { Pause, Play, Square } from 'lucide-react';
import { Button, Field, PageHeader, Select, toast } from '../ui';
import useProjects from '../app/useProjects.js';
import { clock, elapsedMs, pauseTimer, useElapsed, useTimer, writeTimer } from '../app/timer.js';
import { formatLength } from '../app/meetingTime.js';
import './time.css';

const BLANK = { title: '', project: '', attendees: 2 };

/** Times a meeting while it happens. Team time = time on the clock × people in it. */
export default function LiveTicker({ uid, onAddMeeting }) {
  const timer = useTimer(uid);
  const { names } = useProjects();
  const [draft, setDraft] = useState(BLANK); // what is filled in before the start
  const [saving, setSaving] = useState(false);
  const elapsed = useElapsed(timer);
  const { title, project, attendees } = timer || draft;
  const running = Boolean(timer && timer.since !== null);
  const people = Math.min(200, Math.max(1, Math.round(Number(attendees)) || 1));

  const change = (values) => (timer ? writeTimer(uid, { ...timer, ...values }) : setDraft({ ...draft, ...values }));
  const start = () => writeTimer(uid, {
    ...draft, ...timer, startedAt: timer?.startedAt || new Date().toISOString(), before: timer?.before || 0, since: Date.now(),
  });
  const discard = () => {
    writeTimer(uid, null);
    setDraft({ title, project, attendees });
    toast('Timer discarded.', { undo: () => writeTimer(uid, timer) });
  };

  const save = async () => {
    const stopped = pauseTimer(timer);
    writeTimer(uid, stopped); // stays, paused, if the meeting cannot be saved
    setSaving(true);
    const minutes = Math.max(1, Math.round(elapsedMs(stopped) / 60_000));
    try {
      await onAddMeeting({
        title: title.trim() || 'Timed meeting',
        startTime: stopped.startedAt,
        endTime: new Date(Date.parse(stopped.startedAt) + minutes * 60_000).toISOString(),
        durationMinutes: minutes,
        attendeesCount: people,
        project,
        review: !project, // the queue asks which project it was
      });
      writeTimer(uid, null);
      setDraft({ ...BLANK, project, attendees });
      toast(`Saved: ${formatLength(minutes)} with ${people} ${people === 1 ? 'person' : 'people'}${project ? `, ${project}` : '. Choose its project in the attribution queue'}.`);
    } catch {
      toast('The meeting could not be saved. The timer is paused and kept.', { tone: 'bad' });
    } finally {
      setSaving(false);
    }
  };

  const teamMinutes = Math.floor((elapsed / 60_000) * people);
  const options = [{ value: '', label: 'Decide later' }, ...(names || []).map((name) => ({ value: name, label: name }))];
  // A chosen project stays shown while the list loads, or when it was removed.
  if (project && !names?.includes(project)) options.push({ value: project, label: project });

  return (
    <div className="ui-stack">
      <PageHeader title="Live timer" description="Time a meeting while it happens. The clock goes on when you reload or leave this page." />
      <section className="ui-card time-clock" data-running={running || undefined} aria-label="Timer">
        <p className="ui-stat-label">{running ? 'Running' : timer ? 'Paused' : 'Ready'}</p>
        <div className="time-clock-digits" role="timer" aria-live="off">{clock(elapsed)}</div>
        <p className="time-clock-team"><strong>{formatLength(teamMinutes)}</strong> of team time, {people} {people === 1 ? 'person' : 'people'}</p>
        <div className="ui-row">
          <Button kind={timer ? 'secondary' : 'primary'} icon={running ? Pause : Play} disabled={saving} onClick={running ? () => writeTimer(uid, pauseTimer(timer)) : start}>
            {running ? 'Pause' : timer ? 'Resume' : 'Start'}
          </Button>
          {timer && <Button kind="primary" icon={Square} busy={saving} disabled={elapsed < 1000} onClick={save}>Stop and save</Button>}
          {timer && <Button kind="quiet" disabled={saving} onClick={discard}>Discard</Button>}
        </div>
        <div className="time-clock-fields">
          <Field label="Title" value={title} onChange={(e) => change({ title: e.target.value })} placeholder="e.g. Weekly sync" />
          <Select label="Project" options={options} value={project} onChange={(e) => change({ project: e.target.value })} />
          <Field label="People" type="number" min="1" max="200" step="1" inputMode="numeric" value={attendees} onChange={(e) => change({ attendees: e.target.value })} />
        </div>
      </section>
    </div>
  );
}
