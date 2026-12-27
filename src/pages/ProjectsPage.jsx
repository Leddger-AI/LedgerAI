import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Briefcase, Pencil, Plus, Trash2 } from 'lucide-react';
import { Badge, Button, Card, Dialog, EmptyState, Field, PageHeader, Select, Skeleton, Stat, Table, toast } from '../ui';
import BudgetBar from '../components/BudgetBar.jsx';
import ProjectForm from '../components/ProjectForm.jsx';
import { api } from '../utils/api.js';
import { kept } from '../utils/server.js';
import { budgetState, formatHours, formatLength, hoursFor, partsOf, projectUse } from '../app/meetingTime.js';
import './time.css';

const ROWS = 25;
const addressOf = (p) => `/dashboard/projects?project=${p._id}`;
const dayOf = (m) => {
  const d = new Date(m.start_time || NaN);
  if (Number.isNaN(d.getTime())) return 'No date';
  return d.toLocaleDateString([], { day: 'numeric', month: 'short', ...(d.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) });
};

/** This month's use of the budget, in the words the Time budgets page uses. */
function budgetUse({ budget, monthHours }) {
  if (!(budget > 0)) return null;
  const pct = Math.floor((monthHours / budget) * 100 + 1e-9);
  const [tone, text] = budgetState({ pct, usedHours: monthHours, monthlyHours: budget });
  return { pct, tone, text };
}

function ProjectDialog({ project, onClose, onSaved }) {
  const [form, setForm] = useState({
    name: project?.name || '', code: project?.code || '', lead: project?.lead || '', description: project?.description || '',
    hours: project?.budget ? String(project.budget) : '', status: project?.status || 'Active',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const set = (k) => ({ value: form[k], onChange: (e) => setForm({ ...form, [k]: e.target.value }) });
  const submit = async (e) => {
    e.preventDefault();
    const { hours, status, ...rest } = form;
    const body = { ...rest, ...(project && { status }), ...((project || hours) && { monthlyHours: Number(hours) || 0 }) };
    setBusy(true);
    setError(null);
    try {
      const saved = await api(project ? `/projects/${project._id}` : '/projects', { method: project ? 'PATCH' : 'POST', body });
      await onSaved(saved.project);
      onClose();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };
  return (
    <Dialog title={project ? `Edit ${project.name}` : 'New project'} onClose={onClose} busy={busy} error={error}>
      <form className="ui-stack" onSubmit={submit}>
        <Field label="Name" required placeholder="e.g. Website redesign" data-autofocus hint={project && 'Its meetings and time budget keep the project when you rename it.'} {...set('name')} />
        <Field label="Code" required placeholder="e.g. WEB-01" {...set('code')} />
        <Field label="Lead (optional)" placeholder="Who owns it" {...set('lead')} />
        <Field label="Monthly time budget (hours, optional)" type="number" min="0" step="0.5" inputMode="decimal" {...set('hours')} />
        {project && <Select label="Status" options={['Active', 'Paused', 'Archived'].map((v) => ({ value: v, label: v }))} hint="An archived project keeps its hours but is no longer offered for meetings." {...set('status')} />}
        <Field label="Description (optional)" multiline {...set('description')} />
        <div className="ui-dialog-actions">
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" kind="primary" busy={busy}>Save project</Button>
        </div>
      </form>
    </Dialog>
  );
}

const StatusBadge = ({ status }) => (status && status !== 'Active' ? <Badge>{status}</Badge> : null);

function ProjectList({ projects, meetings }) {
  const columns = [
    {
      key: 'name', label: 'Project',
      render: (p) => (
        <span className="time-row-text">
          <span><Link className="ui-link" to={addressOf(p)}>{p.name}</Link> <StatusBadge status={p.status} /></span>
          <span className="time-under">{[p.code, p.lead].filter(Boolean).join(' · ')}</span>
        </span>
      ),
    },
    {
      key: 'month', label: 'This month',
      render: (p) => {
        const use = budgetUse(p);
        return (
          <div className="time-use">
            <span>{formatHours(p.monthHours)}{use && ` of ${formatHours(p.budget)}`}</span>
            {use && use.tone !== 'good' && <Badge tone={use.tone}>{use.text}</Badge>}
            {use && <BudgetBar {...use} />}
          </div>
        );
      },
    },
    { key: 'hours', label: 'All time', number: true, phone: false, render: (p) => formatHours(p.hours) },
    { key: 'count', label: 'Meetings', number: true, phone: false, render: (p) => p.list.length.toLocaleString() },
  ];
  const rows = projects.map((p) => ({ ...p, ...projectUse(meetings, p.name) }))
    .sort((a, b) => b.monthHours - a.monthHours || b.hours - a.hours || a.name.localeCompare(b.name));
  return <Table caption="Projects, most meeting time this month first" columns={columns} rows={rows} getKey={(p) => p._id} />;
}

function ProjectDetail({ project, names, meetings, onEdit, onDelete, onDecide }) {
  const [shown, setShown] = useState(ROWS);
  const [moving, setMoving] = useState(null);
  const { list, hours, monthHours } = projectUse(meetings, project.name);
  const use = budgetUse({ budget: project.budget, monthHours });
  const columns = [
    { key: 'title', label: 'Meeting', render: (m) => m.title || 'Untitled meeting' },
    { key: 'day', label: 'Date', tight: true, render: dayOf },
    { key: 'length', label: 'Length', tight: true, phone: false, render: (m) => formatLength(m.minutes) },
    { key: 'people', label: 'People', number: true, phone: false, render: (m) => m.attendeeCount || 1 },
    {
      key: 'hours', label: 'Person-hours', number: true,
      render: (m) => {
        const { pct } = partsOf(m).find((p) => p.project === project.name);
        return <>{formatHours(hoursFor(m, project.name))}{pct < 100 && <span className="time-under"> ({pct}%)</span>}</>;
      },
    },
    { key: 'move', label: 'Change project', hideLabel: true, tight: true, render: (m) => <Button kind="quiet" icon={Pencil} iconOnly label={`Change project of ${m.title || 'Untitled meeting'}`} onClick={() => setMoving(m)} /> },
  ];
  return (
    <div className="ui-stack">
      <div><Link className="ui-link time-back" to="/dashboard/projects"><ArrowLeft size={14} aria-hidden="true" /> All projects</Link></div>
      <PageHeader
        title={project.name}
        description={<>{[project.code, project.lead && `led by ${project.lead}`].filter(Boolean).join(' · ')} <StatusBadge status={project.status} /></>}
        actions={(
          <>
            {list.length === 0 && <Button kind="quiet" icon={Trash2} onClick={onDelete}>Delete</Button>}
            <Button icon={Pencil} onClick={onEdit}>Edit project</Button>
          </>
        )}
      />
      {project.description && <p className="time-about">{project.description}</p>}
      <Card>
        <div className="time-stats">
          <Stat label="This month" value={formatHours(monthHours)} note={use ? `of ${formatHours(project.budget)} (counted in UTC)` : 'No time budget is set'} />
          <Stat label="All time" value={formatHours(hours)} />
          <Stat label="Meetings" value={list.length.toLocaleString()} />
        </div>
        {use && <div className="time-use time-use-wide"><Badge tone={use.tone}>{use.text}</Badge><BudgetBar {...use} /></div>}
      </Card>
      {list.length === 0 ? (
        <EmptyState title="No meetings yet" action={<Button to="/dashboard/attribution">Open the attribution queue</Button>}>
          Choose this project when you add a meeting, or give it a meeting from the queue.
        </EmptyState>
      ) : (
        <>
          <Table caption={`Meetings of ${project.name}, newest first`} columns={columns} rows={list.slice(0, shown)} getKey={(m) => m.id} />
          {list.length > shown && <div><Button onClick={() => setShown(shown + ROWS)}>Show {Math.min(ROWS, list.length - shown)} more of {list.length}</Button></div>}
        </>
      )}
      {moving && (
        <Dialog title={moving.title || 'Untitled meeting'} onClose={() => setMoving(null)}>
          <ProjectForm meeting={moving} names={names} split={Boolean(moving.split)} onChoose={(choice) => { setMoving(null); onDecide(moving, choice); }} onCancel={() => setMoving(null)} />
        </Dialog>
      )}
    </div>
  );
}

/** Every project with the meeting time it uses. One project is at ?project=<id>. */
export default function ProjectsPage({ meetings, onDecide, onMeetingsChanged }) {
  const [params, setParams] = useSearchParams();
  const wanted = params.get('project');
  const [projects, setProjects] = useState(() => kept('/projects')?.projects || null);
  const [failed, setFailed] = useState(null);
  const [editing, setEditing] = useState(null); // {} for a new one, or { project }
  const [archived, setArchived] = useState(false);

  const refresh = useCallback(() => api('/projects').then((d) => { setProjects(d.projects); setFailed(null); }, (e) => setFailed(e.message)), []);
  useEffect(() => { refresh(); }, [refresh]);

  const saved = async (project) => {
    await refresh();
    // The server moved the meetings along with a new name.
    if (editing.project && editing.project.name !== project.name) await onMeetingsChanged();
    toast(`${editing.project ? 'Saved' : 'Created'}: ${project.name}.`);
  };
  const remove = async (project) => {
    try {
      await api(`/projects/${project._id}`, { method: 'DELETE' });
      setParams({}, { replace: true });
      const { name, code, lead, description, status, budget } = project;
      toast(`Deleted: ${name}.`, {
        undo: () => api('/projects', { method: 'POST', body: { name, code, lead, description, status, monthlyHours: budget } })
          .then(refresh, (e) => toast(e.message, { tone: 'bad' })),
      });
    } catch (e) {
      toast(e.message, { tone: 'bad' });
    }
    refresh();
  };

  const dialog = editing && <ProjectDialog {...editing} onClose={() => setEditing(null)} onSaved={saved} />;
  const project = wanted && projects?.find((p) => p._id === wanted);
  if (project) {
    return (
      <>
        <ProjectDetail
          key={project._id} project={project} names={projects.filter((p) => p.status !== 'Archived').map((p) => p.name).sort((a, b) => a.localeCompare(b))}
          meetings={meetings} onEdit={() => setEditing({ project })} onDelete={() => remove(project)} onDecide={onDecide}
        />
        {dialog}
      </>
    );
  }

  const add = <Button kind="primary" icon={Plus} onClick={() => setEditing({})}>New project</Button>;
  const inArchive = projects?.filter((p) => p.status === 'Archived') || [];
  const listed = archived ? inArchive : projects?.filter((p) => p.status !== 'Archived') || [];
  let content;
  if (failed && !projects) content = <EmptyState tone="bad" title="Projects could not be loaded" action={<Button onClick={refresh}>Try again</Button>}>{failed}</EmptyState>;
  else if (!projects) content = <Skeleton label="Loading projects" />;
  else if (wanted) content = <EmptyState title="This project does not exist" action={<Button to="/dashboard/projects">All projects</Button>}>It may have been deleted.</EmptyState>;
  else if (projects.length === 0) content = <EmptyState icon={Briefcase} title="No projects yet">Create one to group meetings and see how much time they take.</EmptyState>;
  else {
    content = (
      <>
        {listed.length ? <ProjectList projects={listed} meetings={meetings} /> : <EmptyState title={archived ? 'The archive is empty' : 'Every project is archived'} />}
        {(inArchive.length > 0 || archived) && <div><Button kind="quiet" aria-pressed={archived} onClick={() => setArchived(!archived)}>{archived ? 'Show current projects' : `Show archived projects (${inArchive.length})`}</Button></div>}
      </>
    );
  }
  return (
    <div className="ui-stack">
      <PageHeader title="Projects" description="What meeting time is spent on, in person-hours. Open a project to see its meetings." actions={add} />
      {content}
      {dialog}
    </div>
  );
}
