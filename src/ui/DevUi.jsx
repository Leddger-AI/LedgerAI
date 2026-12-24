// Every shared part in every state. Only in `npm run dev` and browser tests;
// the live site does not contain this page.
import { useState } from 'react';
import { FileSpreadsheet, Plus, Search, Trash2 } from 'lucide-react';
import { Badge, Bars, Button, Card, ChartCard, Columns, Dialog, EmptyState, Field, PageHeader, Select, SidePanel, Skeleton, Stat, Switch, Table, Tabs, toast } from './index.js';

const KINDS = ['primary', 'secondary', 'quiet', 'danger'];
const ROWS = [{ id: 1, name: 'First row', hours: 12.5, state: 'good' }, { id: 2, name: 'Second row with a much longer name', hours: 3, state: 'warn' }];

const SAMPLE = [2, 5, 9].map((n, i) => ({ key: i, label: `${i + 1}`, name: `Step ${i + 1}`, value: n, text: `${n}` }));

export default function DevUi() {
  const [open, setOpen] = useState(null);
  const [on, setOn] = useState(true);
  const [tab, setTab] = useState('one');
  const close = () => setOpen(null);
  return (
    <main className="ui-stack" style={{ maxWidth: '960px', margin: '0 auto', padding: 'var(--space-6) var(--space-4)' }}>
      <PageHeader title="Shared parts" description="Sample text, for development only." actions={<Button kind="primary" icon={Plus}>Main action</Button>} />
      <Card title="Button">
        <div className="ui-stack">
          <div className="ui-row">{KINDS.map((k) => <Button key={k} kind={k}>{k}</Button>)}</div>
          <div className="ui-row">{KINDS.map((k) => <Button key={k} kind={k} busy>{`${k} busy`}</Button>)}</div>
          <div className="ui-row">{KINDS.map((k) => <Button key={k} kind={k} disabled>{`${k} disabled`}</Button>)}</div>
          <div className="ui-row"><Button icon={Trash2} iconOnly label="Icon only" /><Button to="/dev/ui">A link</Button></div>
        </div>
      </Card>
      <Card title="Field, Select, Switch">
        <div className="ui-stack">
          <Field label="Name" hint="As it should appear" placeholder="Placeholder" />
          <Field label="Email" type="email" defaultValue="not-an-email" error="Enter an address like name@example.com" />
          <Field label="Search" type="search" icon={Search} />
          <Field label="Notes" multiline />
          <Field label="Disabled" disabled defaultValue="Cannot change" />
          <Select label="Sort by" options={[{ value: 'a', label: 'Name' }, { value: 'b', label: 'Date' }]} />
          <Switch label="Weekly summary" hint="Sent on Mondays" checked={on} onChange={setOn} />
          <Switch label="Cannot change" checked={false} disabled onChange={() => {}} />
        </div>
      </Card>
      <Card title="Stat and Badge" actions={<Button kind="quiet">Card action</Button>}>
        <div className="ui-row" style={{ gap: 'var(--space-6)' }}>
          <Stat label="Hours" value="12.5" note="This week" />
          <Stat label="People" value="4" />
          {['plain', 'good', 'warn', 'bad'].map((t) => <Badge key={t} tone={t}>{t}</Badge>)}
        </div>
      </Card>
      <Table
        caption="Sample rows" rows={ROWS} getKey={(r) => r.id}
        columns={[
          { key: 'name', label: 'Name', render: (r) => r.name },
          { key: 'hours', label: 'Hours', number: true, render: (r) => r.hours },
          { key: 'state', label: 'State', phone: false, render: (r) => <Badge tone={r.state}>{r.state}</Badge> },
        ]}
      />
      <ChartCard title="ChartCard with Columns" summary="Step 3 has the largest value." table={{ rows: SAMPLE, getKey: (s) => s.key, columns: [{ key: 'name', label: 'Step', render: (s) => s.name }, { key: 'n', label: 'Value', number: true, render: (s) => s.text }] }}>
        <Columns label="Value per step" items={SAMPLE} everyValue />
      </ChartCard>
      <Card title="Bars"><Bars items={SAMPLE} /></Card>
      <Tabs label="Sample tabs" value={tab} onChange={setTab} tabs={['one', 'two', 'three'].map((id) => ({ id, label: `Tab ${id}`, content: <p>Content {id}</p> }))} />
      <Card title="Dialog, SidePanel, Toast">
        <div className="ui-row">
          <Button onClick={() => setOpen('dialog')}>Open dialog</Button>
          <Button onClick={() => setOpen('busy')}>Open busy dialog</Button>
          <Button onClick={() => setOpen('panel')}>Open panel</Button>
          <Button onClick={() => toast('Saved.')}>Show message</Button>
          <Button onClick={() => toast('Row removed.', { undo: () => toast('Row is back.') })}>Show undo</Button>
          <Button onClick={() => toast('Could not save. Try again.', { tone: 'bad' })}>Show error</Button>
        </div>
      </Card>
      <EmptyState icon={FileSpreadsheet} title="Nothing here yet" action={<Button kind="primary">Add the first one</Button>}>One sentence on what will be here.</EmptyState>
      <EmptyState icon={FileSpreadsheet} tone="bad" title="Could not load" action={<Button>Try again</Button>} />
      <Skeleton label="Loading sample" lines={3} />
      {(open === 'dialog' || open === 'busy') && (
        <Dialog
          title="Delete this row?" onClose={close} busy={open === 'busy'} error={open === 'busy' ? 'An error is shown here.' : undefined}
          actions={<><Button data-autofocus onClick={close}>Keep row</Button><Button kind="danger" busy={open === 'busy'} onClick={close}>Delete row</Button></>}
        >
          <p>It cannot be brought back.</p>
        </Dialog>
      )}
      {open === 'panel' && <SidePanel title="Row details" onClose={close}><Field label="Row name" defaultValue="First row" /></SidePanel>}
    </main>
  );
}
