import { useMemo, useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { Button, Dialog, Select, Switch, Table, toast } from '../ui';
import { STAGES, stageLabel } from '../app/hiring.js';
import { emailColumnOf, isEmail, nameColumnOf, sourcesOf, tableOf } from '../email/people.js';
import { api } from '../utils/api.js';
import { readWorkbook } from '../utils/readWorkbook.js';
import { normHeader } from '../utils/templateBind.js';

const MOST = 500;
const plain = (word) => word.toLowerCase().replace(/[\s_-]+/g, ' ').trim();
const FULL = ':full'; // first and last name stand in two columns
const STATUS = new Map(STAGES.flatMap((s) => [[plain(s.id), s.id], [plain(s.label), s.id]]));
const statusColumnOf = (columns) => columns.find((c) => ['status', 'stage'].includes(normHeader(c)));

/** The rows of a file as candidates, with what could not be used. */
function readRows({ columns, rows }, { name, email, status, notes }, full) {
  const nameIn = (row) => (name === FULL ? full?.read(row) : row[name]) || '';
  const others = columns.filter((c) => ![name, email, status].includes(c));
  const people = [];
  const seen = new Set();
  let skipped = 0;
  let unknown = 0;
  for (const row of rows) {
    const address = (row[email] || '').toLowerCase();
    const stage = STATUS.get(plain(row[status] || ''));
    const who = nameIn(row);
    if ((!who && !address) || (address && (!isEmail(address) || seen.has(address)))) skipped += 1;
    else {
      if (address) seen.add(address);
      if (row[status] && !stage) unknown += 1;
      people.push({ name: who, email: address, ...(stage && { status: stage }), ...(notes && { note: others.filter((c) => row[c]).map((c) => `${c}: ${row[c]}`).join('\n').slice(0, 5000) }) });
    }
  }
  return { people, others, skipped, unknown };
}

function Preview({ file, busy, error, onAdd, onClose }) {
  const { table } = file;
  const full = useMemo(() => sourcesOf(table).find((s) => s.id === FULL), [table]);
  const [columns, setColumns] = useState(() => ({ name: nameColumnOf(table) || (full ? FULL : ''), email: emailColumnOf(table) || '', status: statusColumnOf(table.columns) || '' }));
  const [notes, setNotes] = useState(true);
  const { people, others, skipped, unknown } = useMemo(() => readRows(table, { ...columns, notes }, full), [table, columns, notes, full]);
  const choose = (key, label) => (
    <Select label={label} value={columns[key]} onChange={(e) => setColumns((c) => ({ ...c, [key]: e.target.value }))} options={[{ value: '', label: 'Not in the file' }, ...(key === 'name' && full ? [{ value: FULL, label: full.label }] : []), ...table.columns.map((c) => ({ value: c, label: c }))]} />
  );
  return (
    <Dialog
      title="Add candidates" onClose={onClose} busy={busy} error={error || (people.length > MOST ? `You can add ${MOST} at a time. This file has ${people.length.toLocaleString()}: split it.` : null)}
      actions={<><Button onClick={onClose} disabled={busy}>Cancel</Button><Button kind="primary" busy={busy} disabled={!people.length || people.length > MOST} onClick={() => onAdd(people)}>{people.length ? `Add ${people.length.toLocaleString()} ${people.length === 1 ? 'candidate' : 'candidates'}` : 'Add candidates'}</Button></>}
    >
      <p>From {file.name}. Check which column is which.</p>
      <div className="ui-stack">
        {choose('name', 'Name')}
        {choose('email', 'Email address')}
        {choose('status', 'Status')}
      </div>
      {others.length > 0 && <Switch label="Keep the other columns as a note" hint={others.join(', ')} checked={notes} onChange={setNotes} />}
      {people.length > 0 && (
        <Table
          caption="The first candidates of the file" rows={people.slice(0, 4).map((p, i) => ({ ...p, i }))} getKey={(p) => p.i}
          columns={[
            { key: 'who', label: 'Candidate', render: (p) => <span className="time-row-text"><span>{p.name || p.email}</span>{p.name && <span className="time-under">{p.email || 'No email'}</span>}</span> },
            { key: 'status', label: 'Status', tight: true, render: (p) => stageLabel(p.status || (p.email ? 'new' : 'needs_contact_review')) },
          ]}
        />
      )}
      {people.length === 0 && <p>No row has a name or an email address in these columns.</p>}
      {skipped > 0 && people.length > 0 && <p className="ui-note">{skipped === 1 ? 'One row is' : `${skipped} rows are`} left out: without name and address, twice in the file, or with an address that is none.</p>}
      {unknown > 0 && <p className="ui-note">{unknown === 1 ? 'One status is' : `${unknown} statuses are`} not known here. Those candidates start as New. Known are {STAGES.map((s) => s.label).join(', ')}.</p>}
      <p className="ui-note">Somebody whose address is already in Sourcing stays as they are. Nobody gets an email.</p>
    </Dialog>
  );
}

/** Adds candidates from an Excel or CSV file to Sourcing. */
export default function ImportCandidates({ onAdded, kind }) {
  const input = useRef(null);
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const read = async (chosen) => {
    if (!chosen) return;
    setBusy(true);
    try {
      const table = tableOf(await readWorkbook(chosen));
      if (!table.rows.length) throw new Error('It has no rows under the column names.');
      setError(null);
      setFile({ name: chosen.name, table });
    } catch (e) { toast(`Could not use “${chosen.name}”. ${e.message}`, { tone: 'bad' }); }
    setBusy(false);
  };
  const add = async (candidates) => {
    setBusy(true);
    setError(null);
    try {
      const { added, known } = await api('/candidates/import', { method: 'POST', body: { candidates } });
      const words = (n) => `${n.toLocaleString()} ${n === 1 ? 'candidate' : 'candidates'}`;
      toast(`${added ? `${words(added)} added.` : 'Nobody was added.'}${known ? ` ${words(known)} ${known === 1 ? 'was' : 'were'} already there.` : ''}`);
      setFile(null);
      onAdded();
    } catch (e) { setError(e.message); }
    setBusy(false);
  };
  return (
    <>
      <Button kind={kind} icon={Upload} busy={busy && !file} onClick={() => input.current.click()}>Add from a file</Button>
      <input ref={input} type="file" hidden aria-label="File with candidates" accept=".xlsx,.xls,.csv" onChange={(e) => { const [chosen] = e.target.files; e.target.value = ''; read(chosen); }} />
      {file && <Preview file={file} busy={busy} error={error} onAdd={add} onClose={() => setFile(null)} />}
    </>
  );
}
