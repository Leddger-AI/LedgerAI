const SubCommandCenter = require('../core/SubCommandCenter');
const KnowledgeDocument = require('../models/KnowledgeDocument');

class KnowledgeResearchCommand extends SubCommandCenter {
  constructor() {
    super({
      name: 'KnowledgeResearch',
      description: 'Knowledge Base ingestion, recursive chunking and Gemini RAG Q&A',
      prefixes: ['/api/kb'],
    });
  }

  async runResearch(ownerUid) {
    const docsCount = await KnowledgeDocument.countDocuments({ ownerUid }).catch(() => 0);

    return {
      domain: this.name,
      status: 'healthy',
      knowledgeDocsCount: docsCount,
    };
  }
}

module.exports = KnowledgeResearchCommand;
