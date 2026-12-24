import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { Badge, Button, Card, Dialog, EmptyState, Field, PageHeader, Select, Skeleton, toast } from '../ui';
import { api } from '../utils/api.js';
import { NO_PROJECT, formatHours } from '../app/meetingTime.js';
import './time.css';

const FULL = 125; // the bar ends at 125%, so going over is visible

const load = () => Promise.all([api('/budgets'), api('/budgets/overview'), api('/projects')]).then(([{ budgets }, { rows, month }, { projects }]) => {
  const ids = Object.fromEntries(budgets.map((b) => [b.project, b._id]));
  return {
    month,
    // Closest to its limit first.
    set: rows.filter((r) => r.monthlyHours > 0).map((r) => ({ ...r, id: ids[r.project] })).sort((a, b) => b.pct - a.pct || a.project.localeCompare(b.project)),
    unset: rows.filter((r) => !(r.monthlyHours > 0) && r.usedHours > 0).sort((a, b) => b.usedHours - a.usedHours),
    names: [...new Set([...projects.map((p) => p.name), ...rows.map((r) => r.project)])].filter((n) => n && n !== NO_PROJECT).sort((a, b) => a.localeCompare(b)),
  };
});

const save = (project, monthlyHours) => api('/budgets', { method: 'POST', body: { project, monthlyHours } });

const stateOf = ({ pct, usedHours, monthlyHours }) => {
  if (usedHours > monthlyHours) return ['bad', `Over by ${formatHours(usedHours - monthlyHours)}, ${pct}%`];
  if (pct >= 100) return ['bad', 'Used up, 100%'];
  return pct >= 80 ? ['warn', `Close, ${pct}%`] : ['good', `${pct}%`];
};

const meetingsOf = (project) => `/dashboard/command-center?period=all&project=${encodeURIComponent(project)}`;

function BudgetDialog({ names, project: fixed, hours: before = '', onClose, onSaved }) {
  const [project, setProject] = useState(fixed || names[0]);
  const [hours, setHours] = useState(String(before));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await save(project, Number(hours));
      await onSaved();
      onClose();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };
  return (
    <Dialog title={fixed ? `Time budget of ${fixed}` : 'Set a time budget'} onClose={onClose} busy={busy} error={error}>
      <form className="ui-stack" onSubmit={submit}>
        {!fixed && <Select label="Project" options={names.map((n) => ({ value: n, label: n }))} value={project} onChange={(e) => setProject(e.target.value)} data-autofocus />}
        <Field
          label="Person-hours per month" hint="A one-hour meeting with 5 people uses 5." type="number" min="0.5" step="0.5" inputMode="decimal" required
          value={hours} onChange={(e) => setHours(e.target.value)} data-autofocus={fixed ? true : undefined}
        />
        <div className="ui-dialog-actions">
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" kind="primary" busy={busy}>Save budget</Button>
        </div>
      </form>
    </Dialog>
  );
}

/** A monthly limit on meeting time per project, in person-hours, never money. */
export default function Budgets() {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(null);
  const [editing, setEditing] = useState(null); // {} for a new one, or { project, hours }

  const refresh = useCallback(() => load().then((d) => { setData(d); setFailed(null); }, (e) => setFailed(e.message)), []);
  useEffect(() => { refresh(); }, [refresh]);

  const remove = async (row) => {
    try {
      await api(`/budgets/${row.id}`, { method: 'DELETE' });
      toast(`Time budget of ${row.project} deleted.`, {
        undo: () => save(row.project, row.monthlyHours).then(refresh, (e) => toast(e.message, { tone: 'bad' })),
      });
    } catch (e) {
      toast(e.message, { tone: 'bad' });
    }
    refresh();
  };

  const add = <Button kind="primary" icon={Plus} disabled={!data?.names.length} onClick={() => setEditing({})}>Set a budget</Button>;
  const month = data?.month && new Date(`${data.month}-15T12:00:00Z`).toLocaleDateString([], { month: 'long', year: 'numeric' });

  let content;
  if (failed && !data) content = <EmptyState tone="bad" title="Time budgets could not be loaded" action={<Button onClick={refresh}>Try again</Button>}>{failed}</EmptyState>;
  else if (!data) content = <Skeleton label="Loading time budgets" />;
  else {
    content = (
      <>
        {data.set.length === 0 ? (
          <EmptyState title="No time budgets yet" action={!data.names.length && <Button kind="primary" to="/dashboard/projects">Create a project</Button>}>
            {data.names.length ? 'Set how many person-hours a project may spend in meetings each month. You get an alert at 80% and at 100%.' : 'A budget belongs to a project. Create a project first.'}
          </EmptyState>
        ) : (
          <Card title={month} actions={<span className="ui-note">Closest to the limit first. The marks are 80% and 100%.</span>}>
            <ul className="time-list">
              {data.set.map((r) => {
                const [tone, text] = stateOf(r);
                return (
                  <li key={r.project} className="time-budget">
                    <div className="time-budget-head">
                      <div className="time-row-text">
                        <strong><Link className="ui-link" to={meetingsOf(r.project)}>{r.project}</Link></strong>
                        <span>{formatHours(r.usedHours)} of {formatHours(r.monthlyHours)}</span>
                      </div>
                      <Badge tone={tone}>{text}</Badge>
                      <div className="ui-row">
                        <Button kind="quiet" icon={Pencil} iconOnly label={`Change time budget of ${r.project}`} onClick={() => setEditing({ project: r.project, hours: r.monthlyHours })} />
                        <Button kind="quiet" icon={Trash2} iconOnly label={`Delete time budget of ${r.project}`} onClick={() => remove(r)} />
                      </div>
                    </div>
                    <div className={`time-limit time-limit-${tone}`} aria-hidden="true"><span style={{ width: `${(Math.min(FULL, r.pct) / FULL) * 100}%` }} /></div>
                  </li>
                );
              })}
            </ul>
          </Card>
        )}
        {data.unset.length > 0 && (
          <Card title="Meeting time without a budget">
            <ul className="time-list">
              {data.unset.map((r) => (
                <li key={r.project} className="time-row">
                  <span className="time-row-text"><Link className="ui-link" to={meetingsOf(r.project)}>{r.project === NO_PROJECT ? 'No project' : r.project}</Link></span>
                  <span className="time-end">{formatHours(r.usedHours)}</span>
                  {r.project !== NO_PROJECT && <Button aria-label={`Set a time budget for ${r.project}`} onClick={() => setEditing({ project: r.project })}>Set budget</Button>}
                </li>
              ))}
            </ul>
          </Card>
        )}
      </>
    );
  }

  return (
    <div className="ui-stack">
      <PageHeader title="Time budgets" description="How many person-hours each project may spend in meetings per month (counted in UTC)." actions={add} />
      {content}
      {editing && <BudgetDialog names={data.names} {...editing} onClose={() => setEditing(null)} onSaved={refresh} />}
    </div>
  );
}
