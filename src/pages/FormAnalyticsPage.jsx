import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Download, FileText } from 'lucide-react';
import { Badge, Button, ChartCard, Columns, EmptyState, PageHeader, Select, Skeleton, Stat, Table } from '../ui';
import { shortDate } from '../app/hiring.js';
import { kindOf } from '../forms/formModel.js';
import { answersPageOf, answersText } from '../forms/formState.js';
import DownloadDialog from '../insights/DownloadDialog.jsx';
import FormAnswers from '../insights/FormAnswers.jsx';
import ReportEmails from '../insights/ReportEmails.jsx';
import { columnsOf, formState } from '../insights/formInsights.js';
import { api, timeZone } from '../utils/api.js';
import { useApi } from '../utils/useApi.js';
import './time.css';
import '../insights/insights.css';

const RANGES = [7, 30, 90].map((n) => ({ value: String(n), label: `Last ${n} days` }));

function Overview({ ready }) {
  const [params, setParams] = useSearchParams();
  const days = RANGES.some((r) => r.value === params.get('days')) ? params.get('days') : '30';
  const overview = useApi(ready ? '/analytics/overview' : null);
  const forms = useApi(ready ? '/analytics/templates' : null);
  const trends = useApi(ready ? `/analytics/trends?days=${days}&timeZone=${encodeURIComponent(timeZone())}` : null);
  const [downloading, setDownloading] = useState(false);

  const all = [overview, forms, trends];
  const failed = all.find((x) => x.failed && !x.data)?.failed;
  const page = (content, actions) => (
    <div className="ui-stack"><PageHeader title="Form analytics" description="How many answers your forms get, and what they say." actions={actions} />{content}</div>
  );
  if (failed) return page(<EmptyState tone="bad" title="The numbers could not be loaded" action={<Button onClick={() => all.forEach((x) => x.reload())}>Try again</Button>}>{failed}</EmptyState>);
  if (all.some((x) => !x.data)) return page(<Skeleton label="Loading form analytics" lines={6} />);
  if (!forms.data.templates.length) {
    return page(<EmptyState icon={FileText} title="No forms yet" action={<Button kind="primary" to="/dashboard/forms/builder">New form</Button>}>Publish a form and share its link. Its answers are counted here.</EmptyState>);
  }

  const { items, unit } = columnsOf(trends.data.trends);
  const count = items.reduce((sum, i) => sum + i.value, 0);
  const best = Math.max(...items.map((i) => i.value));
  const top = items.filter((i) => i.value === best);
  const { totalTemplates, activeLinks, totalSubmissions, avgFieldsPerTemplate } = overview.data;
  return page(
    <>
      <section className="time-stats" aria-label="In numbers">
        <Stat label="Answers" value={totalSubmissions.toLocaleString()} />
        <Stat label="Forms" value={totalTemplates.toLocaleString()} />
        <Stat label="Open now" value={activeLinks.toLocaleString()} />
        <Stat label="Questions per form" value={avgFieldsPerTemplate.toLocaleString()} note="On average" />
      </section>
      <ChartCard
        title={`Answers per ${unit}`}
        summary={count ? `${answersText(count)} in the last ${days} days${top.length === 1 ? `, most of them ${unit === 'day' ? 'on' : 'from'} ${top[0].name} (${best})` : ''}.` : `No answers in the last ${days} days.`}
        actions={<Select label="Period" hideLabel value={days} onChange={(e) => setParams({ days: e.target.value }, { replace: true })} options={RANGES} />}
        table={{ rows: items, getKey: (i) => i.key, columns: [{ key: 'day', label: unit === 'day' ? 'Day' : 'Week', render: (i) => i.name }, { key: 'n', label: 'Answers', number: true, render: (i) => i.text }] }}
      >
        <Columns label={`Answers per ${unit}, last ${days} days`} items={items} everyValue={items.length <= 7} />
      </ChartCard>
      <Table
        caption="Forms and their answers" rows={forms.data.templates} getKey={(f) => f.draftId}
        columns={[
          { key: 'title', label: 'Form', render: (f) => <span className="time-row-text"><span><Link className="ui-link" to={answersPageOf(f)}>{f.title}</Link></span><span className="time-under">{kindOf(f)}</span></span> },
          { key: 'status', label: 'Status', tight: true, render: (f) => <Badge tone={formState(f.status).tone}>{formState(f.status).label}</Badge> },
          { key: 'answers', label: 'Answers', number: true, render: (f) => f.submissionCount.toLocaleString() },
          { key: 'last', label: 'Last answer', tight: true, phone: false, render: (f) => (f.lastSubmissionAt ? shortDate(f.lastSubmissionAt) : '–') },
        ]}
      />
      <ReportEmails forms={forms.data.templates} />
      {downloading && <DownloadDialog onClose={() => setDownloading(false)} />}
    </>,
    <Button icon={Download} onClick={() => setDownloading(true)}>Download</Button>,
  );
}

/** All forms, or one with ?form=<id>. Answers that analytics does not have yet are fetched first. */
export default function FormAnalyticsPage() {
  const [params] = useSearchParams();
  const [state, setState] = useState('waiting');
  useEffect(() => { api('/analytics/sync', { method: 'POST' }).then(() => setState('ready'), () => setState('behind')); }, []);
  const form = params.get('form');
  const ready = state !== 'waiting';
  return (
    <div className="ui-stack">
      {form ? <FormAnswers key={form} id={form} ready={ready} /> : <Overview ready={ready} />}
      {state === 'behind' && <p role="status" className="ui-note">The newest answers may be missing, because they could not be checked. Reload the page to try again.</p>}
    </div>
  );
}
