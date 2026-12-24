const READ_TIMEOUT_MS = 20000;

/** Text files are UTF-8 today; older Excel versions write the Windows alphabet. */
function decode(buffer) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buffer); } catch { return new TextDecoder('windows-1252').decode(buffer); }
}

/**
 * Reads the first sheet of an uploaded .xlsx, .xls or .csv file as rows of cells.
 *
 * The npm release of `xlsx` has known flaws when it parses a hostile file: it can
 * alter built-in objects or hang. So it runs in a worker, away from the page and
 * the signed-in session, and is stopped if it takes too long.
 *
 * @returns {Promise<string[][]>}
 */
export async function readWorkbook(file) {
  const buffer = await file.arrayBuffer();
  if (/\.(csv|tsv|txt)$/i.test(file.name)) {
    const { default: Papa } = await import('papaparse');
    return Papa.parse(decode(buffer), { skipEmptyLines: 'greedy' }).data;
  }
  const worker = new Worker(new URL('./readWorkbook.worker.js', import.meta.url), { type: 'module' });
  let timer;
  try {
    return await new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error('This file took too long to read.')), READ_TIMEOUT_MS);
      worker.onmessage = ({ data }) => (data.error ? reject(new Error(data.error)) : resolve(data.grid));
      worker.onerror = () => reject(new Error('Could not read this file.'));
      worker.postMessage(buffer, [buffer]);
    });
  } finally {
    clearTimeout(timer);
    worker.terminate();
  }
}
