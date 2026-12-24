// The same rules as server/utils/csv.js: a title from an invitation must not
// run as a formula in a spreadsheet, and Excel must read the file as UTF-8.
function csvCell(value) {
  const text = String(value ?? '');
  const isFormula = typeof value === 'string' && /^[=+\-@\t\r\n＝＋－＠]/.test(text) && !/^[+-][\d\s().,-]*$/.test(text);
  return `"${(isFormula ? `'${text}` : text).replace(/"/g, '""')}"`;
}
export const csvFile = (rows) => new Blob([`\uFEFF${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}`], { type: 'text/csv;charset=utf-8' });
