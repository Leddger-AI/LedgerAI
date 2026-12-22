const READ_TIMEOUT_MS = 20000;

/**
 * Reads the first sheet of an uploaded .xlsx, .xls or .csv file.
 *
 * The npm release of `xlsx` has known flaws when it parses a hostile file: it can
 * alter built-in objects or hang. So it runs in a worker, away from the page and
 * the signed-in session, and is stopped if it takes too long.
 *
 * @returns {Promise<{headerRow: any[], rows: object[]}>}
 */
export async function readWorkbook(file) {
  const buffer = await file.arrayBuffer();
  const worker = new Worker(new URL('./readWorkbook.worker.js', import.meta.url), { type: 'module' });
  let timer;
  try {
    return await new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error('This file took too long to read.')), READ_TIMEOUT_MS);
      worker.onmessage = ({ data }) => (data.error ? reject(new Error(data.error)) : resolve(data));
      worker.onerror = () => reject(new Error('Could not read this file.'));
      worker.postMessage(buffer, [buffer]);
    });
  } finally {
    clearTimeout(timer);
    worker.terminate();
  }
}
