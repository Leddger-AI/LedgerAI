// {{variables}} in a message. The server has the same rules in utils/emailTemplate.js.

/** "Start Date" and "{{ start date }}" are both start_date. */
export function normHeader(h) {
  return String(h || '').toLowerCase().trim().replace(/\s+/g, '_').replace(/[^a-z0-9_]/g, '');
}

export function extractVars(...texts) {
  const found = texts.flatMap((text) => [...String(text || '').matchAll(/{{\s*([^{}]+?)\s*}}/g)].map(([, name]) => normHeader(name)));
  return [...new Set(found.filter(Boolean))];
}
