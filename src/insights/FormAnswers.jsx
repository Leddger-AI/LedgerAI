import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, Download } from 'lucide-react';
import { Badge, Bars, Button, Card, ChartCard, Columns, EmptyState, GitHub, PageHeader, SidePanel, Skeleton, Table, toast } from '../ui';
import { shortDate } from '../app/hiring.js';
import { answersText, editorOf, moment } from '../forms/formState.js';
import { api } from '../utils/api.js';
import { useApi } from '../utils/useApi.js';
import DownloadDialog from './DownloadDialog.jsx';
import { formState, nameOf, valueOf } from './formInsights.js';

const PAGE = 20;
const GITHUB = ['githubUsername', 'github', 'githubUrl'];

/** The answers to one question that can be counted: a rating or a choice. */
function Question({ title, stats }) {
  const table = (label, items) => ({ rows: items, getKey: (i) => i.key, columns: [{ key: 'name', label, render: (i) => i.name }, { key: 'n', label: 'Answers', number: true, render: (i) => i.value }] });
  if (stats.distribution) {
    const items = Object.entries(stats.distribution).map(([n, count]) => ({ key: n, label: n, name: `${n} of ${stats.outOf}`, value: count, text: count.toLocaleString() }));
    return (
      <ChartCard title={title} summary={`${stats.avg.toLocaleString()} out of ${stats.outOf} on average, from ${answersText(stats.totalFilled)}. The lowest is ${stats.min}, the highest ${stats.max}.`} table={table('Rating', items)}>
        <Columns label={`Answers per rating: ${title}`} items={items} everyValue />
      </ChartCard>
    );
  }
  const items = stats.choices.map(({ label, count }) => ({ key: label, name: label, value: count, text: `${count.toLocaleString()} of ${stats.totalFilled}` }));
  const most = Math.max(...items.map((i) => i.value));
  const top = items.filter((i) => i.value === most);
  return (
    <ChartCard title={title} summary={top.length === 1 ? `Chosen most: ${top[0].name}, ${top[0].text}.` : undefined} table={table('Choice', items)}>
      <Bars items={items} max={stats.totalFilled} />
    </ChartCard>
  );
}

/** Roles and languages, read from the public GitHub profiles people named. */
function GitHubProfiles({ id }) {
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const load = async () => {
    setBusy(true);
    try { setData(await api(`/analytics/templates/${id}/github`)); } catch (e) { toast(e.message, { tone: 'bad' }); } finally { setBusy(false); }
  };
  return (
    <Card title="GitHub profiles" icon={GitHub} actions={!data && <Button busy={busy} onClick={load}>Read the profiles</Button>}>
      {!data && <p className="ui-note">Shows the likely role and the languages of everybody who gave a GitHub name, from their public repositories.</p>}
      {data && !data.hasGithubData && <p>Nobody gave a GitHub name.</p>}
      {data?.hasGithubData && (
        <div className="ui-stack">
          {data.roleDistribution.length > 0 && <Bars items={data.roleDistribution.map((r) => ({ name: r.role, value: r.count, text: `${r.count} of ${data.totalProfiles}` }))} max={data.totalProfiles} />}
          {data.topLanguages.length > 0 && <p>Languages used most: {data.topLanguages.map((l) => `${l.name} (${l.count})`).join(', ')}.</p>}
          <Table
            caption="GitHub profiles" rows={data.profiles} getKey={(p) => p.username}
            columns={[
              { key: 'name', label: 'Name', render: (p) => <a className="ui-link" href={`https://github.com/${encodeURIComponent(p.username)}`} target="_blank" rel="noopener noreferrer">{p.username}</a> },
              { key: 'role', label: 'Role', render: (p) => p.error || p.role },
              { key: 'language', label: 'Language', phone: false, render: (p) => p.topLanguage || '–' },
              { key: 'repos', label: 'Repositories', number: true, phone: false, render: (p) => p.repoCount ?? '–' },
              { key: 'stars', label: 'Stars', number: true, phone: false, render: (p) => p.stars ?? '–' },
            ]}
          />
        </div>
      )}
    </Card>
  );
}

/** One form: who answered what, and each answer. `ready` when the answers are up to date. */
export default function FormAnswers({ id, ready }) {
  const path = `/analytics/templates/${encodeURIComponent(id)}`;
  const [shown, setShown] = useState(PAGE);
  const { data: detail, failed, status, reload } = useApi(ready ? path : null);
  const { data: list, failed: listFailed, reload: reloadList } = useApi(ready ? `${path}/submissions?limit=${shown}` : null);
  const [dialog, setDialog] = useState(null);

  const page = (title, content, more) => (
    <div className="ui-stack">
      <Link className="ui-link time-back no-print" to="/dashboard/template-analytics"><ChevronLeft size={16} aria-hidden="true" /> All forms</Link>
      <PageHeader title={title} {...more} />
      {content}
    </div>
  );
  if (failed && !detail) {
    return page('Form analytics', status === 404
      ? <EmptyState title="This form does not exist" action={<Button to="/dashboard/template-analytics">Show all forms</Button>}>It may have been deleted.</EmptyState>
      : <EmptyState tone="bad" title="The answers could not be loaded" action={<Button onClick={reload}>Try again</Button>}>{failed}</EmptyState>);
  }
  if (!detail) return page('Form analytics', <Skeleton label="Loading the answers" lines={6} />);

  const total = detail.totalSubmissions;
  const questions = detail.enabledFields.map((key) => ({ key, name: nameOf(detail, key), stats: detail.fieldStats[key] }));
  const counted = questions.filter(({ stats }) => stats.distribution || stats.choices?.length);
  const filled = questions.map(({ key, name, stats }) => ({ key, name, value: stats.totalFilled, text: `${stats.totalFilled} of ${total}, ${stats.completionRate}%` }));
  const least = [...filled].sort((a, b) => a.value - b.value)[0];
  const state = formState(detail.status);
  // The first three questions name an answer; "Open" shows all of it.
  const [first, second, third] = questions;
  const cell = (q, more) => q && { key: q.key, label: q.name, render: (s) => valueOf(s.submittedData?.[q.key]).slice(0, 80), ...more };
  const all = (s) => [...new Set([...detail.enabledFields, ...Object.keys(s.submittedData || {})])];

  return page(detail.title, (
    <>
      {total === 0 ? <EmptyState title="No answers yet" action={<Button to="/dashboard/forms">Open forms</Button>}>Share the link of this form. Answers are shown here as soon as they arrive.</EmptyState> : (
        <>
          <section className="insights-section" aria-labelledby="answers">
            <h2 id="answers" className="ui-card-title">{answersText(total)}</h2>
            {listFailed && !list ? <p role="alert" className="ui-note ui-note-bad">{listFailed} <Button onClick={reloadList}>Try again</Button></p> : !list ? <Skeleton label="Loading each answer" lines={3} /> : (
              <Table
                caption="Answers, newest first" rows={list.submissions} getKey={(s) => s.submissionId}
                columns={[
                  cell(first) || { key: 'sent', label: 'Answer', render: () => 'Answer' }, cell(second, { phone: false }), cell(third, { phone: false }),
                  { key: 'at', label: 'Sent', render: (s) => moment(s.submittedAt) },
                  { key: 'open', label: 'Actions', hideLabel: true, tight: true, render: (s) => <Button label={`Open the answer from ${moment(s.submittedAt)}`} onClick={() => setDialog({ answer: s })}>Open</Button> },
                ].filter(Boolean)}
              />
            )}
            {list && list.total > list.submissions.length && <Button onClick={() => setShown(shown + PAGE)}>Show more</Button>}
          </section>
          {counted.length > 0 && <div className="time-two">{counted.map(({ key, name, stats }) => <Question key={key} title={name} stats={stats} />)}</div>}
          {filled.length > 0 && (
            <ChartCard
              title="How often each question was answered"
              summary={least.value === total ? 'Everybody answered every question.' : `Skipped most: ${least.name}, answered by ${least.value} of ${total}.`}
              table={{ rows: filled, getKey: (q) => q.key, columns: [{ key: 'q', label: 'Question', render: (q) => q.name }, { key: 'n', label: 'Answered', number: true, render: (q) => q.text }] }}
            >
              <Bars items={filled} max={total} />
            </ChartCard>
          )}
          {detail.enabledFields.some((key) => GITHUB.includes(key)) && <GitHubProfiles id={id} />}
        </>
      )}
      {dialog?.download && <DownloadDialog form={detail} onClose={() => setDialog(null)} />}
      {dialog?.answer && (
        <SidePanel title={`Sent ${moment(dialog.answer.submittedAt)}`} onClose={() => setDialog(null)}>
          <dl className="insights-answer">
            {all(dialog.answer).map((key) => <div key={key}><dt>{nameOf(detail, key)}</dt><dd>{valueOf(dialog.answer.submittedData?.[key])}</dd></div>)}
          </dl>
        </SidePanel>
      )}
    </>
  ), {
    description: <><Badge tone={state.tone}>{state.label}</Badge> Created {shortDate(detail.createdAt)}</>,
    actions: <><Button to={editorOf(detail)}>Open the form</Button>{total > 0 && <Button icon={Download} onClick={() => setDialog({ download: true })}>Download</Button>}</>,
  });
}
