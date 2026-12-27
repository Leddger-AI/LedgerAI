import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Copy, Link2, Plus, Send, Trash2 } from 'lucide-react';
import { Badge, Button, EmptyState, PageHeader, Skeleton, Table, Tabs, toast } from '../ui';
import { api } from '../utils/api.js';
import { kept } from '../utils/server.js';
import { shortDate } from '../app/hiring.js';
import StartChoices from '../forms/StartChoices.jsx';
import { DeleteDialog, PublishDialog } from '../forms/FormDialogs.jsx';
import { kindOf } from '../forms/formModel.js';
import { STATES, answersPageOf, answersText, copyLink, datesOf, duplicate, editorOf, stateInfo, stateOf } from '../forms/formState.js';
import './time.css';

const NONE = {
  draft: ['No drafts', 'A new form is a draft until you publish it.'],
  scheduled: ['Nothing is scheduled', 'When you publish a form, you can choose a date on which it opens.'],
  live: ['No form is live', 'Publish a draft to get a link that people can answer.'],
  ended: ['No form has ended', 'Forms come here when their closing time has passed.'],
};

/** Every form and where it stands. ?show= filters by draft, scheduled, live or ended. */
export default function FormsPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [forms, setForms] = useState(() => kept('/drafts')?.drafts || null);
  const [answers, setAnswers] = useState(() => kept('/drafts/answers')?.answers || null);
  const [failed, setFailed] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [copying, setCopying] = useState(null);

  const load = useCallback(() => {
    api('/drafts').then(({ drafts }) => { setForms(drafts); setFailed(null); }, (e) => setFailed(e.message));
    // The list is of use without the counts, so it does not wait for them.
    api('/drafts/answers').then((r) => setAnswers(r.answers), () => setAnswers('unknown'));
  }, []);
  useEffect(() => { load(); }, [load]);

  const copy = async (form) => {
    setCopying(form.draftId);
    try { navigate(editorOf(await duplicate(form))); } catch (e) { toast(e.message, { tone: 'bad' }); setCopying(null); }
  };
  const answersCell = (form) => {
    if (!answers) return '…';
    if (answers === 'unknown') return <span title="The answers could not be counted">–</span>;
    const count = answers[form.draftId]?.count || 0;
    return count ? <Link className="ui-link" to={answersPageOf(form)} aria-label={`${answersText(count)} to ${form.title}`}>{count.toLocaleString()}</Link> : '0';
  };
  const table = (rows, caption) => (
    <Table
      caption={caption} rows={rows} getKey={(f) => f.draftId}
      columns={[
        { key: 'title', label: 'Form', render: (f) => <span className="time-row-text"><span><Link className="ui-link" to={editorOf(f)}>{f.title || 'Untitled form'}</Link></span><span className="time-under">{[kindOf(f), datesOf(f)].filter(Boolean).join(' · ')}</span></span> },
        { key: 'state', label: 'Status', tight: true, render: (f) => <Badge tone={stateInfo(f).tone}>{stateInfo(f).label}</Badge> },
        { key: 'answers', label: 'Answers', number: true, render: answersCell },
        { key: 'last', label: 'Last answer', tight: true, phone: false, render: (f) => (answers?.[f.draftId] ? shortDate(answers[f.draftId].lastAt) : '–') },
        { key: 'created', label: 'Created', tight: true, phone: false, render: (f) => shortDate(f.createdAt) },
        {
          key: 'actions', label: 'Actions', hideLabel: true, tight: true, phone: false,
          render: (f) => (
            <span className="ui-row">
              {['live', 'scheduled'].includes(stateOf(f)) && <Button kind="quiet" icon={Link2} iconOnly label={`Copy the link of ${f.title}`} onClick={() => copyLink(f)} />}
              {['draft', 'ended'].includes(stateOf(f)) && <Button kind="quiet" icon={Send} iconOnly label={`Publish ${f.title}`} onClick={() => setDialog({ publish: f })} />}
              <Button kind="quiet" icon={Copy} iconOnly label={`Duplicate ${f.title}`} busy={copying === f.draftId} onClick={() => copy(f)} />
              <Button kind="quiet" icon={Trash2} iconOnly label={`Delete ${f.title}`} onClick={() => setDialog({ remove: f })} />
            </span>
          ),
        },
      ]}
    />
  );

  let content;
  if (failed && !forms) content = <EmptyState tone="bad" title="Your forms could not be loaded" action={<Button onClick={load}>Try again</Button>}>{failed}</EmptyState>;
  else if (!forms) content = <Skeleton label="Loading forms" lines={6} />;
  else if (!forms.length) content = <><p>You have no forms yet. Start from one of these; nothing is saved until you change something.</p><StartChoices /></>;
  else {
    const show = STATES.some((s) => s.id === params.get('show')) ? params.get('show') : 'all';
    content = (
      <Tabs
        label="Show" value={show} onChange={(id) => setParams(id === 'all' ? {} : { show: id }, { replace: true })}
        tabs={[{ id: 'all', label: 'All' }, ...STATES].map(({ id, label }) => {
          const rows = id === 'all' ? forms : forms.filter((f) => stateOf(f) === id);
          return {
            id, label: `${label} (${rows.length})`,
            content: rows.length ? table(rows, `${label === 'All' ? 'All forms' : `Forms: ${label.toLowerCase()}`}, newest first`) : <EmptyState title={NONE[id][0]}>{NONE[id][1]}</EmptyState>,
          };
        })}
      />
    );
  }

  return (
    <div className="ui-stack">
      <PageHeader title="Forms" description="Collect applications, reviews and anything else through a link." actions={<Button kind="primary" icon={Plus} to="/dashboard/forms/builder">New form</Button>} />
      {content}
      {dialog?.publish && <PublishDialog form={dialog.publish} onDone={(draft) => setForms((all) => all.map((f) => (f.draftId === draft.draftId ? draft : f)))} onClose={() => setDialog(null)} />}
      {dialog?.remove && <DeleteDialog form={dialog.remove} onDone={() => setForms((all) => all.filter((f) => f !== dialog.remove))} onClose={() => setDialog(null)} />}
    </div>
  );
}
