// CSV files that open safely in a spreadsheet. Names and answers come from
// other people, and a cell that starts with = + - or @ would run as a formula.
// https://owasp.org/www-community/attacks/CSV_Injection
const FORMULA = /^[=+\-@\t\r\n＝＋－＠]/;
const PLAIN_NUMBER = /^[+-][\d\s().,-]*$/; // a phone number or a negative number stays as it is

function csvCell(value) {
  const text = String(value ?? '');
  const safe = typeof value === 'string' && FORMULA.test(text) && !PLAIN_NUMBER.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}
const rowsToCsv = (rows) => rows.map((row) => row.map(csvCell).join(',')).join('\n');
/** With the mark that makes Excel read it as UTF-8, so names keep their letters. */
const csvFile = (rows) => `\uFEFF${rowsToCsv(rows)}`;

module.exports = { csvCell, rowsToCsv, csvFile };
