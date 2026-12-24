import { useCallback, useEffect, useState } from 'react';
import { Lock, RefreshCw } from 'lucide-react';
import { Badge, Button, EmptyState, PageHeader, Skeleton, Stat, Table } from '../ui';
import { api } from '../utils/api.js';

/** Request counts and answer times, for the people named in ADMIN_EMAILS. The server checks this too. */
export default function ServerStatus() {
  const [overview, setOverview] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => api('/command-center/overview').then((o) => { setOverview(o); setError(null); }, setError), []);
  useEffect(() => { load(); }, [load]);
  const refresh = async () => { setBusy(true); await load(); setBusy(false); };

  let content;
  if (error?.status === 403) {
    content = (
      <EmptyState icon={Lock} title="Only for the person who runs this server">
        To open it, add your email address to ADMIN_EMAILS in the server settings and restart the server.
      </EmptyState>
    );
  } else if (error && !overview) {
    content = <EmptyState tone="bad" title="The server status could not be loaded" action={<Button onClick={refresh}>Try again</Button>}>{error.message}</EmptyState>;
  } else if (!overview) {
    content = <Skeleton label="Loading server status" lines={6} />;
  } else {
    content = (
      <>
        {error && <p className="ui-note ui-note-bad" role="alert">Could not refresh. {error.message}</p>}
        <div className="ui-row" style={{ gap: 'var(--space-8)' }}>
          <Stat label="Requests" value={overview.totals.totalRequests.toLocaleString()} />
          <Stat label="Failed" value={overview.totals.failed.toLocaleString()} />
        </div>
        <Table
          caption="Requests per part of the server"
          rows={overview.subCenters}
          getKey={(s) => s.name}
          columns={[
            { key: 'name', label: 'Part', tight: true, render: (s) => s.name },
            { key: 'what', label: 'What it does', phone: false, render: (s) => s.description },
            { key: 'requests', label: 'Requests', number: true, render: (s) => s.stats.totalRequests },
            { key: 'failed', label: 'Failed', number: true, render: (s) => s.stats.failed },
            { key: 'time', label: 'Average', number: true, render: (s) => `${s.stats.avgLatencyMs} ms` },
          ]}
        />
        <Table
          caption="Latest requests"
          rows={overview.recentTasks}
          getKey={(t) => t.taskId}
          columns={[
            { key: 'path', label: 'Latest requests', render: (t) => `${t.method} ${t.path}` },
            { key: 'status', label: 'Answer', tight: true, render: (t) => <Badge tone={t.status === 'failed' ? 'bad' : 'plain'}>{t.statusCode ?? 'Running'}</Badge> },
            { key: 'time', label: 'Time', number: true, render: (t) => (t.durationMs == null ? '' : `${t.durationMs} ms`) },
          ]}
        />
      </>
    );
  }

  return (
    <div className="ui-stack">
      <PageHeader
        title="Server status"
        description="Counted since the server last started. Everyone's requests are included."
        actions={overview && <Button icon={RefreshCw} busy={busy} onClick={refresh}>Refresh</Button>}
      />
      {content}
    </div>
  );
}
