const PDFDocument = require('pdfkit');

// The fonts every PDF reader has cover only Western European letters.
const PRINTABLE = /^[\s\u0020-\u00ff–—‘’“”•…€™ŠšŽžŒœŸ]*$/;

/** A table on as many pages as it needs, its head repeated on each. Resolves to a Buffer. */
module.exports = function tablePdf({ title, note, columns, rows }) {
  const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 40, info: { Title: title } });
  const parts = [];
  doc.on('data', (part) => parts.push(part));
  const done = new Promise((resolve, reject) => { doc.on('end', () => resolve(Buffer.concat(parts))); doc.on('error', reject); });

  const { left, right, bottom } = doc.page.margins;
  const width = (doc.page.width - left - right) / columns.length;
  const cell = { width: width - 8 };
  const line = (values, font) => {
    doc.font(font).fontSize(9);
    const texts = values.map((v) => String(v ?? ''));
    const height = Math.min(200, Math.max(...texts.map((t) => doc.heightOfString(t || ' ', cell)))) + 8;
    if (doc.y + height > doc.page.height - bottom) { doc.addPage(); if (font !== 'Helvetica-Bold') line(columns, 'Helvetica-Bold'); doc.font(font); }
    const { y } = doc;
    texts.forEach((t, i) => doc.text(t, left + i * width, y + 4, { ...cell, height: height - 8, ellipsis: true }));
    doc.moveTo(left, y + height).lineTo(doc.page.width - right, y + height).lineWidth(0.5).strokeColor('#999999').stroke();
    doc.x = left;
    doc.y = y + height;
  };

  doc.font('Helvetica-Bold').fontSize(18).text(title);
  doc.font('Helvetica').fontSize(10).text(note);
  if (rows.some((row) => row.some((v) => !PRINTABLE.test(String(v ?? ''))))) {
    doc.text('Some letters cannot be shown in a PDF. The CSV and Excel files have them all.');
  }
  doc.moveDown();
  line(columns, 'Helvetica-Bold');
  rows.forEach((row) => line(row, 'Helvetica'));
  if (!rows.length) doc.moveDown().text('No records yet.');
  doc.end();
  return done;
};
