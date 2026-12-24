# 09 — Knowledge Base Ingestion & Gemini RAG Q&A

> **Status:** Production-Ready (Unified on Node Port 5000) | **Files:** [`src/pages/KnowledgePage.jsx`](../../src/pages/KnowledgePage.jsx), [`src/knowledge/`](../../src/knowledge), [`server/routes/knowledge.js`](../../server/routes/knowledge.js), [`server/models/KnowledgeDocument.js`](../../server/models/KnowledgeDocument.js), [`server/utils/knowledgeSplitter.js`](../../server/utils/knowledgeSplitter.js), [`server/utils/kbAsk.js`](../../server/utils/kbAsk.js)

---

## 1. Research & Problem Statement
- Originally, Knowledge Base ingestion lived in the deprecated Rust prototype (`backend_rs/`) on port `8000`, leaving the active Node.js server (`5000`) disconnected and lacking an actual Q&A/search capability over stored chunks.

---

## 2. Architecture & Implementation
1. **Text Splitting & Tagging (`server/utils/knowledgeSplitter.js`):**
   - `splitTextRecursively()` splits text by paragraph → sentence → word boundaries with configurable token size (default `750` tokens) and overlap (`75` tokens).
   - `extractTags()` extracts top non-stopword keywords; `formatSlackMessages()` compiles multi-turn Slack JSON threads into timestamped transcripts.
2. **Persistence (`server/models/KnowledgeDocument.js`):**
   - Stores `{ ownerUid, document_id, source_type ('file'|'slack'), file_name, tags, total_chunks, chunks }` in MongoDB. Each person sees only their own documents.
3. **RAG Q&A (`server/utils/kbAsk.js` + `POST /api/kb/ask`):**
   - Ranks the passages of all documents with BM25, without any AI service.
   - With a key, **Gemini 3.8 Flash** (`gemini-3.8-flash`) gets the question and these passages, not whole documents. Its answer is only shown when it names a passage. A quote that does not stand in the document word for word is replaced by one that does.
   - Without a key, or when Gemini fails, the page shows the matching passages and says so. When nothing fits, it says that no answer was found.
4. **The page (`src/pages/KnowledgePage.jsx`):**
   - The question comes first, then the answer with its sources, then the documents. "Show in the document" opens the document at the quote. Slack threads are added under "Advanced".

---

## 3. API Endpoints & Testing
- **Endpoints:** `GET /api/kb/documents`, `GET /api/kb/documents/:id`, `POST /api/kb/ingest/file`, `POST /api/kb/ingest/slack`, `POST /api/kb/ask`, `DELETE /api/kb/documents/:id`.
- **Tests:** [`server/tests/knowledgeBase.test.js`](../../server/tests/knowledgeBase.test.js), [`server/tests/kbAsk.test.js`](../../server/tests/kbAsk.test.js) and [`e2e/insights.spec.js`](../../e2e/insights.spec.js).
