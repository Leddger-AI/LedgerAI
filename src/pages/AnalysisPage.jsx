import { Link } from 'react-router-dom';
import { Users } from 'lucide-react';
import { Bars, Button, ChartCard, EmptyState, PageHeader, Skeleton, Stat } from '../ui';
import ImportCandidates from '../components/ImportCandidates.jsx';
import { stageLabel } from '../app/hiring.js';
import { useApi } from '../utils/useApi.js';
import './time.css';
import '../insights/insights.css';

const percent = (part, whole) => `${Math.round((part / whole) * 100)}%`;

/** Where most candidates are lost, in one sentence. */
function weakest(steps) {
  const left = steps.filter((s) => s.left > 0).sort((a, b) => b.left - a.left);
  if (!left.length) return 'Nobody was rejected or withdrew so far.';
  const most = left.filter((s) => s.left === left[0].left);
  return most.length > 1 ? null : `Most who left did so at ${stageLabel(most[0].id)}: ${most[0].left} of ${left.reduce((sum, s) => sum + s.left, 0)}.`;
}

/** How far candidates came, step by step. */
export default function AnalysisPage() {
  const { data, failed, reload } = useApi('/analysis/recruiting');
  const page = (content) => <div className="ui-stack"><PageHeader title="Recruiting analysis" description="How far candidates come, from the first contact to the job." actions={data?.total > 0 && <ImportCandidates onAdded={reload} />} />{content}</div>;
  if (failed && !data) return page(<EmptyState tone="bad" title="The numbers could not be loaded" action={<Button onClick={reload}>Try again</Button>}>{failed}</EmptyState>);
  if (!data) return page(<Skeleton label="Loading recruiting analysis" lines={6} />);
  if (!data.total) {
    return page(
      <EmptyState icon={Users} title="No candidates yet" action={<div className="ui-row"><ImportCandidates kind="primary" onAdded={reload} /><Button to="/dashboard/forms">Open forms</Button></div>}>
        Add candidates from an Excel or CSV file, or share an application form. This page then shows how far they come.
      </EmptyState>,
    );
  }

  const steps = data.steps.map((s, i) => ({ ...s, name: stageLabel(s.id), next: data.steps[i + 1] }));
  const hired = steps.at(-1);
  const wentOn = (s) => (s.next && s.reached ? `${s.next.reached} of ${s.reached} went on, ${percent(s.next.reached, s.reached)}` : null);
  const items = steps.map((s) => ({
    key: s.id, name: s.name, value: s.reached, text: `${s.reached.toLocaleString()}, ${percent(s.reached, data.total)}`,
    note: [wentOn(s), s.next && s.here > 0 && `${s.here} there now`, s.left > 0 && `${s.left} left here`].filter(Boolean).join(' · '),
  }));
  const summary = [`${hired.reached} of ${data.total} ${data.total === 1 ? 'candidate was' : 'candidates were'} hired (${percent(hired.reached, data.total)}).`, weakest(steps)].filter(Boolean).join(' ');

  return page(
    <>
      <section className="time-stats" aria-label="In numbers">
        <Stat label="Candidates" value={<Link className="insights-number" to="/dashboard/sourcing">{data.total.toLocaleString()}</Link>} />
        <Stat label="Hired" value={hired.reached.toLocaleString()} />
        <Stat label="Interviews ahead" value={<Link className="insights-number" to="/dashboard/meet">{data.interviewsAhead.toLocaleString()}</Link>} />
        <Stat label="Time to hire" value={data.daysToHire === null ? '–' : `${data.daysToHire.toLocaleString()} ${data.daysToHire === 1 ? 'day' : 'days'}`} note={data.daysToHire !== null ? 'On average' : hired.reached ? 'Hired before they were added' : 'Nobody was hired yet'} />
      </section>
      <ChartCard
        title="How many reached each step" summary={summary}
        table={{
          rows: steps, getKey: (s) => s.id,
          columns: [
            { key: 'step', label: 'Step', render: (s) => s.name },
            { key: 'reached', label: 'Reached', number: true, render: (s) => s.reached },
            { key: 'on', label: 'Went on', number: true, render: (s) => (s.next && s.reached ? `${s.next.reached} (${percent(s.next.reached, s.reached)})` : '–') },
            { key: 'here', label: 'There now', number: true, render: (s) => s.here },
            { key: 'left', label: 'Left here', number: true, render: (s) => s.left },
          ],
        }}
      >
        <Bars items={items} max={data.total} />
      </ChartCard>
      <p className="ui-note insights-how">
        A candidate counts for every step up to the furthest one before they left, also when a step was skipped. “Left” are the {data.rejected} rejected and {data.withdrawn} withdrawn.
        {data.withoutHistory > 0 && ` For ${data.withoutHistory} of them no earlier step is recorded, so they count as New only.`}
      </p>
    </>,
  );
}
