// Excel has one format, "short date", that it shows the way the computer is set:
// 15/01/2027 in London, 1/15/2027 in New York. A file only says "m/d/yy" for it.
const PARTS = { day: 'dd', month: 'mm', year: 'yyyy' };
const literal = (text) => text.replace(/[^/-]/g, '\\$&'); // a dot alone has a meaning of its own: parts of a second
export const localDate = () => new Intl.DateTimeFormat(undefined, { day: '2-digit', month: '2-digit', year: 'numeric' })
  .formatToParts(new Date()).map(({ type, value }) => PARTS[type] || literal(value)).join('');

/** A format that `SSF` understands: many programs write dd.mm.yyyy without marking the dots as plain text. */
const readable = (format) => format.replace(/^m\/d\/yy(?=$| h:mm$)/, () => localDate()).replace(/([dmy])\.(?!0)/gi, '$1\\.');
const shownText = (value, format, SSF) => { try { return SSF.format(format, value); } catch { return String(value); } }; // an odd format must not stop the rest

/** For SheetJS: fills in what a number shows where the package could not read its format. */
export function completeSheet(sheet, SSF) {
  for (const cell of Object.values(sheet)) if (cell?.t === 'n' && cell.w === undefined && cell.z) cell.w = shownText(cell.v, readable(String(cell.z)), SSF);
  return sheet;
}

/**
 * For the grid: its Excel reader gives a cell its format, but not the text it shows.
 * So a date read "46402", and went into emails like that.
 */
export function withShownText(sheets, SSF) {
  const complete = (cell) => {
    const value = Number(cell?.v);
    if (typeof cell?.v !== 'string' || String(value) !== cell.v || cell.ct?.fa === '@') return cell; // text, such as 00123
    if (!cell.ct?.fa || /^general$/i.test(cell.ct.fa)) return { ...cell, v: value, m: cell.v, ct: { fa: 'General', t: 'n' } };
    const fa = readable(cell.ct.fa);
    return { ...cell, v: value, m: shownText(value, fa, SSF), ct: { fa, t: SSF.is_date(fa) ? 'd' : 'n' } };
  };
  return sheets.map((sheet) => ({ ...sheet, celldata: (sheet.celldata || []).map((item) => ({ ...item, v: complete(item.v) })) }));
}
