import { useCallback, useEffect, useRef, useState } from 'react';
import { FileSpreadsheet, Upload } from 'lucide-react';
import { Badge, Button, Card, EmptyState, Field, Select, Skeleton, Table, Tabs } from '../ui';
import { api } from '../utils/api.js';
import { readWorkbook } from '../utils/readWorkbook.js';
import { shortDate } from '../app/hiring.js';
import { MOST_PEOPLE, SKIPPED, emailColumnOf, sourcesOf, tableOf } from './people.js';
import { wordsOf } from './emailModel.js';
import '../pages/time.css';
import './email.css';

const AT_ONCE = 50;

function UploadList({ onList }) {
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const read = async (file) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const table = tableOf(await readWorkbook(file));
      if (!table.rows.length) throw new Error('It has no rows under the column names.');
      if (!emailColumnOf(table)) throw new Error('None of its columns holds email addresses.');
      onList({ source: 'upload', name: file.name, table });
    } catch (e) { setError(`Could not use "${file.name}". ${e.message}`); setBusy(false); }
  };
  return (
    <div className="ui-stack">
      <p>An Excel or CSV file with one person per row and a column of email addresses. Only the first sheet is read, and the file itself is not stored.</p>
      <div>
        <Button kind="primary" icon={Upload} busy={busy} onClick={() => input.current.click()}>Choose a file</Button>
        <input ref={input} type="file" hidden aria-label="File with people" accept=".xlsx,.xls,.csv" onChange={(e) => { const [file] = e.target.files; e.target.value = ''; read(file); }} />
      </div>
      {error && <p role="alert" className="ui-note ui-note-bad">{error}</p>}
    </div>
  );
}

function SavedLists({ onSheet }) {
  const [files, setFiles] = useState(null);
  const [error, setError] = useState(null);
  const load = useCallback(() => api('/spreadsheets').then((r) => { setFiles(r.spreadsheets); setError(null); }, (e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);
  if (error) return <EmptyState tone="bad" title="Your files could not be loaded" action={<Button onClick={load}>Try again</Button>}>{error}</EmptyState>;
  if (!files) return <Skeleton label="Loading files" lines={3} />;
  if (!files.length) return <EmptyState icon={FileSpreadsheet} title="No saved files yet" action={<Button to="/dashboard/roster-studio">Open Roster Studio</Button>}>Lists you make or import in Roster Studio can be used here.</EmptyState>;
  return (
    <Table
      caption="Saved files" rows={files} getKey={(f) => f._id}
      columns={[
        { key: 'name', label: 'File', render: (f) => f.name },
        { key: 'changed', label: 'Last changed', tight: true, phone: false, render: (f) => shortDate(f.updatedAt) },
        { key: 'use', label: 'Use', hideLabel: true, tight: true, render: (f) => <span className="ui-row"><Button aria-label={`Use ${f.name}`} onClick={() => onSheet(f._id)}>Use</Button></span> },
      ]}
    />
  );
}

/** Which column fills each detail of the message, with a real example. */
function Fills({ table, emailColumn, checked, mapping, setMapping }) {
  if (!checked.fills.length) return null;
  const sources = sourcesOf(table, emailColumn);
  const example = checked.going[0];
  return (
    <Card title="Details in your message">
      <ul className="em-fills">
        {checked.fills.map(({ variable, source }) => (
          <li key={variable}>
            <Select
              label={wordsOf(variable)} value={source?.id || ''} error={source ? undefined : 'Your list has no column with this name. Choose one.'}
              options={[...(source ? [] : [{ value: '', label: 'Choose a column' }]), ...sources.map((s) => ({ value: s.id, label: s.label }))]}
              onChange={(e) => setMapping({ ...mapping, [variable]: e.target.value })}
            />
            {source && example && <span className="em-example">{example.variables[variable] ? <>For {example.email}: <strong>{example.variables[variable]}</strong></> : `Empty for ${example.email}`}</span>}
          </li>
        ))}
      </ul>
    </Card>
  );
}

function PeopleTable({ people, onLeaveOut }) {
  const [show, setShow] = useState('going');
  const [all, setAll] = useState(false);
  const table = (rows, caption) => (
    <div className="ui-stack">
      <Table
        caption={caption} rows={all ? rows : rows.slice(0, AT_ONCE)} getKey={(p) => p.id}
        columns={[
          { key: 'person', label: 'Person', render: (p) => <span className="time-row-text"><span>{p.email || <span className="em-dim">Row {p.id + 1}</span>}</span>{p.name && <span className="time-under">{p.name}</span>}</span> },
          ...(show === 'skipped' ? [{ key: 'why', label: 'Why', tight: true, render: (p) => <Badge tone={['missing', 'invalid'].includes(p.skip) ? 'warn' : 'plain'}>{SKIPPED[p.skip]}</Badge> }] : []),
          {
            key: 'act', label: 'Change', hideLabel: true, tight: true,
            render: (p) => (p.skip && p.skip !== 'left out' ? null : <span className="ui-row"><Button kind="quiet" aria-label={`${p.skip ? 'Put back' : 'Leave out'} ${p.email}`} onClick={() => onLeaveOut(p.key, !p.skip)}>{p.skip ? 'Put back' : 'Leave out'}</Button></span>),
          },
        ]}
      />
      {!all && rows.length > AT_ONCE && <div><Button onClick={() => setAll(true)}>Show all {rows.length.toLocaleString('en-US')}</Button></div>}
    </div>
  );
  const [going, skipped] = [people.filter((p) => !p.skip), people.filter((p) => p.skip)];
  return (
    <Tabs
      label="People" value={show} onChange={setShow}
      tabs={[
        { id: 'going', label: `Get the email (${going.length})`, content: going.length ? table(going, 'People who get the email') : <EmptyState title="Nobody on this list gets the email">See under Skipped why.</EmptyState> },
        { id: 'skipped', label: `Skipped (${skipped.length})`, content: skipped.length ? table(skipped, 'People who are skipped') : <EmptyState title="Nobody is skipped" /> },
      ]}
    />
  );
}

/** Who gets the email: one list, checked as soon as it is chosen. */
export default function PeopleStep({ list, onList, onSheet, typed, onTyped, checked, emailColumn, mapping, setMapping, onLeaveOut }) {
  const [tab, setTab] = useState(typed ? 'typed' : 'upload');
  const chosen = list && list.source !== 'typed';
  return (
    <div className="ui-stack">
      {chosen ? (
        <div className="em-list">
          <FileSpreadsheet size={20} aria-hidden="true" />
          <span><strong>{list.name}</strong><span className="ui-note">{checked.people.length.toLocaleString('en-US')} {checked.people.length === 1 ? 'row' : 'rows'}</span></span>
          <Button onClick={() => onList(null)}>Choose another list</Button>
        </div>
      ) : (
        <Tabs
          label="Where are the people?" value={tab} onChange={(id) => { setTab(id); if (id !== 'typed' && list) onList(null); if (id === 'typed' && typed) onTyped(typed); }}
          tabs={[
            { id: 'upload', label: 'Upload a file', content: <UploadList onList={onList} /> },
            { id: 'files', label: 'From Files', content: <SavedLists onSheet={onSheet} /> },
            {
              id: 'typed', label: 'Type or paste',
              content: <Field label="Email addresses" multiline rows={6} value={typed} onChange={(e) => onTyped(e.target.value)} hint="One person per line. You can add a name: Ada Lovelace <ada@example.com>" />,
            },
          ]}
        />
      )}
      {list && checked.people.length > 0 && (
        <>
          {checked.going.length > MOST_PEOPLE && <div role="alert" className="em-notice em-notice-bad"><span>One mailing can go to {MOST_PEOPLE} people. This list has {checked.going.length.toLocaleString('en-US')}: split it into smaller files.</span></div>}
          {chosen && list.table.columns.length > 1 && (
            <div className="em-short"><Select
              label="Column with the addresses" value={emailColumn || ''} options={[...(emailColumn ? [] : [{ value: '', label: 'Choose a column' }]), ...list.table.columns.map((c) => ({ value: c, label: c }))]}
              onChange={(e) => setMapping({ ...mapping, _email: e.target.value })}
            /></div>
          )}
          <Fills table={list.table} emailColumn={emailColumn} checked={checked} mapping={mapping} setMapping={setMapping} />
          <PeopleTable people={checked.people} onLeaveOut={onLeaveOut} />
        </>
      )}
    </div>
  );
}
