/**
 * Turns an uploaded Knowledge Base file into plain text.
 * PDF and DOCX are binary formats: reading them as UTF-8 produced garbage,
 * so they go through real parsers. Unsupported types are rejected clearly.
 */
const path = require('path');

const TEXT_EXTENSIONS = new Set(['.txt', '.md', '.markdown', '.csv', '.json', '.log']);

class UnsupportedDocumentError extends Error {
  constructor(message) {
    super(message);
    this.name = 'UnsupportedDocumentError';
    this.status = 415;
  }
}

const clean = (text) => String(text || '')
  .replace(/\0/g, '')
  .replace(/\r\n?/g, '\n')
  .replace(/[ \t]+\n/g, '\n')
  .replace(/\n{3,}/g, '\n\n')
  .trim();

async function extractPdf(buffer) {
  // unpdf is ESM-only; load it on demand so startup stays light
  const { extractText, getDocumentProxy } = await import('unpdf');
  const pdf = await getDocumentProxy(new Uint8Array(buffer));
  const { text } = await extractText(pdf, { mergePages: true });
  return Array.isArray(text) ? text.join('\n\n') : text;
}

async function extractDocx(buffer) {
  const mammoth = require('mammoth');
  const { value } = await mammoth.extractRawText({ buffer });
  return value;
}

/**
 * @param {Buffer} buffer file contents
 * @param {string} fileName original name (used for the extension)
 * @returns {Promise<string>} cleaned plain text ('' if the file has no text)
 */
async function extractDocumentText(buffer, fileName = '') {
  const ext = path.extname(String(fileName)).toLowerCase();
  if (ext === '.pdf') return clean(await extractPdf(buffer));
  if (ext === '.docx') return clean(await extractDocx(buffer));
  if (ext === '.doc') {
    throw new UnsupportedDocumentError('Old .doc files are not supported. Save the file as .docx or PDF and upload it again.');
  }
  if (TEXT_EXTENSIONS.has(ext) || ext === '') return clean(buffer.toString('utf8'));
  throw new UnsupportedDocumentError(`Unsupported file type "${ext}". Upload PDF, DOCX, TXT, Markdown or CSV.`);
}

module.exports = { extractDocumentText, UnsupportedDocumentError };
