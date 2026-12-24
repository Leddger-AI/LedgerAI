// The people of a mailing: read from a file, a saved sheet or typed text into
// one kind of table, then checked. Nothing here calls the server.
import { sheetToRows } from '../utils/sheetExport.js';
import { normHeader } from '../utils/templateBind.js';

export const MOST_PEOPLE = 500;
export const isEmail = (text) => text.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text);
const clean = (cell) => String(cell ?? '').trim();

/** Rows of cells -> { columns, rows: [{ [column]: text }] }. The first row names the columns, unless it already holds an address. */
export function tableOf(grid) {
  const lines = grid.map((row) => Array.from(row || [], clean)).filter((row) => row.some(Boolean));
  if (!lines.length) return { columns: [], rows: [] };
  const titled = !lines[0].some(isEmail);
  const width = Math.max(...lines.map((row) => row.length));
  const people = titled ? lines.slice(1) : lines;
  const taken = new Set();
  const columns = [];
  for (let c = 0; c < width; c += 1) {
    const title = titled ? lines[0][c] : '';
    if (title || people.some((row) => row[c])) {
      const base = title || `Column ${c + 1}`;
      let name = base;
      for (let n = 2; taken.has(name); n += 1) name = `${base} (${n})`;
      taken.add(name);
      columns.push({ name, c });
    }
  }
  return { columns: columns.map(({ name }) => name), rows: people.map((row) => Object.fromEntries(columns.map(({ name, c }) => [name, row[c] || '']))) };
}

export const tableOfSheets = (sheets) => {
  const [first] = [...(sheets || [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  return tableOf(first ? sheetToRows(first) : []);
};

/** "Ada <ada@example.com>", "ada@example.com, Ada" or only addresses, one or several per line. */
export function tableOfText(text) {
  const rows = [];
  const add = (Email, Name = '') => rows.push({ Email: clean(Email), Name: clean(Name).replace(/^["']+|["']+$/g, '') });
  for (const line of text.split(/[\n;]+/).map(clean).filter(Boolean)) {
    const named = [...line.matchAll(/([^<>,]*)<([^<>]+)>/g)];
    const parts = line.split(/[,\t]+/).map(clean).filter(Boolean);
    const addresses = parts.filter((p) => p.includes('@'));
    if (named.length) named.forEach(([, name, email]) => add(email, name));
    else if (addresses.length === 1) add(addresses[0], parts.filter((p) => p !== addresses[0]).join(' '));
    else if (addresses.length) addresses.forEach((email) => add(email));
    else add(line);
  }
  return { columns: rows.some((r) => r.Name) ? ['Email', 'Name'] : ['Email'], rows };
}

/** The people of an earlier mailing, with the values they had. */
export function tableOfCampaign(recipients) {
  const variables = [...new Set(recipients.flatMap((r) => Object.keys(r.variables || {})))];
  const names = recipients.some((r) => r.name) && !variables.includes('name');
  return {
    columns: ['Email', ...(names ? ['Name'] : []), ...variables],
    rows: recipients.map((r) => ({ Email: r.email, ...(names && { Name: r.name || '' }), ...Object.fromEntries(variables.map((v) => [v, clean(r.variables?.[v])])) })),
  };
}

/** The column with the addresses: the one named so, or else the one that holds most of them. */
export function emailColumnOf({ columns, rows }) {
  const count = (column) => rows.filter((r) => isEmail(r[column])).length;
  const best = columns.map((name) => ({ name, n: count(name), named: /(^|_)e?_?mail/.test(normHeader(name)) }))
    .filter((c) => c.n || c.named).sort((a, b) => (b.named && b.n > 0) - (a.named && a.n > 0) || b.n - a.n);
  return best[0]?.name || null;
}

const NAME = ['name', 'full_name', 'fullname', 'candidate_name', 'contact_name', 'student_name', 'employee_name'];
const FIRST = ['first_name', 'firstname', 'first', 'given_name'];
const LAST = ['last_name', 'lastname', 'last', 'surname', 'family_name'];
const find = (columns, names) => names.map((n) => columns.find((c) => normHeader(c) === n)).find(Boolean);
export const nameColumnOf = ({ columns }) => find(columns, NAME) || null;
/** Variables every list can fill, whatever its columns are called. */
export const ALWAYS = [{ id: 'first_name', label: 'First name' }, { id: 'name', label: 'Name' }, { id: 'email', label: 'Email address' }];

/** Ways to fill a variable: the columns, and parts of a name. */
export function sourcesOf(table, emailColumn) {
  const { columns } = table;
  const [name, first, last] = [find(columns, NAME), find(columns, FIRST), find(columns, LAST)];
  const word = (row) => row[name].split(/\s+/)[0] || '';
  const extra = [];
  if (name && !first) extra.push({ id: ':first', label: `First word of ${name}`, read: word });
  if (name && !last) extra.push({ id: ':last', label: `${name} without the first word`, read: (row) => row[name].split(/\s+/).slice(1).join(' ') });
  if (!name && first && last) extra.push({ id: ':full', label: `${first} and ${last}`, read: (row) => `${row[first]} ${row[last]}`.trim() });
  return [...columns.map((c) => ({ id: c, label: c === emailColumn ? `${c} (address)` : c, read: (row) => row[c] })), ...extra];
}

/** What fills a variable without anybody choosing. Only sure matches; the rest is asked. */
export function guess(variable, table, emailColumn) {
  const same = table.columns.find((c) => normHeader(c) === variable);
  if (same) return same;
  const sources = sourcesOf(table, emailColumn);
  const has = (id) => (sources.some((s) => s.id === id) ? id : undefined);
  if (['email', 'email_address', 'e_mail'].includes(variable)) return emailColumn || undefined;
  if (FIRST.includes(variable)) return find(table.columns, FIRST) || has(':first');
  if (LAST.includes(variable)) return find(table.columns, LAST) || has(':last');
  if (NAME.includes(variable)) return find(table.columns, NAME) || has(':full') || find(table.columns, FIRST);
  return undefined;
}

/**
 * Everybody on the list and whether they get the email.
 * skip: 'missing' | 'invalid' | 'duplicate' | 'stopped' | 'left out' | null
 */
export function checkPeople({ table, emailColumn, stopped = new Set(), leftOut = new Set(), variables = [], mapping = {} }) {
  const sources = sourcesOf(table, emailColumn);
  const fills = variables.map((v) => {
    const chosen = sources.find((s) => s.id === mapping[v]) || sources.find((s) => s.id === guess(v, table, emailColumn));
    return { variable: v, source: chosen || null };
  });
  const nameSource = sources.find((s) => s.id === guess('name', table, emailColumn));
  const seen = new Set();
  const people = table.rows.map((row, i) => {
    const email = emailColumn ? row[emailColumn] : '';
    const key = email.toLowerCase();
    let skip = null;
    if (!email) skip = 'missing';
    else if (!isEmail(email)) skip = 'invalid';
    else if (seen.has(key)) skip = 'duplicate';
    else if (stopped.has(key)) skip = 'stopped';
    else if (leftOut.has(key)) skip = 'left out';
    if (isEmail(email)) seen.add(key);
    return {
      id: i, email, key, skip, name: nameSource ? nameSource.read(row) : '',
      variables: Object.fromEntries(fills.filter((f) => f.source).map((f) => [f.variable, f.source.read(row)])),
    };
  });
  return { people, fills, going: people.filter((p) => !p.skip), unfilled: fills.filter((f) => !f.source).map((f) => f.variable) };
}

export const SKIPPED = {
  missing: 'No address', invalid: 'Not an email address', duplicate: 'On the list twice', stopped: 'Asked not to be emailed', 'left out': 'Left out by you',
};
/** The people the server is asked about. Those who said no go along, so the review lists them as skipped. */
export const forServer = (people) => people.filter((p) => !p.skip || p.skip === 'stopped').map(({ email, name, variables }) => ({ email, name, variables }));
