// A stand-in for tests; ignored in production.
const HOST = (process.env.NODE_ENV !== 'production' && process.env.TEST_GOOGLE_URL) || 'https://generativelanguage.googleapis.com';

// Tried in order. The "-latest" aliases track Google's current Flash models,
// so the app keeps working as older model IDs are retired (several fixed IDs
// started returning 404). Lite first: it answers in ~2s for short prompts.
// Override with GEMINI_MODEL to put a specific model first.
const DEFAULT_MODELS = ['gemini-flash-lite-latest', 'gemini-flash-latest'];

// Per-model request limit. Without it a stalled model kept a request (and
// the user waiting on "Save meeting") open for 25s+ before falling back.
const DEFAULT_TIMEOUT_MS = Number(process.env.GEMINI_TIMEOUT_MS) || 8000;

/**
 * Calls Google Gemini generateContent with automatic multi-model fallback
 * on 404/429/5xx responses or timeouts. Returns { text, model } or null.
 */
async function generateGeminiText({
  prompt,
  systemInstruction,
  responseMimeType,
  temperature = 0.2,
  apiKey = process.env.GEMINI_API_KEY,
  models = DEFAULT_MODELS,
  timeoutMs = DEFAULT_TIMEOUT_MS,
}) {
  const key = (apiKey || '').trim();
  if (!key) return null;

  const customModel = (process.env.GEMINI_MODEL || '').trim();
  const candidates = customModel ? [customModel, ...models.filter((m) => m !== customModel)] : models;

  const body = {
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: { temperature },
  };
  if (responseMimeType) {
    body.generationConfig.responseMimeType = responseMimeType;
  }
  if (systemInstruction) {
    body.systemInstruction = { parts: [{ text: systemInstruction }] };
  }

  for (const model of candidates) {
    const url = `${HOST}/v1beta/models/${model}:generateContent`;
    try {
      const res = await fetch(url, {
        method: 'POST',
        // Key in a header, not the URL, so it never lands in proxy/access logs
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) {
        if ([404, 429, 500, 502, 503, 504].includes(res.status)) continue;
        return null;
      }
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (text) return { text, model };
    } catch {
      // Timeout or network error: try the next model
      continue;
    }
  }

  return null;
}

module.exports = { generateGeminiText, DEFAULT_MODELS, DEFAULT_TIMEOUT_MS };
