// Hisaab server: serves the voice app and two optional AI endpoints.
// Zero dependencies. Starts without any keys or .env file.
const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(__dirname, "public");
const GEMINI_API_KEY = (process.env.GEMINI_API_KEY || "").trim();
const GEMINI_MODEL = (process.env.GEMINI_MODEL || "gemini-2.5-flash").trim();
const SARVAM_API_KEY = (process.env.SARVAM_API_KEY || "").trim();

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".webm": "audio/webm",
  ".mp3": "audio/mpeg",
  ".webmanifest": "application/manifest+json",
};

function sendJson(res, status, data) {
  res.writeHead(status, { "Content-Type": MIME[".json"], "Cache-Control": "no-store" });
  res.end(JSON.stringify(data));
}

function readBody(req, limitBytes) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (c) => {
      size += c.length;
      if (size > limitBytes) {
        reject(new Error("Body too large"));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

// ---- Optional: Gemini understands messy sentences the built-in parser misses ----
const UNDERSTAND_PROMPT = `You extract wage-diary entries for Indian daily-wage construction workers.
The text is speech in Bengali, Hindi, English or a mix (romanized or native script).
Return ONLY JSON with keys:
intent: one of "WORK" (a day of work and the promised wage), "PAYMENT" (money received from a contractor), "DUES" (asking who owes how much), "HISTORY" (asking for a summary), "UNKNOWN".
contractor: the contractor/thekedar name as spoken, or null.
site: the work site name, or null.
amount: rupees as an integer, or null. Convert number words, e.g. "saade chhe sau" = 650, "do hazaar" = 2000.
daysAgo: 0 for today, 1 for yesterday (kal, gotokal), 2 for day before (porshu, parson).
advance: true if the payment is an advance.
Never invent values that were not said.`;

async function understandWithGemini(text, contractors) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent`;
  const body = {
    contents: [
      {
        parts: [
          { text: `${UNDERSTAND_PROMPT}\nKnown contractors: ${JSON.stringify(contractors || [])}\nText: ${JSON.stringify(text)}` },
        ],
      },
    ],
    generationConfig: { temperature: 0, responseMimeType: "application/json" },
  };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": GEMINI_API_KEY },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    if (!r.ok) throw new Error(`Gemini HTTP ${r.status}`);
    const data = await r.json();
    const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
    const parsed = JSON.parse(raw.replace(/^```json\s*|```$/g, ""));
    return {
      intent: String(parsed.intent || "UNKNOWN").toUpperCase(),
      contractor: parsed.contractor || null,
      site: parsed.site || null,
      amount: Number.isFinite(Number(parsed.amount)) && Number(parsed.amount) > 0 ? Math.round(Number(parsed.amount)) : null,
      daysAgo: [0, 1, 2].includes(Number(parsed.daysAgo)) ? Number(parsed.daysAgo) : 0,
      advance: Boolean(parsed.advance),
    };
  } finally {
    clearTimeout(timer);
  }
}

// ---- Optional: Sarvam speech-to-text for browsers without built-in recognition ----
async function transcribeWithSarvam(audioBuffer, mimeType, languageCode) {
  const form = new FormData();
  const ext = mimeType.includes("ogg") ? "ogg" : mimeType.includes("mp4") ? "m4a" : "webm";
  form.append("file", new Blob([audioBuffer], { type: mimeType }), `note.${ext}`);
  form.append("language_code", languageCode || "unknown");
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20000);
  try {
    const r = await fetch("https://api.sarvam.ai/speech-to-text", {
      method: "POST",
      headers: { "api-subscription-key": SARVAM_API_KEY },
      body: form,
      signal: ctrl.signal,
    });
    if (!r.ok) throw new Error(`Sarvam HTTP ${r.status}`);
    const data = await r.json();
    return { transcript: data.transcript || "", language: data.language_code || languageCode };
  } finally {
    clearTimeout(timer);
  }
}

async function handleApi(req, res, pathname) {
  if (pathname === "/api/config" && req.method === "GET") {
    return sendJson(res, 200, {
      understand: GEMINI_API_KEY ? "gemini" : null,
      transcribe: SARVAM_API_KEY ? "sarvam" : null,
    });
  }
  if (pathname === "/api/understand" && req.method === "POST") {
    if (!GEMINI_API_KEY) return sendJson(res, 501, { error: "key not set", detail: "GEMINI_API_KEY is not set. The built-in parser is used instead." });
    try {
      const body = JSON.parse((await readBody(req, 20000)).toString("utf8") || "{}");
      const text = String(body.text || "").slice(0, 500);
      if (!text) return sendJson(res, 400, { error: "text required" });
      return sendJson(res, 200, await understandWithGemini(text, body.contractors));
    } catch (e) {
      return sendJson(res, 502, { error: "understand failed", detail: String(e.message || e) });
    }
  }
  if (pathname === "/api/transcribe" && req.method === "POST") {
    if (!SARVAM_API_KEY) return sendJson(res, 501, { error: "key not set", detail: "SARVAM_API_KEY is not set." });
    try {
      const audio = await readBody(req, 5 * 1024 * 1024);
      const lang = new URL(req.url, "http://x").searchParams.get("lang") || "unknown";
      const mime = (req.headers["content-type"] || "audio/webm").split(";")[0];
      return sendJson(res, 200, await transcribeWithSarvam(audio, mime, lang));
    } catch (e) {
      return sendJson(res, 502, { error: "transcribe failed", detail: String(e.message || e) });
    }
  }
  if (pathname === "/api/health") return sendJson(res, 200, { ok: true });
  return sendJson(res, 404, { error: "not found" });
}

function serveStatic(req, res, pathname) {
  let rel;
  try {
    rel = decodeURIComponent(pathname);
  } catch {
    res.writeHead(400);
    return res.end("Bad request");
  }
  if (rel === "/") rel = "/index.html";
  const filePath = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!filePath.startsWith(PUBLIC_DIR + path.sep)) {
    res.writeHead(403);
    return res.end("Forbidden");
  }
  fs.stat(filePath, (err, stat) => {
    const target = !err && stat.isFile() ? filePath : path.join(PUBLIC_DIR, "index.html");
    const ext = path.extname(target).toLowerCase();
    res.writeHead(200, {
      "Content-Type": MIME[ext] || "application/octet-stream",
      "Cache-Control": ext === ".html" ? "no-cache" : "public, max-age=300",
    });
    fs.createReadStream(target).pipe(res);
  });
}

const server = http.createServer((req, res) => {
  const { pathname } = new URL(req.url, "http://localhost");
  if (pathname.startsWith("/api/")) {
    handleApi(req, res, pathname).catch((e) => sendJson(res, 500, { error: String(e.message || e) }));
    return;
  }
  serveStatic(req, res, pathname);
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Hisaab is running on http://localhost:${PORT}`);
  console.log(`Gemini understanding: ${GEMINI_API_KEY ? "on" : "key not set (built-in parser in use)"}`);
  console.log(`Sarvam transcription: ${SARVAM_API_KEY ? "on" : "key not set (browser speech in use)"}`);
});
