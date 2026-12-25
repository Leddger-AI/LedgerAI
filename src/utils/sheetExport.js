const richText = (cell) => (Array.isArray(cell.ct?.s) ? cell.ct.s.map((part) => part.v ?? '').join('') : undefined);

/** What the cell shows: a date or an amount as it is written there, not the number behind it. */
function shown(cell) {
  if (cell === null || cell === undefined) return '';
  if (typeof cell !== 'object') return cell;
  return cell.m ?? richText(cell) ?? cell.v ?? '';
}

/** A cell for Excel. Numbers and dates stay what they are, so they can be summed and sorted. */
function forExcel(cell) {
  if (cell === null || cell === undefined || cell === '') return null;
  if (typeof cell !== 'object') return cell;
  const value = cell.v ?? richText(cell) ?? cell.m ?? null;
  if (value === '') return null;
  const format = cell.ct?.fa;
  if (typeof value === 'number' && format && !/^(general|@)$/i.test(format)) return { t: 'n', v: value, z: format };
  return cell.ct?.t === 'd' && cell.m !== undefined ? cell.m : value;
}

// FortuneSheet keeps cells as a full grid (`data`) or a sparse list (`celldata`).
function rowsOf(sheet, read) {
  if (Array.isArray(sheet.data)) return sheet.data.map((row) => (row || []).map(read));
  const rows = [];
  for (const { r, c, v } of sheet.celldata || []) (rows[r] ||= [])[c] = v;
  return Array.from(rows, (row) => Array.from(row || [], read));
}
export const sheetToRows = (sheet) => rowsOf(sheet, shown);

/** The grid is always larger than what is in it. The file ends with the last filled cell. */
function trimmed(rows) {
  const lines = rows.map((row) => row.slice(0, row.findLastIndex((value) => value !== null) + 1));
  return lines.slice(0, lines.findLastIndex((row) => row.length) + 1);
}

// Excel allows 31 characters, no []:*?/\ and no duplicates (ignoring case).
function excelSheetName(name, index, taken) {
  const base = String(name || `Sheet${index + 1}`).replace(/[[\]:*?/\\]/g, ' ').trim().slice(0, 31) || `Sheet${index + 1}`;
  let unique = base;
  for (let n = 2; taken.has(unique.toLowerCase()); n += 1) unique = `${base.slice(0, 27)} (${n})`;
  taken.add(unique.toLowerCase());
  return unique;
}

/** Downloads the sheets as an .xlsx file. Fails if there is nothing to export. */
export async function downloadSheets(sheets, fileName) {
  if (!Array.isArray(sheets) || sheets.length === 0) throw new Error('This file has no sheets to export.');
  const XLSX = await import('xlsx'); // large, so only when somebody downloads a file
  const workbook = XLSX.utils.book_new();
  const taken = new Set();
  sheets.forEach((sheet, index) => {
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(trimmed(rowsOf(sheet, forExcel))), excelSheetName(sheet.name, index, taken));
  });
  XLSX.writeFile(workbook, `${fileName}.xlsx`);
}
