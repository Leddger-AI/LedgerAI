// A cell's value for export. Numbers stay numbers so they can still be summed;
// dates use their displayed text, because the raw value is only a serial number.
function cellValue(cell) {
  if (cell === null || cell === undefined) return '';
  if (typeof cell !== 'object') return cell;
  const richText = Array.isArray(cell.ct?.s) ? cell.ct.s.map((part) => part.v ?? '').join('') : undefined;
  if (cell.ct?.t === 'd' && cell.m !== undefined) return cell.m;
  return cell.v ?? richText ?? cell.m ?? '';
}

// FortuneSheet keeps cells as a full grid (`data`) or a sparse list (`celldata`).
export function sheetToRows(sheet) {
  if (Array.isArray(sheet.data)) {
    return sheet.data.map((row) => (row || []).map(cellValue));
  }
  const rows = [];
  for (const { r, c, v } of sheet.celldata || []) {
    (rows[r] ||= [])[c] = cellValue(v);
  }
  return Array.from(rows, (row) => Array.from(row || [], (value) => value ?? ''));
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
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(sheetToRows(sheet)), excelSheetName(sheet.name, index, taken));
  });
  XLSX.writeFile(workbook, `${fileName}.xlsx`);
}
