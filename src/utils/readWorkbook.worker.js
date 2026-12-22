import * as XLSX from 'xlsx';

self.onmessage = ({ data }) => {
  try {
    const workbook = XLSX.read(new Uint8Array(data), { type: 'array' });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    self.postMessage({
      headerRow: XLSX.utils.sheet_to_json(sheet, { header: 1 })[0] || [],
      rows: XLSX.utils.sheet_to_json(sheet, { defval: '' }),
    });
  } catch (error) {
    self.postMessage({ error: error.message || 'Could not read this file.' });
  }
};
