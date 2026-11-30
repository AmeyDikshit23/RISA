// Vercel serverless function: thin proxy to the Gemini API so the API key never reaches the browser.
// The browser runs the agent loop and executes all tools locally against the live workspace data;
// this function only forwards the model request. GET reports whether a key is configured.
const DEFAULT_MODELS = ['gemini-3.6-flash', 'gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-flash-latest', 'gemini-2.5-flash'];

export default async function handler(req, res) {
  const key = process.env.GEMINI_API_KEY;
  const models = (process.env.GEMINI_MODEL ? process.env.GEMINI_MODEL.split(',').map((s) => s.trim()) : []).concat(DEFAULT_MODELS).filter((m, i, a) => m && a.indexOf(m) === i);
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'GET') return res.status(200).json({ configured: !!key, models });
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' });
  if (!key) return res.status(503).json({ error: 'GEMINI_API_KEY is not set on the server. Add it in Vercel → Project → Settings → Environment Variables, then redeploy.' });
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { return res.status(400).json({ error: 'Invalid JSON' }); } }
  const payload = { contents: body?.contents, systemInstruction: body?.systemInstruction, tools: body?.tools, toolConfig: body?.toolConfig, generationConfig: body?.generationConfig };
  if (!Array.isArray(payload.contents) || !payload.contents.length) return res.status(400).json({ error: 'contents required' });
  if (JSON.stringify(payload).length > 900000) return res.status(413).json({ error: 'Request too large' });
  let last = null;
  for (const m of models) {
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(payload) });
      const j = await r.json().catch(() => ({}));
      if (r.ok) return res.status(200).json({ ...j, modelUsed: m });
      last = { status: r.status, error: j?.error?.message || `HTTP ${r.status}`, model: m };
      const modelProblem = r.status === 404 || r.status === 429 || r.status >= 500 || (r.status === 400 && /model|not found|not supported|unavailable/i.test(last.error));
      if (!modelProblem) break; // a real request error: do not retry other models
    } catch (e) { last = { status: 502, error: String(e.message || e), model: m }; }
  }
  return res.status(last?.status || 502).json({ error: `${last?.error} (model ${last?.model})` });
}
