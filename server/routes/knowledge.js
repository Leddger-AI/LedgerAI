// The person's own documents, and questions about them.
const express = require('express');
const multer = require('multer');
const { v4: uuidv4 } = require('uuid');
const verifyToken = require('../middleware/auth');
const KnowledgeDocument = require('../models/KnowledgeDocument');
const { extractDocumentText } = require('../utils/documentText');
const { askKnowledgeBase, textOf } = require('../utils/kbAsk');
const { estimateTokens, extractTags, formatSlackMessages, splitTextRecursively } = require('../utils/knowledgeSplitter');
const { InvalidRequest, route } = require('../utils/route');

const router = express.Router();
// Browsers send file names as UTF-8.
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 }, defParamCharset: 'utf8' });
const keyOf = (req) => String(req.headers['x-gemini-api-key'] || process.env.GEMINI_API_KEY || '').trim();
const listed = ({ document_id, source_type, file_name, created_at }) => ({ document_id, source_type, file_name, created_at });

async function addDocument(ownerUid, source_type, file_name, text) {
  if (await KnowledgeDocument.exists({ ownerUid, file_name })) {
    throw new InvalidRequest(`You already have a document called ${file_name}. Delete it first, or use another name.`, 409);
  }
  const document_id = `kb_${uuidv4().slice(0, 12)}`;
  const chunks = splitTextRecursively(text).map((content, i) => ({ chunk_id: `${document_id}_chunk_${i}`, content, tokens_count: estimateTokens(content) }));
  const doc = await KnowledgeDocument.create({ ownerUid, document_id, source_type, file_name, tags: extractTags(text), total_chunks: chunks.length, chunks });
  return listed(doc);
}

router.get('/kb/documents', verifyToken, route('Your documents could not be loaded.', async (req, res) => {
  const docs = await KnowledgeDocument.find({ ownerUid: req.user.uid }).select('-chunks').sort({ created_at: -1 }).lean();
  res.json({ documents: docs.map(listed), ai: Boolean(keyOf(req)) });
}));

router.get('/kb/documents/:id', verifyToken, route('The document could not be opened.', async (req, res) => {
  const doc = await KnowledgeDocument.findOne({ ownerUid: req.user.uid, document_id: req.params.id }).lean();
  if (!doc) throw new InvalidRequest('This document no longer exists.', 404);
  res.json({ document: { ...listed(doc), text: textOf(doc) } });
}));

router.post('/kb/ingest/file', verifyToken, upload.single('file'), route('The document could not be added. Try again.', async (req, res) => {
  if (!req.file) throw new InvalidRequest('No file uploaded');
  const name = req.file.originalname || 'document.txt';
  let text;
  try {
    text = await extractDocumentText(req.file.buffer, name);
  } catch (error) {
    if (error.status === 415) throw new InvalidRequest(error.message, 415);
    console.error('KB text extraction failed:', error);
    throw new InvalidRequest('Could not read text from this file. It may be scanned, encrypted or damaged.', 422);
  }
  if (!text) throw new InvalidRequest('There is no text in this file. A scanned PDF needs text recognition first.');
  res.status(201).json({ document: await addDocument(req.user.uid, 'file', name, text) });
}));

router.post('/kb/ingest/slack', verifyToken, route('The thread could not be added. Try again.', async (req, res) => {
  const { messages, name } = req.body || {};
  const text = Array.isArray(messages) ? formatSlackMessages(messages.filter((m) => m && String(m.text || '').trim())) : '';
  if (!text) throw new InvalidRequest('No message with a text was found.');
  const file_name = String(name || '').trim().slice(0, 120) || `Slack thread, ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`;
  res.status(201).json({ document: await addDocument(req.user.uid, 'slack', file_name, text) });
}));

router.delete('/kb/documents/:id', verifyToken, route('The document could not be deleted.', async (req, res) => {
  const { deletedCount } = await KnowledgeDocument.deleteOne({ ownerUid: req.user.uid, document_id: req.params.id });
  if (!deletedCount) throw new InvalidRequest('This document no longer exists.', 404);
  res.json({ deleted: true });
}));

router.post('/kb/ask', verifyToken, route('The question could not be answered. Try again.', async (req, res) => {
  const question = String(req.body?.question || '').trim();
  if (!question) throw new InvalidRequest('Write a question first.');
  if (question.length > 1000) throw new InvalidRequest('Use at most 1,000 characters for a question.');
  res.json(await askKnowledgeBase({ ownerUid: req.user.uid, question, apiKey: keyOf(req) }));
}));

module.exports = router;
