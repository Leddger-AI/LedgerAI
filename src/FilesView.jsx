import { useState, useEffect, useCallback, useRef } from 'react';
import { flushSync } from 'react-dom';
import { Link } from 'react-router-dom';
import { FileSpreadsheet, Search, Trash2, Download, Plus, AlertTriangle } from 'lucide-react';
import { getAuthToken } from './supabaseAuth';
import { downloadSheets } from './utils/sheetExport';
import { Badge, Button, Dialog, EmptyState, Field, PageHeader, Select, Skeleton, Table, toast } from './ui';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';
const NEW_FILE = '/dashboard/roster-studio';
const SORTS = [
  { value: 'updatedAt', label: 'Last changed' },
  { value: 'createdAt', label: 'Newest first' },
  { value: 'name', label: 'Name, A to Z' },
];

const count = (n, word) => `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`;

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const formatFull = (date) => new Date(date).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });
const formatDay = (date) => new Date(date).toLocaleDateString('en-US', { dateStyle: 'medium' });
function formatAgo(date) {
  const minutes = Math.floor((Date.now() - new Date(date)) / 60_000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} h ago`;
  if (minutes < 7 * 24 * 60) return `${count(Math.floor(minutes / 1440), 'day')} ago`;
  return formatDay(date);
}

async function api(path, options = {}) {
  const token = await getAuthToken();
  if (!token) throw Object.assign(new Error('Signed out'), { status: 401 });
  const res = await fetch(`${API_BASE_URL}/api/spreadsheets/${path}`, { ...options, headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw Object.assign(new Error(`Request failed: ${res.status}`), { status: res.status });
  return res.json();
}

export default function FilesView() {
  const [state, setState] = useState({ status: 'loading', files: [], limit: null });
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState('updatedAt');
  const [downloading, setDownloading] = useState(null);
  const [target, setTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(null);
  const title = useRef(null);

  const load = useCallback(async () => {
    try {
      const data = await api('metadata');
      setState({ status: 'ready', files: data.spreadsheets, limit: data.limit });
    } catch (err) {
      setState({ status: err.status === 401 ? 'signed-out' : 'failed', files: [], limit: null });
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const download = async (file) => {
    setDownloading(file._id);
    try {
      const { spreadsheet } = await api(file._id);
      await downloadSheets(spreadsheet.sheets, file.name);
    } catch {
      toast(`Could not download "${file.name}". Try again.`, { tone: 'bad' });
    } finally {
      setDownloading(null);
    }
  };

  const remove = async () => {
    setDeleting(true);
    setDeleteError(null);
    try {
      // Already gone, for example deleted in another tab, is what was asked for.
      await api(target._id, { method: 'DELETE' }).catch((err) => { if (err.status !== 404) throw err; });
      // At once, because nothing behind an open dialog can take focus.
      flushSync(() => {
        setState((s) => ({ ...s, files: s.files.filter((f) => f._id !== target._id) }));
        setTarget(null);
      });
      toast(`Deleted "${target.name}".`);
      title.current?.focus(); // the button that opened the dialog is gone with its row
    } catch {
      setDeleteError('The file was not deleted. Try again.');
    } finally {
      setDeleting(false);
    }
  };

  const { status, files, limit } = state;
  const shown = files
    .filter((f) => f.name.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => (sortBy === 'name' ? a.name.localeCompare(b.name) : new Date(b[sortBy]) - new Date(a[sortBy])));
  const room = limit - files.length;

  const columns = [
    { key: 'name', label: 'Name', render: (f) => <Link className="ui-link" to={`${NEW_FILE}?fileId=${f._id}`}>{f.name}</Link> },
    { key: 'content', label: 'Content', tight: true, phone: false, render: (f) => (f.maxRows === 0 ? 'Blank' : `${f.sheetCount > 1 ? `${count(f.sheetCount, 'sheet')}, ` : ''}${count(f.maxRows, 'row')} × ${count(f.maxCols, 'column')}`) },
    { key: 'size', label: 'Size', number: true, phone: false, render: (f) => formatBytes(f.sizeBytes) },
    { key: 'created', label: 'Created', tight: true, phone: false, render: (f) => <span title={formatFull(f.createdAt)}>{formatDay(f.createdAt)}</span> },
    { key: 'changed', label: 'Last changed', tight: true, render: (f) => <span title={formatFull(f.updatedAt)}>{formatAgo(f.updatedAt)}</span> },
    {
      key: 'actions', label: 'Actions', tight: true, hideLabel: true,
      render: (f) => (
        <div className="ui-row">
          <Button kind="quiet" icon={Download} iconOnly label={`Download ${f.name}`} busy={downloading === f._id} onClick={() => download(f)} />
          <Button kind="quiet" icon={Trash2} iconOnly label={`Delete ${f.name}`} onClick={() => { setDeleteError(null); setTarget(f); }} />
        </div>
      ),
    },
  ];

  const newFile = <Button kind="primary" icon={Plus} to={NEW_FILE}>New file</Button>;
  let content;
  if (status === 'loading') {
    content = <Skeleton label="Loading files" />;
  } else if (status === 'signed-out') {
    content = <EmptyState icon={FileSpreadsheet} title="Sign in to see your files">Files are saved to your account.</EmptyState>;
  } else if (status === 'failed') {
    content = (
      <EmptyState
        icon={AlertTriangle} tone="bad" title="Your files could not be loaded"
        action={<Button onClick={() => { setState((s) => ({ ...s, status: 'loading' })); load(); }}>Try again</Button>}
      >
        They are still saved. Check your connection.
      </EmptyState>
    );
  } else if (files.length === 0) {
    content = (
      <EmptyState icon={FileSpreadsheet} title="No files yet" action={newFile}>
        Make a spreadsheet in Roster Studio, or import one from Excel, and save it. It will be listed here.
      </EmptyState>
    );
  } else {
    content = (
      <>
        <div className="ui-toolbar">
          <Field label="Search files" hideLabel type="search" placeholder="Search" icon={Search} value={query} onChange={(e) => setQuery(e.target.value)} />
          <Select label="Sort files" hideLabel options={SORTS} value={sortBy} onChange={(e) => setSortBy(e.target.value)} />
        </div>
        {shown.length
          ? <Table caption="Saved files" columns={columns} rows={shown} getKey={(f) => f._id} />
          : <EmptyState icon={Search} title={`No file is called "${query.trim()}"`} action={<Button onClick={() => setQuery('')}>Clear search</Button>} />}
      </>
    );
  }

  return (
    <div className="ui-stack">
      <PageHeader
        title="Files"
        titleRef={title}
        description={(
          <>
            <span>{status === 'ready' && files.length ? `${files.length} of ${limit} spreadsheets saved` : 'Spreadsheets saved to your account'}</span>
            {status === 'ready' && room <= 3 && <Badge tone={room > 0 ? 'warn' : 'bad'}>{room > 0 ? `Room for ${room} more` : 'Full: delete a file to save a new one'}</Badge>}
          </>
        )}
        actions={files.length > 0 && newFile}
      />
      {content}
      {target && (
        <Dialog
          title="Delete this file?" busy={deleting} error={deleteError} onClose={() => setTarget(null)}
          actions={(
            <>
              <Button data-autofocus disabled={deleting} onClick={() => setTarget(null)}>Keep file</Button>
              <Button kind="danger" icon={Trash2} busy={deleting} onClick={remove}>Delete file</Button>
            </>
          )}
        >
          <p><strong>{target.name}</strong> will be deleted for good. Download it first if you need a copy.</p>
        </Dialog>
      )}
    </div>
  );
}
