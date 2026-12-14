const PDFDocument = require('pdfkit');
const JSZip = require('jszip');
const { extractDocumentText, UnsupportedDocumentError } = require('../utils/documentText');

function makePdf(text) {
  return new Promise((resolve) => {
    const doc = new PDFDocument();
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.text(text);
    doc.end();
  });
}

// Smallest valid .docx: content types, package rels and one paragraph
async function makeDocx(text) {
  const zip = new JSZip();
  zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>${text}</w:t></w:r></w:p></w:body></w:document>`);
  return zip.generateAsync({ type: 'nodebuffer' });
}

describe('extractDocumentText', () => {
  // unpdf is ESM-only and Jest's Babel transform can't load it, so this case
  // runs in a child Node process — the same runtime the server uses.
  test('reads text from a PDF', async () => {
    const buf = await makePdf('Phoenix budget owner is Priya');
    const { spawnSync } = require('child_process');
    const path = require('path');
    const script = `
      const { extractDocumentText } = require(${JSON.stringify(path.join(__dirname, '..', 'utils', 'documentText.js'))});
      const chunks = [];
      process.stdin.on('data', (c) => chunks.push(c));
      process.stdin.on('end', async () => {
        try { process.stdout.write(await extractDocumentText(Buffer.concat(chunks), 'policy.pdf')); }
        catch (e) { process.stderr.write(e.message); process.exit(1); }
      });`;
    const out = spawnSync(process.execPath, ['-e', script], { input: buf, encoding: 'utf8', timeout: 20000 });
    expect(out.stderr).toBe('');
    expect(out.stdout).toContain('Phoenix budget owner is Priya');
  });

  test('reads text from a DOCX', async () => {
    const buf = await makeDocx('Launch moved to January 15');
    const text = await extractDocumentText(buf, 'notes.DOCX');
    expect(text).toBe('Launch moved to January 15');
  });

  test('reads plain text and normalizes whitespace', async () => {
    const text = await extractDocumentText(Buffer.from('line one\r\n\r\n\r\n\r\nline two  \n'), 'a.txt');
    expect(text).toBe('line one\n\nline two');
  });

  test('rejects old .doc and unknown binary types with a clear message', async () => {
    await expect(extractDocumentText(Buffer.from('x'), 'old.doc')).rejects.toBeInstanceOf(UnsupportedDocumentError);
    await expect(extractDocumentText(Buffer.from('x'), 'photo.png')).rejects.toThrow(/Unsupported file type/);
  });
});
