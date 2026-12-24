export const MOST_BYTES = 2 * 1024 * 1024;
export const sizeText = (bytes) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);

/** A PDF starts with %PDF- somewhere in its first 1,024 bytes; its name and type say nothing for sure. */
export const isPdf = (bytes) => new TextDecoder('latin1').decode(bytes.subarray(0, 1024)).includes('%PDF-');

/** What is wrong with a chosen file, or nothing. */
export async function pdfProblem(file) {
  if (!file.size) return 'This file is empty. Choose another one.';
  if (file.size > MOST_BYTES) return `This file has ${sizeText(file.size)}. It must be 2 MB or smaller: save it again with smaller pictures.`;
  try {
    if (!isPdf(new Uint8Array(await file.slice(0, 1024).arrayBuffer()))) return 'This file is not a PDF. Save it as a PDF first, then choose it again.';
  } catch { return 'This file could not be read. Choose it again.'; }
  return undefined;
}
