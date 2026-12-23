import { useCallback, useEffect, useMemo, useState } from 'react';
import { Archive, ArchiveRestore, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import Modal, { CloseButton } from './components/Modal.jsx';
import { api, timeZone } from './utils/api.js';
import { confirmAction, showError, showSuccess } from './utils/feedback.js';
import { duration, money } from './utils/meetings.js';
import './pages/HomePages.css';

function ProjectForm({ project, budget, onClose, onSaved }) {
  const [form, setForm] = useState({
    name: project?.name || '', code: project?.code || '', lead: project?.lead || '', description: project?.description || '',
    keywords: (project?.keywords || []).join(', '), cap: budget?.monthlyCap ? String(budget.monthlyCap) : '',
  });
  const [saving, setSaving] = useState(false);
  const field = (name) => ({ value: form[name], onChange: (event) => setForm({ ...form, [name]: event.target.value }) });

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      const body = { name: form.name, code: form.code, lead: form.lead, description: form.description, keywords: form.keywords.split(',').map((word) => word.trim()).filter(Boolean) };
      const { project: saved, tagged } = await api(project ? `/projects/${project.id}` : '/projects', { method: project ? 'PUT' : 'POST', body });
      const cap = Number(form.cap) || 0;
      if (cap > 0 && cap !== budget?.monthlyCap) await api('/budgets', { method: 'POST', body: { project: saved.name, monthlyCap: cap } });
      if (!cap && budget?.budgetId) await api(`/budgets/${budget.budgetId}`, { method: 'DELETE' });
      showSuccess(tagged ? `Project saved. ${tagged} waiting ${tagged === 1 ? 'meeting was' : 'meetings were'} added to a project.` : 'Project saved.');
      onSaved();
    } catch (error) {
      showError(error.message);
      setSaving(false);
    }
  };

  return (
    <Modal label={project ? `Edit ${project.name}` : 'New project'} onClose={onClose}>
      <form className="glass-panel modal-content cost-form" onSubmit={save}>
        <div className="modal-header">
          <h3 className="modal-title">{project ? 'Edit project' : 'New project'}</h3>
          <CloseButton className="modal-close-btn" onClick={onClose} />
        </div>
        <label>Name<input className="home-input" required maxLength={120} data-autofocus {...field('name')} /></label>
        <label>Keywords, separated by commas
          <input className="home-input" placeholder="homepage, checkout" {...field('keywords')} />
          <span className="cost-hint">A meeting with one of these words in its title is added to this project.</span>
        </label>
        <div className="cost-form-row">
          <label>Code<input className="home-input" maxLength={40} {...field('code')} /></label>
          <label>Lead<input className="home-input" maxLength={200} {...field('lead')} /></label>
          <label>Monthly cap ($)<input className="home-input" type="number" min="0" step="0.01" placeholder="No cap" {...field('cap')} /></label>
        </div>
        <label>Description<textarea className="home-input" rows={3} maxLength={1000} {...field('description')} /></label>
        <div className="modal-footer">
          <button type="button" className="home-btn" onClick={onClose}>Cancel</button>
          <button type="submit" className="home-btn primary" disabled={saving}>{saving && <Loader2 size={14} className="spin" />} Save project</button>
        </div>
      </form>
    </Modal>
  );
}

export default function ProjectsView({ meetings, projects, onChanged }) {
  const [editing, setEditing] = useState(null); // a project, or 'new'
  const [rows, setRows] = useState(new Map());
  const [showArchived, setShowArchived] = useState(false);

  const loadMonth = useCallback(async () => {
    try {
      const overview = await api(`/budgets/overview?timeZone=${encodeURIComponent(timeZone())}`);
      setRows(new Map(overview.rows.map((row) => [row.project, row])));
    } catch (error) {
      showError(error.message);
    }
  }, []);
  useEffect(() => { loadMonth(); }, [loadMonth, meetings, projects]);

  const totals = useMemo(() => {
    const all = new Map();
    for (const meeting of meetings.filter((item) => !item.isPlanned)) {
      for (const { project, cost, pct } of meeting.projectCosts) {
        const total = all.get(project) || { cost: 0, minutes: 0, count: 0 };
        all.set(project, { cost: total.cost + cost, minutes: total.minutes + (meeting.minutes * pct) / 100, count: total.count + 1 });
      }
    }
    return all;
  }, [meetings]);

  const change = async (action, done) => {
    try { await action(); showSuccess(done); onChanged(); }
    catch (error) { showError(error.message); }
  };
  const archive = (project) => change(
    () => api(`/projects/${project.id}`, { method: 'PUT', body: { status: project.status === 'active' ? 'archived' : 'active' } }),
    project.status === 'active' ? 'Project archived. Its history stays.' : 'Project restored.',
  );
  const remove = async (project) => {
    if (await confirmAction({ title: `Delete ${project.name}?`, message: 'It has no meetings, so no costs are lost. Its monthly cap is deleted too.', confirmLabel: 'Delete' })) {
      change(() => api(`/projects/${project.id}`, { method: 'DELETE' }), 'Project deleted.');
    }
  };

  const archived = projects.filter((project) => project.status !== 'active');
  const shown = projects.filter((project) => showArchived || project.status === 'active');
  const hasMeetings = new Set(meetings.flatMap((meeting) => meeting.projectCosts.map((part) => part.project)));

  return (
    <div className="home-page">
      <div className="home-head cost-head">
        <div>
          <h2>Projects</h2>
          <p>What each project spends on meetings.</p>
        </div>
        <button type="button" className="home-btn primary" onClick={() => setEditing('new')}><Plus size={14} /> New project</button>
      </div>

      {shown.length === 0 ? (
        <div className="home-card home-empty">
          <p>No projects yet. Add one with a few keywords, and matching meetings are added to it for you.</p>
        </div>
      ) : (
        <div className="project-grid">
          {shown.map((project) => {
            const { spent = 0, planned = 0, monthlyCap = 0, pct = 0 } = rows.get(project.name) || {};
            const total = totals.get(project.name) || { cost: 0, minutes: 0, count: 0 };
            const tone = pct >= 100 ? 'red' : pct >= 80 ? 'amber' : '';
            return (
              <article key={project.id} className="home-card project-card" aria-label={project.name}>
                <div>
                  <h3>{project.name}</h3>
                  <p className="home-meta">{[project.code, project.lead && `Lead: ${project.lead}`, project.status !== 'active' && 'Archived'].filter(Boolean).join(' · ')}</p>
                </div>
                {project.description && <p className="cost-note">{project.description}</p>}
                <div>
                  <p className="home-title">{money(spent)}{monthlyCap > 0 && ` of ${money(monthlyCap)}`} this month</p>
                  {planned > 0 && <p className="home-meta">{money(planned)} more is planned</p>}
                  {monthlyCap > 0 && <div className="home-bar" role="img" aria-label={`${pct}% of the monthly cap`}><div className={`home-fill ${tone}`} style={{ width: `${Math.min(100, pct)}%` }} /></div>}
                </div>
                <p className="home-meta">All time: {money(total.cost)} · {total.count} {total.count === 1 ? 'meeting' : 'meetings'} · {duration(total.minutes)}</p>
                {project.keywords?.length > 0 && <div className="project-words">{project.keywords.map((word) => <span key={word} className="home-chip teal">{word}</span>)}</div>}
                <div className="home-actions">
                  <button type="button" className="home-btn" aria-label={`Edit ${project.name}`} onClick={() => setEditing(project)}><Pencil size={14} /> Edit</button>
                  <button type="button" className="home-btn" aria-label={`${project.status === 'active' ? 'Archive' : 'Restore'} ${project.name}`} onClick={() => archive(project)}>
                    {project.status === 'active' ? <><Archive size={14} /> Archive</> : <><ArchiveRestore size={14} /> Restore</>}
                  </button>
                  {!hasMeetings.has(project.name) && <button type="button" className="home-btn" aria-label={`Delete ${project.name}`} onClick={() => remove(project)}><Trash2 size={14} /></button>}
                </div>
              </article>
            );
          })}
        </div>
      )}
      {archived.length > 0 && <div><button type="button" className="home-btn" aria-pressed={showArchived} onClick={() => setShowArchived(!showArchived)}>{showArchived ? 'Hide' : 'Show'} archived ({archived.length})</button></div>}

      {editing && (
        <ProjectForm
          project={editing === 'new' ? null : editing}
          budget={editing === 'new' ? null : rows.get(editing.name)}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); onChanged(); }}
        />
      )}
    </div>
  );
}
