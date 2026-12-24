import * as XLSX from 'xlsx';

self.onmessage = ({ data }) => {
  try {
    const workbook = XLSX.read(new Uint8Array(data), { type: 'array' });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    // As shown in the file: a date reads "24/12/2026", not its serial number.
    self.postMessage({ grid: XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', raw: false, blankrows: false }) });
  } catch (error) {
    self.postMessage({ error: error.message || 'Could not read this file.' });
  }
};
