import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Workbook } from '@fortune-sheet/react';
import '@fortune-sheet/react/dist/index.css';
import { Download, FilePlus2, FolderOpen, Mail, Save, Upload } from 'lucide-react';
import { Button, Confirm, Dialog, Field, PageHeader, toast } from '../ui';
import { api } from '../utils/api.js';
import { downloadSheets } from '../utils/sheetExport.js';
import { readWorkbook } from '../utils/readWorkbook.js';
import { withShownText } from '../utils/excelFormats.js';
import './roster.css';

// Only what the grid component really does. No currency button: LedgerAI is
// free and doesn't deal in money.
const TOOLBAR = [
  'undo', 'redo', 'format-painter', 'clear-format', '|', 'percentage-format', 'number-decrease', 'number-increase', 'format', 'font-size', '|',
  'bold', 'italic', 'strike-through', 'underline', '|', 'font-color', 'background', 'border', 'merge-cell', '|',
  'horizontal-align', 'vertical-align', 'text-wrap', 'text-rotation', '|', 'freeze', 'filter', 'link', 'image', 'comment', 'quick-formula', 'search',
];
const CELL_MENU = ['copy', 'paste', '|', 'insert-row', 'insert-column', 'delete-row', 'delete-column', 'hide-row', 'hide-column', 'set-row-height', 'set-column-width', '|', 'clear', 'orderAZ', 'orderZA', 'filter', 'link'];
const TAB_MENU = ['delete', 'copy', 'rename', 'color', 'hide', '|', 'move'];

const blank = () => ({ id: null, name: '', sheets: [{ name: 'Sheet1', celldata: [], row: 200, column: 26, status: 1, order: 0 }] });
// Start on cell A1. Without this the grid picks a selection with no end cell
// and its address box reads "A1:NaN".
const FIRST_CELL = [{ row: [0, 0], column: [0, 0], row_focus: 0, column_focus: 0 }];
// The grid keeps cells in a table (`data`), but opens a sheet from a list
// (`celldata`) only. Files saved with the table alone opened empty, so the list
// is always made from the table. This also brings such older files back.
const listed = (sheets) => sheets.map(({ data, ...sheet }) => (!data ? sheet : {
  ...sheet, row: data.length, column: data[0]?.length || 26,
  celldata: data.flatMap((row, r) => (row || []).flatMap((v, c) => (v === null || v === undefined ? [] : [{ r, c, v }]))),
}));
const ready = (sheets) => listed(sheets).map((sheet) => (sheet.luckysheet_select_save?.length ? sheet : { ...sheet, luckysheet_select_save: FIRST_CELL }));
const cellsOf = (grid) => grid.flatMap((row, r) => row.flatMap((v, c) => (v === '' ? [] : [{ r, c, v: { v, m: String(v) } }])));

// What was not saved when the person went to another page, so it is still here when they return.
let kept = null;

function importFile(file) {
  if (/\.csv$/i.test(file.name)) {
    return readWorkbook(file).then((grid) => {
      if (!grid.length) throw new Error('It is empty.');
      return [{ name: 'Sheet1', celldata: cellsOf(grid), row: grid.length + 50, column: Math.max(26, ...grid.map((r) => r.length)), status: 1, order: 0 }];
    });
  }
  // The Excel reader is large, so it is only fetched for an import.
  return Promise.all([import('luckyexcel'), import('xlsx')]).then(([{ default: LuckyExcel }, { SSF }]) => new Promise((resolve, reject) => {
    const fail = () => reject(new Error('It is not an .xlsx or .csv file that can be read.'));
    LuckyExcel.transformExcelToLucky(file, ({ sheets }) => (sheets?.length ? resolve(withShownText(sheets, SSF)) : fail()), fail);
  }));
}

function SaveDialog({ suggested, onSave, onClose }) {
  const [name, setName] = useState(suggested);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const save = async (e) => {
    e.preventDefault();
    if (!name.trim()) { setError('Give the file a name.'); return; }
    setBusy(true);
    setError(null);
    try { await onSave(name.trim()); } catch (err) { setError(err.message); setBusy(false); }
  };
  return (
    <Dialog title="Save this sheet" onClose={onClose} busy={busy} error={error}>
      <form className="ui-stack" onSubmit={save}>
        <Field label="File name" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} hint="You find it again under Files." data-autofocus />
        <div className="ui-dialog-actions"><Button onClick={onClose} disabled={busy}>Cancel</Button><Button type="submit" kind="primary" busy={busy}>Save</Button></div>
      </form>
    </Dialog>
  );
}

/** A spreadsheet for lists of people. ?fileId= opens a saved one. */
export default function RosterPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const wanted = params.get('fileId');
  const [file, setFile] = useState(() => (kept && (!wanted || kept.id === wanted) ? kept : blank()));
  const [changed, setChanged] = useState(() => Boolean(kept && kept === file));
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const [dialog, setDialog] = useState(null);
  // The last grid on screen. React clears a plain ref before the sheet can be kept on leaving.
  const grid = useRef(null);
  const holdGrid = useCallback((handle) => { if (handle) grid.current = handle; }, []);
  const edits = useRef(0);
  const frame = useRef(null);
  const picker = useRef(null);
  const now = useRef(null);
  const sheets = useMemo(() => ready(file.sheets), [file.sheets]);

  const show = useCallback((next, isChanged) => { setFile(next); setChanged(isChanged); setVersion((v) => v + 1); setError(null); }, []);
  const load = useCallback(async (id) => {
    setBusy('load');
    setError(null);
    try {
      const { spreadsheet } = await api(`/spreadsheets/${id}`);
      show({ id, name: spreadsheet.name, sheets: spreadsheet.sheets?.length ? spreadsheet.sheets : blank().sheets }, false);
    } catch (e) { setError(e.status === 404 ? 'This file does not exist any more. You can start a new sheet.' : `The file could not be opened. ${e.message}`); }
    setBusy(null);
  }, [show]);
  useEffect(() => { if (wanted && now.current.file.id !== wanted) load(wanted); }, [wanted, load]);

  useLayoutEffect(() => { now.current = { file, changed }; });
  useLayoutEffect(() => {
    const warn = (e) => { if (now.current.changed) e.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
      kept = now.current.changed ? { ...now.current.file, sheets: grid.current?.getAllSheets() || now.current.file.sheets } : null;
    };
  }, []);

  // A screen has one main part, and that is the page. The grid says it of itself too, once it is drawn.
  useEffect(() => {
    const watch = new MutationObserver(() => {
      const cells = frame.current?.querySelector('main:not([role])');
      if (!cells) return;
      cells.setAttribute('role', 'group');
      cells.setAttribute('aria-label', 'Cells');
      watch.disconnect();
    });
    watch.observe(frame.current, { childList: true, subtree: true });
    return () => watch.disconnect();
  }, [version]);

  // The grid takes a cell only when Enter is pressed. Somebody who types and
  // then clicks Save, or another page, means that cell too.
  useEffect(() => {
    const finishCell = (e) => {
      const next = e.type === 'pointerdown' ? e.target : e.relatedTarget;
      if (!next || frame.current.contains(next)) return;
      const box = frame.current.querySelector('.luckysheet-input-box');
      if (Number(box?.style.zIndex) > 0) box.querySelector('.luckysheet-cell-input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    };
    document.addEventListener('pointerdown', finishCell, true);
    document.addEventListener('focusout', finishCell);
    return () => { document.removeEventListener('pointerdown', finishCell, true); document.removeEventListener('focusout', finishCell); };
  }, []);

  // The grid moves two rows per wheel event, however far the wheel turned. This follows the hand.
  useEffect(() => {
    const box = frame.current;
    const scroll = (e) => {
      if (e.ctrlKey || !e.target.closest('.fortune-sheet-overlay')) return;
      e.preventDefault();
      e.stopPropagation();
      box.querySelector('.luckysheet-scrollbar-y').scrollTop += e.deltaMode ? e.deltaY * 20 : e.deltaY;
      box.querySelector('.luckysheet-scrollbar-x').scrollLeft += e.deltaMode ? e.deltaX * 20 : e.deltaX;
    };
    box.addEventListener('wheel', scroll, { capture: true, passive: false });
    return () => box.removeEventListener('wheel', scroll, { capture: true });
  }, []);

  const store = async (name, then) => {
    const upTo = edits.current;
    const content = listed(grid.current.getAllSheets());
    const { id } = file;
    const saved = (await api(id ? `/spreadsheets/${id}` : '/spreadsheets', { method: id ? 'PUT' : 'POST', body: { name, sheets: content } })).spreadsheet;
    // The grid stays as it is; only its name and address are new.
    setFile((f) => ({ ...f, id: saved._id, name: saved.name }));
    const more = edits.current !== upTo; // typed while it was being saved
    setChanged(more);
    now.current = { file: { ...file, id: saved._id, name: saved.name }, changed: more };
    setDialog(null);
    if (then) { then(saved._id); return; }
    toast(`Saved ${saved.name}.`);
    if (!id) setParams({ fileId: saved._id }, { replace: true });
  };
  const save = async (then) => {
    if (!file.id) { setDialog({ name: true, then }); return; }
    if (then && !changed) { then(file.id); return; }
    setBusy('save');
    try { await store(file.name, then); } catch (e) { toast(`Not saved. ${e.message}`, { tone: 'bad' }); }
    setBusy(null);
  };
  /** Before the open sheet makes place for another one. */
  const replace = (run) => { if (changed) setDialog({ replace: run }); else run(); };
  const startNew = () => { setParams({}, { replace: true }); show(blank(), false); };
  const read = async (picked) => {
    setBusy('import');
    setError(null);
    try {
      const content = await importFile(picked);
      setParams({}, { replace: true });
      show({ id: null, name: picked.name.replace(/\.[^.]+$/, ''), sheets: content }, true);
    } catch (e) { setError(`Could not import "${picked.name}". ${e.message}`); }
    setBusy(null);
  };
  const saveCopy = async () => {
    try { await downloadSheets(grid.current.getAllSheets(), file.name || 'Sheet'); } catch (e) { toast(e.message, { tone: 'bad' }); }
  };
  const state = busy === 'load' ? 'Opening…' : changed ? 'Not saved yet' : file.id ? 'Saved' : 'Make a list of people, or import one';

  return (
    <div className="roster">
      <PageHeader
        title="Roster Studio"
        description={<>{file.name && <strong>{file.name}</strong>}<span role="status">{state}</span></>}
        actions={(
          <>
            <Button kind="quiet" icon={FilePlus2} onClick={() => replace(startNew)}>New</Button>
            <Button kind="quiet" icon={FolderOpen} to="/dashboard/files">Open</Button>
            <Button kind="quiet" icon={Upload} busy={busy === 'import'} onClick={() => picker.current.click()}>Import</Button>
            <Button kind="quiet" icon={Download} onClick={saveCopy}>Download</Button>
            <Button icon={Mail} onClick={() => save((id) => navigate(`/dashboard/email?draft=new&file=${id}`))}>Email these people</Button>
            <Button kind="primary" icon={Save} busy={busy === 'save'} onClick={() => save()}>Save</Button>
          </>
        )}
      />
      <input ref={picker} type="file" hidden aria-label="Excel or CSV file" accept=".xlsx,.csv" onChange={(e) => { const [picked] = e.target.files; e.target.value = ''; if (picked) replace(() => read(picked)); }} />
      {error && <p role="alert" className="roster-error">{error}</p>}
      <div ref={frame} className="roster-grid" role="region" aria-label="Spreadsheet">
        <Workbook
          key={version} ref={holdGrid} data={sheets} lang="en" allowEdit showToolbar showFormulaBar showSheetTabs
          toolbarItems={TOOLBAR} cellContextMenu={CELL_MENU} sheetTabContextMenu={TAB_MENU}
          onOp={(ops) => { if (ops.some((op) => !/^luckysheet_select/.test(op.path?.[0]))) { edits.current += 1; setChanged(true); } }}
        />
      </div>
      {dialog?.name && <SaveDialog suggested={file.name} onSave={(name) => store(name, dialog.then)} onClose={() => setDialog(null)} />}
      {dialog?.replace && (
        <Confirm title="Leave these changes behind?" action="Do not save" keep="Go back" onClose={() => setDialog(null)} run={async () => { await dialog.replace(); }}>
          <p>The open sheet has changes that are not saved. They are lost when you go on.</p>
        </Confirm>
      )}
    </div>
  );
}
