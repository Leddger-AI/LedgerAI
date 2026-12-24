import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Link2, Plus, Search, Users } from 'lucide-react';
import { Badge, Button, EmptyState, Field, PageHeader, SidePanel, Skeleton, Table, Tabs, toast } from '../ui';
import CandidatePanel, { Answers } from '../components/CandidatePanel.jsx';
import { api } from '../utils/api.js';
import { blockToField, migrateToBlocks } from '../utils/formSchema.js';
import { STAGES, byTime, dayAndTime, isClosed, isUpcoming, nameOf, shortDate, stageLabel } from '../app/hiring.js';
import './time.css';
import './hiring.css';

const COLUMNS = STAGES.slice(0, 5);
const MOST = 500; // the server sends at most this many
const toneOf = (status) => ({ hired: 'good', needs_contact_review: 'warn' }[status] || 'plain');
const columnOf = (c) => (c.status === 'needs_contact_review' ? 'new' : c.status);
// Only an active form accepts answers; the link of another one shows an error.
const isLive = (form) => form.status === 'active' && !(form.expiresAt && new Date(form.expiresAt) <= new Date());

/** Cards by stage. Drag a card with a mouse, or open it and choose its status. */
function Board({ people, hrefOf, onStatus }) {
  const [over, setOver] = useState(null);
  const drop = (stage) => (e) => {
    e.preventDefault();
    setOver(null);
    const person = people.find((c) => c.id === e.dataTransfer.getData('text/x-candidate'));
    if (person && columnOf(person) !== stage) onStatus(person, stage);
  };
  return (
    <div className="hire-board" role="group" aria-label="Candidates by stage" tabIndex={0}>
      {COLUMNS.map(({ id, label }) => {
        const list = people.filter((c) => columnOf(c) === id);
        return (
          <section
            key={id} aria-label={label} className="hire-column" data-over={over === id || undefined}
            onDragOver={(e) => { if (e.dataTransfer.types.includes('text/x-candidate')) { e.preventDefault(); setOver(id); } }}
            onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(null); }}
            onDrop={drop(id)}
          >
            <h2>{label} <span>{list.length}</span></h2>
            <ul>
              {list.map((c) => (
                <li key={c.id}>
                  <Link to={hrefOf(c)} className="hire-card" onDragStart={(e) => { e.dataTransfer.setData('text/x-candidate', c.id); e.dataTransfer.effectAllowed = 'move'; }}>
                    <strong>{nameOf(c)}</strong>
                    {c.form && <span>{c.form}</span>}
                    <span>{c.next ? `Interview ${dayAndTime(c.next.scheduledAt)}` : `Added ${shortDate(c.createdAt)}`}</span>
                    {c.status === 'needs_contact_review' && <Badge tone="warn">Email missing</Badge>}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function PeopleTable({ people, hrefOf, caption }) {
  return (
    <Table
      caption={caption} rows={people} getKey={(c) => c.id}
      columns={[
        { key: 'name', label: 'Candidate', render: (c) => <span className="time-row-text"><span><Link className="ui-link" to={hrefOf(c)}>{nameOf(c)}</Link></span>{c.name && <span className="time-under">{c.email || 'No email'}</span>}</span> },
        { key: 'form', label: 'Applied with', phone: false, render: (c) => c.form || '–' },
        { key: 'next', label: 'Next interview', phone: false, render: (c) => (c.next ? dayAndTime(c.next.scheduledAt) : '–') },
        { key: 'status', label: 'Status', tight: true, render: (c) => <Badge tone={toneOf(c.status)}>{stageLabel(c.status)}</Badge> },
        { key: 'added', label: 'Added', tight: true, phone: false, render: (c) => shortDate(c.createdAt) },
      ]}
    />
  );
}

function Forms({ forms, answersOf }) {
  const copy = (form) => {
    const link = `${window.location.origin}/form/${encodeURIComponent(form.title)}/${form.draftId}`;
    (navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject(new Error('no clipboard')))
      .then(() => toast(`Link copied: ${form.title}.`), () => toast(`The link could not be copied. It is ${link}`, { tone: 'bad' }));
  };
  if (!forms.length) return <EmptyState title="No forms yet" action={<Button to="/dashboard/templates/student">Create a form</Button>}>People apply through a form. Each answer to a student form becomes a candidate.</EmptyState>;
  const kinds = { student: 'Student form', employee: 'Employee form', team: 'Team form' };
  return (
    <Table
      caption="Forms" rows={forms} getKey={(f) => f.draftId}
      columns={[
        { key: 'title', label: 'Form', render: (f) => <span className="time-row-text"><span><Link className="ui-link" to={`/dashboard/templates/studio?draft=${f.draftId}`}>{f.title || 'Untitled form'}</Link></span><span className="time-under">{kinds[f.templateType] || 'Form'}</span></span> },
        { key: 'status', label: 'Status', tight: true, render: (f) => (isLive(f) ? <Badge tone="good">Open</Badge> : <Badge>{f.status === 'active' ? 'Expired' : (f.status || 'draft').replace(/^./, (x) => x.toUpperCase())}</Badge>) },
        { key: 'answers', label: 'Answers', number: true, render: (f) => answersOf(f.draftId).toLocaleString() },
        { key: 'link', label: 'Link', hideLabel: true, tight: true, render: (f) => isLive(f) && <Button kind="quiet" icon={Link2} iconOnly label={`Copy the link of ${f.title}`} onClick={() => copy(f)} /> },
      ]}
    />
  );
}

/** Candidates from application to offer. ?candidate=<id> opens one beside the list. */
export default function SourcingPage() {
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(null);
  const [typed, setTyped] = useState('');
  const [narrow] = useState(() => window.matchMedia('(max-width: 767px)').matches);
  const [answer, setAnswer] = useState(null);

  const load = useCallback(() => Promise.all(['/candidates', '/submissions', '/drafts', '/interviews'].map((path) => api(path))).then(
    ([{ candidates }, { submissions }, { drafts }, { interviews }]) => { setData({ candidates, submissions, forms: drafts, interviews }); setFailed(null); },
    (e) => setFailed(e.message),
  ), []);
  useEffect(() => { load(); }, [load]);

  const people = useMemo(() => {
    if (!data) return [];
    const coming = data.interviews.filter((i) => isUpcoming(i)).sort(byTime);
    return data.candidates.map((c) => ({
      ...c,
      form: data.submissions.find((s) => s.candidateId === c.id)?.title, // newest first
      next: coming.find((i) => i.candidateId === c.id),
    }));
  }, [data]);

  const openId = params.get('candidate');
  const tab = ['forms', 'answers'].includes(params.get('tab')) ? params.get('tab') : 'candidates';
  const view = ['board', 'list'].includes(params.get('view')) ? params.get('view') : narrow ? 'list' : 'board';
  const withParams = (values) => {
    const next = new URLSearchParams(params);
    Object.entries(values).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)));
    return next;
  };
  const go = (values) => setParams(withParams(values), { replace: true });
  const hrefOf = (c) => `/dashboard/sourcing?${withParams({ candidate: c.id })}`;

  const show = (id, status) => setData((d) => d && ({ ...d, candidates: d.candidates.map((c) => (c.id === id ? { ...c, status } : c)) }));
  const setStatus = async (person, status, undoing = false) => {
    show(person.id, status);
    try {
      await api(`/candidates/${person.id}`, { method: 'PATCH', body: { status } });
      if (!undoing) toast(`${nameOf(person)}: ${stageLabel(status)}`, { undo: () => setStatus({ ...person, status }, person.status, true) });
    } catch (e) {
      show(person.id, person.status);
      toast(e.message, { tone: 'bad' });
    }
  };
  const setInterview = (changed) => setData((d) => d && ({ ...d, interviews: [...d.interviews.filter((i) => i._id !== changed._id), changed] }));
  const labelOf = (draftId, key) => {
    const form = data?.forms.find((f) => f.draftId === draftId);
    if (!form) return key;
    try {
      return migrateToBlocks(form.templateType || 'student', form.config || {}).blocks.map(blockToField).find((f) => f.id === key)?.label || key;
    } catch { return key; }
  };

  let content;
  if (failed && !data) content = <EmptyState tone="bad" title="Candidates could not be loaded" action={<Button onClick={load}>Try again</Button>}>{failed}</EmptyState>;
  else if (!data) content = <Skeleton label="Loading candidates" lines={6} />;
  else {
    const words = typed.toLowerCase().split(/\s+/).filter(Boolean);
    const found = people.filter((c) => words.every((w) => `${c.name || ''} ${c.email || ''} ${c.form || ''}`.toLowerCase().includes(w)));
    const closed = found.filter(isClosed);
    const others = data.submissions.filter((s) => !s.candidateId);
    const candidates = people.length === 0 ? (
      <EmptyState icon={Users} title="No candidates yet" action={<Button to="/dashboard/templates/student">Create a form</Button>}>
        Share the link of a student form. Everyone who fills it in appears here.
      </EmptyState>
    ) : (
      <div className="ui-stack">
        <div className="ui-toolbar hire-toolbar">
          <Field label="Search candidates" hideLabel type="search" icon={Search} placeholder="Name, email or form" value={typed} onChange={(e) => setTyped(e.target.value)} />
          <div className="ui-row" role="group" aria-label="View">
            {['board', 'list'].map((v) => <Button key={v} kind={v === view ? 'secondary' : 'quiet'} aria-pressed={v === view} onClick={() => go({ view: v })}>{v === 'board' ? 'Board' : 'List'}</Button>)}
          </div>
        </div>
        {found.length === 0 && <EmptyState title={`Nobody matches “${typed.trim()}”`} action={<Button onClick={() => setTyped('')}>Show everyone</Button>} />}
        {found.length > 0 && view === 'list' && <PeopleTable people={found} hrefOf={hrefOf} caption="Candidates, last changed first" />}
        {found.length > 0 && view === 'board' && (
          <>
            <Board people={found} hrefOf={hrefOf} onStatus={setStatus} />
            {closed.length > 0 && (
              <details className="hire-closed">
                <summary>Rejected and withdrawn ({closed.length})</summary>
                <PeopleTable people={closed} hrefOf={hrefOf} caption="Rejected and withdrawn candidates" />
              </details>
            )}
          </>
        )}
        {people.length >= MOST && <p className="ui-note">These are the {MOST} candidates that changed last.</p>}
      </div>
    );
    content = (
      <Tabs
        label="Sourcing" value={tab} onChange={(id) => go({ tab: id === 'candidates' ? null : id })}
        tabs={[
          { id: 'candidates', label: `Candidates (${people.length})`, content: candidates },
          { id: 'forms', label: `Forms (${data.forms.length})`, content: <Forms forms={data.forms} answersOf={(id) => data.submissions.filter((s) => s.draftId === id).length} /> },
          {
            id: 'answers', label: `Other answers (${others.length})`,
            content: others.length === 0 ? <EmptyState title="No other answers">Answers to employee and team forms appear here. They do not become candidates.</EmptyState> : (
              <Table
                caption="Answers that are not from candidates, newest first" rows={others} getKey={(s) => s.submissionId}
                columns={[
                  { key: 'form', label: 'Form', render: (s) => s.title },
                  { key: 'when', label: 'Received', tight: true, render: (s) => shortDate(s.submittedAt) },
                  { key: 'open', label: 'Answers', hideLabel: true, tight: true, render: (s) => <Button kind="quiet" aria-label={`Open the answers to ${s.title}, ${shortDate(s.submittedAt)}`} onClick={() => setAnswer(s)}>Open</Button> },
                ]}
              />
            ),
          },
        ]}
      />
    );
  }

  return (
    <div className="ui-stack">
      <PageHeader title="Sourcing" description="Everyone who applied, from the first answer to the offer." actions={<Button kind="primary" icon={Plus} to="/dashboard/templates/student">New form</Button>} />
      {content}
      {openId && (
        <CandidatePanel
          key={openId} id={openId} status={people.find((c) => c.id === openId)?.status} labelOf={labelOf}
          onStatus={setStatus} onMoved={(status) => show(openId, status)} onInterview={setInterview} onClose={() => go({ candidate: null })}
        />
      )}
      {answer && (
        <SidePanel title={answer.title} onClose={() => setAnswer(null)}>
          <p>Received {dayAndTime(answer.submittedAt)}</p>
          <Answers data={answer.submittedData} labelOf={(key) => labelOf(answer.draftId, key)} />
        </SidePanel>
      )}
    </div>
  );
}
