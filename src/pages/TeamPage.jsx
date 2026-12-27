import { useCallback, useEffect, useId, useState } from 'react';
import { Pencil, Plus, Trash2, Users } from 'lucide-react';
import { Button, Dialog, EmptyState, Field, PageHeader, SidePanel, Skeleton, Table, toast } from '../ui';
import { api } from '../utils/api.js';
import { allKept } from '../utils/server.js';
import { clockTime, formatHours, formatLength } from '../app/meetingTime.js';
import './time.css';

function MemberDialog({ member, departments, onClose, onSaved }) {
  const [form, setForm] = useState({
    name: member?.name || '', email: member?.email || '', role: member?.role || '', dept: member?.dept || '', hours: member?.hours ? String(member.hours) : '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const listId = useId();
  const set = (k) => ({ value: form[k], onChange: (e) => setForm({ ...form, [k]: e.target.value }) });
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const body = { ...form, role: form.role.trim() || 'Member', dept: form.dept.trim() || 'General', hours: Number(form.hours) || 0 };
      await api(member ? `/team-members/${member._id}` : '/team-members', { method: member ? 'PATCH' : 'POST', body });
      await onSaved();
      onClose();
      toast(`Saved: ${form.name.trim()}.`);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };
  return (
    <Dialog title={member ? `Edit ${member.name}` : 'Add team member'} onClose={onClose} busy={busy} error={error}>
      <form className="ui-stack" onSubmit={submit}>
        <Field label="Name" required data-autofocus {...set('name')} />
        <Field label="Email (optional)" type="email" hint="The address used in meeting invitations. It is how their hours are found; nothing is sent to it." {...set('email')} />
        <Field label="Role (optional)" placeholder="e.g. Designer" {...set('role')} />
        <Field label="Department (optional)" list={listId} {...set('dept')} />
        <datalist id={listId}>{departments.map((d) => <option key={d} value={d} />)}</datalist>
        <Field label="Hours entered by hand (optional)" type="number" min="0" step="0.5" inputMode="decimal" hint="Your own note. It is never added to the hours counted from meetings." {...set('hours')} />
        <div className="ui-dialog-actions">
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" kind="primary" busy={busy}>Save member</Button>
        </div>
      </form>
    </Dialog>
  );
}

/** The meetings behind a person's hours. */
function MemberPanel({ member, onClose }) {
  const [state, setState] = useState({});
  useEffect(() => {
    let gone = false;
    api(`/team-members/${member._id}/meetings`).then((d) => d, (e) => ({ failed: e.message })).then((d) => { if (!gone) setState(d); });
    return () => { gone = true; };
  }, [member._id]);
  return (
    <SidePanel title={`Meetings with ${member.name}`} onClose={onClose} error={state.failed}>
      <p><strong>{formatHours(member.measured.hours)}</strong> in {member.measured.meetings} {member.measured.meetings === 1 ? 'meeting' : 'meetings'} that list {member.email}</p>
      {!state.meetings && !state.failed && <Skeleton label="Loading meetings" />}
      <ul className="time-list">
        {state.meetings?.map((m) => (
          <li key={m.id} className="time-row">
            <span className="time-row-text">
              <strong>{m.title || 'Untitled meeting'}</strong>
              <span>{new Date(m.startTime).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}, {clockTime(m.startTime)}</span>
            </span>
            <span className="time-end">{formatLength(m.minutes)}</span>
          </li>
        ))}
      </ul>
    </SidePanel>
  );
}

const PATHS = ['/team-members', '/user/departments'];
const read = ([{ members, coverage }, { departments = [] }]) => ({ members, coverage, departments });

/** The people the person works with, and how long each really sat in meetings. */
export default function TeamPage() {
  const [data, setData] = useState(() => { const known = allKept(...PATHS); return known && read(known); });
  const [failed, setFailed] = useState(null);
  const [dept, setDept] = useState(null);
  const [editing, setEditing] = useState(null); // {} for a new one, or { member }
  const [open, setOpen] = useState(null);

  const refresh = useCallback(() => Promise.all([api(PATHS[0]), api(PATHS[1]).catch(() => ({ departments: [] }))]).then(
    (answers) => { setData(read(answers)); setFailed(null); },
    (e) => setFailed(e.message),
  ), []);
  useEffect(() => { refresh(); }, [refresh]);

  const remove = async (m) => {
    try {
      await api(`/team-members/${m._id}`, { method: 'DELETE' });
      const { name, email, role, dept: d, hours } = m;
      toast(`Removed: ${name}.`, {
        undo: () => api('/team-members', { method: 'POST', body: { name, email, role, dept: d, hours } }).then(refresh, (e) => toast(e.message, { tone: 'bad' })),
      });
    } catch (e) {
      toast(e.message, { tone: 'bad' });
    }
    refresh();
  };

  let content;
  const members = data?.members || [];
  const used = [...new Set(members.map((m) => m.dept).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  if (failed && !data) content = <EmptyState tone="bad" title="Your team could not be loaded" action={<Button onClick={refresh}>Try again</Button>}>{failed}</EmptyState>;
  else if (!data) content = <Skeleton label="Loading your team" />;
  else if (!members.length) content = <EmptyState icon={Users} title="No team members yet">Add the people you meet with. Their hours are then counted from the meetings that list their email.</EmptyState>;
  else {
    const { coverage } = data;
    const chosen = used.includes(dept) ? dept : null;
    const measured = (m, key) => {
      if (!m.measured) return key === 'hours' ? <Button kind="quiet" onClick={() => setEditing({ member: m })} aria-label={`Add an email for ${m.name}`}>Add email</Button> : '–';
      if (!coverage.withEmails) return key === 'hours' ? 'Not enough data' : '–';
      if (key === 'monthHours' || !m.measured.meetings) return formatHours(m.measured[key]);
      return <button type="button" className="time-figure ui-link" aria-label={`${formatHours(m.measured.hours)}, show the meetings of ${m.name}`} onClick={() => setOpen(m)}>{formatHours(m.measured.hours)}</button>;
    };
    const columns = [
      { key: 'name', label: 'Member', render: (m) => <span className="time-row-text"><span>{m.name}</span><span className="time-under">{m.email || 'No email'}</span></span> },
      { key: 'role', label: 'Role', phone: false, render: (m) => <span className="time-row-text"><span>{m.role}</span><span className="time-under">{m.dept}</span></span> },
      { key: 'month', label: 'This month', number: true, phone: false, render: (m) => measured(m, 'monthHours') },
      { key: 'all', label: 'All time', number: true, render: (m) => measured(m, 'hours') },
      { key: 'typed', label: 'Entered by hand', number: true, phone: false, render: (m) => (m.hours > 0 ? formatHours(m.hours) : '–') },
      {
        key: 'do', label: 'Actions', hideLabel: true, tight: true,
        render: (m) => (
          <div className="ui-row">
            <Button kind="quiet" icon={Pencil} iconOnly label={`Edit ${m.name}`} onClick={() => setEditing({ member: m })} />
            <Button kind="quiet" icon={Trash2} iconOnly label={`Remove ${m.name}`} onClick={() => remove(m)} />
          </div>
        ),
      },
    ];
    content = (
      <>
        {used.length > 1 && (
          <div role="group" aria-label="Department" className="ui-row">
            {[null, ...used].map((d) => <Button key={d || ''} kind={chosen === d ? 'primary' : 'secondary'} aria-pressed={chosen === d} onClick={() => setDept(d)}>{d || 'Everyone'}</Button>)}
          </div>
        )}
        <Table caption="Team members and their hours in meetings" columns={columns} rows={members.filter((m) => !chosen || m.dept === chosen)} getKey={(m) => m._id} />
        <p className="ui-note">
          {coverage.meetings === 0 ? 'No meeting has taken place yet, so there is nothing to count. '
            : coverage.withEmails === coverage.meetings ? `Counted from all ${coverage.meetings} past meetings. `
              : `Counted from ${coverage.withEmails} of ${coverage.meetings} past meetings. The others do not list anyone's email, so their hours belong to nobody here. `}
          Meetings from Google Calendar have emails. When you add a meeting yourself, tick who was there.
        </p>
      </>
    );
  }

  return (
    <div className="ui-stack">
      <PageHeader
        title="Team" description="How long each person sat in meetings, counted from the meetings that list their email. Months are counted in UTC."
        actions={<Button kind="primary" icon={Plus} onClick={() => setEditing({})}>Add member</Button>}
      />
      {content}
      {editing && <MemberDialog {...editing} departments={[...new Set([...(data?.departments || []), ...used])]} onClose={() => setEditing(null)} onSaved={refresh} />}
      {open && <MemberPanel member={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
