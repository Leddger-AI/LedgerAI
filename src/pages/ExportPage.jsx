import { useState } from 'react';
import { Download } from 'lucide-react';
import { Button, Card, PageHeader, Select, Skeleton, Table, toast } from '../ui';
import { dayKey } from '../app/meetingTime.js';
import { moment } from '../forms/formState.js';
import { api, download } from '../utils/api.js';
import { useApi } from '../utils/useApi.js';
import '../insights/insights.css';

const KINDS = [
  { value: 'meetings', label: 'Meetings', hint: 'Title, project, length, attendees and person-hours of every meeting.' },
  { value: 'projects', label: 'Projects and time budgets', hint: 'Code, name, lead, status and monthly hours of every project.' },
  { value: 'candidates', label: 'Candidates', hint: 'Name, email, GitHub, status and date of every candidate.' },
  { value: 'team', label: 'Team', hint: 'Name, role, department and hours of every team member.' },
];
const FORMATS = [
  { value: 'csv', label: 'CSV', hint: 'A plain table for Excel, Google Sheets or Numbers.' },
  { value: 'xlsx', label: 'Excel', hint: 'An Excel workbook.' },
  { value: 'pdf', label: 'PDF', hint: 'To read or print. Only letters of Western European languages can be shown.' },
  { value: 'json', label: 'JSON', hint: 'For scripts and other programs.' },
];
const find = (list, value) => list.find((x) => x.value === value) || { label: value };
const records = (n) => `${n.toLocaleString()} ${n === 1 ? 'record' : 'records'}`;

async function save(scope, format) {
  const name = `ledgerai-${scope}-${dayKey(new Date())}.${format}`;
  if (format === 'xlsx') {
    // The spreadsheet library is large, so it loads only when it is needed.
    const [{ rows, columns }, XLSX] = await Promise.all([api(`/export?scope=${scope}&format=xlsx`), import('xlsx')]);
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(rows, { header: columns }), scope);
    XLSX.writeFile(book, name);
  } else {
    await download(`/export?scope=${scope}&format=${format}`, name);
  }
  return name;
}

/** Everything the person has, as a file. */
export default function ExportPage() {
  const [scope, setScope] = useState('meetings');
  const [format, setFormat] = useState('csv');
  const [busy, setBusy] = useState(null);
  const { data, failed, reload } = useApi('/export/history');

  const run = async (what, as, id) => {
    setBusy(id);
    try {
      const name = await save(what, as);
      toast(`Saved as ${name}.`);
      reload();
    } catch (e) { toast(e.message, { tone: 'bad' }); } finally { setBusy(null); }
  };

  return (
    <div className="ui-stack">
      <PageHeader title="Export" description="Take your records with you as a file." />
      <Card>
        <div className="ui-stack">
          <div className="insights-filters">
            <Select label="What" value={scope} onChange={(e) => setScope(e.target.value)} options={KINDS} hint={find(KINDS, scope).hint} />
            <Select label="File type" value={format} onChange={(e) => setFormat(e.target.value)} options={FORMATS} hint={find(FORMATS, format).hint} />
          </div>
          <div><Button kind="primary" icon={Download} busy={busy === 'new'} onClick={() => run(scope, format, 'new')}>Download</Button></div>
        </div>
      </Card>
      <section className="insights-section" aria-labelledby="history">
        <h2 id="history" className="ui-card-title">Earlier downloads</h2>
        <p className="ui-note">The last 20. LedgerAI does not keep the files: “Download again” makes a new one from the records you have now.</p>
        {failed && !data ? <p role="alert" className="ui-note ui-note-bad">{failed} <Button onClick={reload}>Try again</Button></p>
          : !data ? <Skeleton label="Loading earlier downloads" lines={2} />
            : data.history.length === 0 ? <p>Nothing was downloaded yet.</p> : (
              <Table
                caption="Earlier downloads, newest first" rows={data.history} getKey={(h) => h.id}
                columns={[
                  { key: 'what', label: 'What', render: (h) => <span className="insights-words">{find(KINDS, h.scope).label}</span> },
                  { key: 'format', label: 'File type', tight: true, render: (h) => find(FORMATS, h.format).label },
                  { key: 'rows', label: 'Content', tight: true, phone: false, render: (h) => (h.rows ? records(h.rows) : 'No records, only the headings') },
                  { key: 'at', label: 'When', render: (h) => moment(h.at) },
                  {
                    key: 'again', label: 'Actions', hideLabel: true, tight: true,
                    render: (h) => <Button kind="quiet" icon={Download} iconOnly label={`Download again: ${find(KINDS, h.scope).label} as ${find(FORMATS, h.format).label}`} busy={busy === h.id} onClick={() => run(h.scope, h.format, h.id)} />,
                  },
                ]}
              />
            )}
      </section>
    </div>
  );
}
