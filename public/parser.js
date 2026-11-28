// Hisaab built-in understanding: turns a spoken sentence (Bengali, Hindi,
// English or a mix, native script or romanized) into a wage-diary intent.
// Works fully offline and without any API key.
(function (root) {
  "use strict";

  // ---------- normalisation ----------
  const BN_DIGITS = "০১২৩৪৫৬৭৮৯";
  const DEV_DIGITS = "०१२३४५६७८९";

  function normalise(text) {
    let s = String(text || "").toLowerCase();
    s = s.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));
    s = s.replace(/[०-९]/g, (d) => String(DEV_DIGITS.indexOf(d)));
    s = s.replace(/(\d),(?=\d)/g, "$1"); // 2,000 -> 2000
    s = s.replace(/₹\s*/g, " ₹ ");
    s = s.replace(/(\d)\s*(k)\b/g, (m, d) => d + "000"); // 2k -> 2000
    s = s.replace(/(\d)(?=\p{L})/gu, "$1 "); // 650taka -> 650 taka
    s = s.replace(/[^\p{L}\p{M}\p{N}₹]+/gu, " ");
    return s.trim();
  }

  function tokens(text) {
    const n = normalise(text);
    return n ? n.split(/\s+/) : [];
  }

  // Original-case tokens (to display names like "Bablu"), aligned with tokens().
  function displayTokens(text) {
    let s = String(text || "");
    s = s.replace(/(\d),(?=\d)/g, "$1").replace(/₹\s*/g, " ₹ ");
    s = s.replace(/(\d)(?=\p{L})/gu, "$1 ");
    s = s.replace(/[^\p{L}\p{M}\p{N}₹]+/gu, " ").trim();
    return s ? s.split(/\s+/) : [];
  }

  // ---------- numbers ----------
  const UNITS = {
    // romanized Hindi / Bengali / English
    ek: 1, one: 1, do: 2, dui: 2, du: 2, two: 2, teen: 3, tin: 3, three: 3,
    char: 4, chaar: 4, four: 4, paanch: 5, panch: 5, pach: 5, five: 5,
    chhe: 6, chhah: 6, chah: 6, chhoy: 6, choy: 6, chho: 6, six: 6,
    saat: 7, sat: 7, seven: 7, aath: 8, aat: 8, eight: 8, nau: 9, nine: 9,
    das: 10, dosh: 10, ten: 10, bees: 20, bish: 20, kuri: 20, twenty: 20,
    pachas: 50, pachaas: 50, pochash: 50, fifty: 50,
    // Bengali script
    "এক": 1, "দুই": 2, "দু": 2, "তিন": 3, "চার": 4, "পাঁচ": 5, "পাচ": 5,
    "ছয়": 6, "ছয়": 6, "ছ": 6, "সাত": 7, "আট": 8, "দশ": 10, "বিশ": 20,
    "কুড়ি": 20, "কুড়ি": 20, "পঞ্চাশ": 50,
    // Devanagari
    "एक": 1, "दो": 2, "तीन": 3, "चार": 4, "पांच": 5, "पाँच": 5, "छह": 6,
    "छः": 6, "छे": 6, "सात": 7, "आठ": 8, "नौ": 9, "दस": 10, "बीस": 20, "पचास": 50,
  };
  const PREFIX_UNITS = Object.assign({}, UNITS, { "নয়": 9, "নয়": 9, noy: 9, no: 9 });
  const SCALES = {
    sau: 100, so: 100, sho: 100, shau: 100, hundred: 100,
    hazaar: 1000, hazar: 1000, hajar: 1000, hajaar: 1000, thousand: 1000,
    "শো": 100, "শ": 100, "হাজার": 1000,
    "सौ": 100, "हज़ार": 1000, "हजार": 1000,
  };
  const FRACTIONS = {
    dedh: 1.5, derh: 1.5, der: 1.5, "দেড়": 1.5, "দেড়": 1.5, "डेढ़": 1.5, "डेढ": 1.5,
    dhai: 2.5, arai: 2.5, adai: 2.5, "আড়াই": 2.5, "আড়াই": 2.5, "ढाई": 2.5,
  };
  const HALF_UP = new Set(["saade", "sade", "saare", "sare", "sarhe", "sadhe", "saadhe",
    "সাড়ে", "সাড়ে", "साढ़े", "साढे"]);
  const CURRENCY = new Set(["taka", "takar", "tk", "rupees", "rupee", "rupaye", "rupaiya", "rupay",
    "rs", "inr", "₹", "টাকা", "টাকার", "রুপি", "रुपये", "रुपए", "रुपया", "रूपये", "रु"]);

  // Returns {unit, scale} for a single token, or null.
  function numberToken(tok) {
    if (/^\d+(\.\d+)?$/.test(tok)) return { unit: Number(tok), scale: 1, digits: true };
    if (tok in UNITS) return { unit: UNITS[tok], scale: 1 };
    if (tok in FRACTIONS) return { unit: FRACTIONS[tok], scale: 1 };
    if (tok in SCALES) return { unit: 0, scale: SCALES[tok], scaleOnly: true };
    if (HALF_UP.has(tok)) return { half: true };
    // Bengali joined forms: ছশো, পাঁচশো, দুহাজার, chhosho, panchsho
    const joined = [["শো", 100], ["শ", 100], ["হাজার", 1000], ["sho", 100], ["so", 100], ["hajar", 1000]];
    for (const [suf, scale] of joined) {
      if (tok.length > suf.length && tok.endsWith(suf)) {
        const pre = tok.slice(0, -suf.length);
        if (pre in PREFIX_UNITS) return { unit: PREFIX_UNITS[pre], scale };
        if (pre in FRACTIONS) return { unit: FRACTIONS[pre], scale };
      }
    }
    return null;
  }

  function evalRun(items) {
    let total = 0;
    let current = 0;
    let half = false;
    for (const it of items) {
      if (it.half) { half = true; continue; }
      if (it.scaleOnly) {
        const base = (current || 1) + (half ? 0.5 : 0);
        total += base * it.scale;
        current = 0;
        half = false;
      } else if (it.scale > 1) {
        total += (it.unit + (half ? 0.5 : 0)) * it.scale;
        half = false;
      } else {
        current += it.unit;
      }
    }
    return Math.round(total + current);
  }

  function findAmount(toks) {
    const runs = [];
    let run = null;
    toks.forEach((t, i) => {
      const n = numberToken(t);
      if (n) {
        if (!run) run = { start: i, items: [] };
        run.items.push(n);
        run.end = i;
      } else if (run) {
        runs.push(run);
        run = null;
      }
    });
    if (run) runs.push(run);
    let best = null;
    for (const r of runs) {
      if (r.items.every((x) => x.half)) continue;
      const value = evalRun(r.items);
      const nearCurrency = CURRENCY.has(toks[r.end + 1]) || CURRENCY.has(toks[r.start - 1]);
      if (value < 10 && !nearCurrency) continue;
      const score = (nearCurrency ? 1e9 : 0) + value;
      if (!best || score > best.score) best = { value, score, start: r.start, end: r.end };
    }
    return best;
  }

  // ---------- word lists ----------
  const set = (arr) => new Set(arr);
  const WORK = set(["kaaj", "kaj", "kaam", "work", "worked", "korlam", "korechi", "korechhi", "kiya", "kiye",
    "haajira", "hajira", "hajri", "dihari", "majuri", "mojuri", "bolechhilo", "bolechilo", "bolechhe", "boleche",
    "bola", "bole", "promised", "rate", "dhalai", "kaje",
    "কাজ", "কাজে", "কাজটা", "করলাম", "করেছি", "বলেছিল", "বলেছিলো", "বলেছে", "মজুরি", "হাজিরা", "রোজ",
    "काम", "किया", "किये", "किए", "मजदूरी", "मज़दूरी", "दिहाड़ी", "बोला", "बोले", "बोली", "हाजिरी"]);
  const PAY = set(["dilo", "dilen", "dilo", "diyeche", "diyechhe", "diyechen", "dise", "dichhe", "dichhe",
    "diya", "diye", "diyaa", "mila", "mile", "mili", "milaa", "pelam", "peyechi", "peyechhi", "paid", "pay",
    "payment", "advance", "adwans", "agrim", "cash",
    "দিল", "দিলো", "দিলেন", "দিয়েছে", "দিয়েছে", "দিয়েছেন", "দিয়েছেন", "দিছে", "পেলাম", "পেয়েছি", "পেয়েছি",
    "পেমেন্ট", "অ্যাডভান্স", "এডভান্স", "অগ্রিম",
    "दिया", "दिए", "दिये", "मिला", "मिले", "मिली", "पेमेंट", "एडवांस", "अग्रिम"]);
  const ADVANCE = set(["advance", "adwans", "agrim", "অ্যাডভান্স", "এডভান্স", "অগ্রিম", "एडवांस", "अग्रिम"]);
  const THEKEDAR = set(["thekedar", "thikadar", "thekadar", "thekedaar", "contractor", "mistri", "mistiri",
    "ঠিকাদার", "ঠিকেদার", "ঠেকেদার", "মিস্ত্রি", "মিস্ত্রী", "ठेकेदार", "ठेकेदार", "मिस्त्री", "कॉन्ट्रैक्टर"]);
  const SITE = ["site", "saite", "সাইট", "साइट"];
  const DUES = ["koto pabo", "kar kache", "kar kachhe", "pabo", "pawna", "paona", "baki", "baaki", "kitna milega",
    "kitna baki", "kitna baaki", "kiske paas", "kis par", "who owes", "owes me", "dues", "owe",
    "কত পাব", "পাব", "পাওনা", "বাকি", "কার কাছে", "কিতনা",
    "कितना बाकी", "बाकी", "बकाया", "कितना मिलेगा", "किसके पास", "किस पर"];
  const HISTORY = ["hisab", "hisaab", "hishab", "hisheb", "history", "is hafte", "is hafta", "ei hoptay",
    "ei saptahe", "last week", "gato saptah", "pichhle hafte", "this week",
    "হিসাব", "হিসেব", "এই সপ্তাহ", "গত সপ্তাহ", "हिसाब", "इस हफ्ते", "पिछले हफ्ते"];
  const DELETE = ["delete", "mucche", "muche", "muchhe", "mochho", "kete dao", "hatao", "hata do", "cancel",
    "remove", "মুছে", "মুছো", "কেটে দাও", "বাদ দাও", "हटाओ", "हटा दो", "मिटाओ", "मिटा दो", "कैंसल"];
  const COMPLAINT = ["complaint", "complain", "abhijog", "obhijog", "nalish", "shikayat", "shikaayat",
    "অভিযোগ", "নালিশ", "কমপ্লেন", "शिकायत", "कंप्लेंट"];
  const HELP = ["help", "madad", "sahayata", "kibhabe", "kaise", "সাহায্য", "কীভাবে", "मदद", "कैसे"];
  const YES = set(["haan", "ha", "han", "haa", "hyan", "hya", "hmm", "ji", "jee", "yes", "yeah", "yep", "ok",
    "okay", "thik", "theek", "sahi", "correct", "right", "bilkul", "achha", "accha",
    "হ্যাঁ", "হ্যা", "হাঁ", "হা", "হুম", "ঠিক", "ঠিকই", "হ্যাঁ", "हाँ", "हां", "हा", "जी", "सही", "ठीक", "बिलकुल", "अच्छा"]);
  const NO = set(["na", "naa", "nahi", "nahin", "no", "nope", "galat", "bhul", "noy", "না", "ভুল", "নয়", "নয়",
    "नहीं", "नही", "ना", "गलत", "ग़लत"]);
  const YESTERDAY = set(["kal", "kalke", "kaal", "gotokal", "gatokal", "yesterday", "গতকাল", "কাল", "কালকে", "कल"]);
  const DAY_BEFORE = set(["porshu", "parshu", "parson", "porsu", "পরশু", "परसों", "परसो"]);
  const STOP = set(["aaj", "aj", "ajke", "aajke", "today", "ami", "amar", "amake", "main", "mai", "mera", "meri",
    "mujhe", "maine", "ne", "se", "ko", "ka", "ki", "ke", "er", "r", "e", "te", "theke", "kache", "kachhe",
    "kachh", "paas", "pe", "par", "under", "at", "the", "a", "i", "my", "to", "from", "and", "aar", "ar", "aur",
    "o", "ta", "ti", "kore", "hai", "tha", "thi", "chhilo", "chilo", "ache", "achhe", "din", "diner", "ek",
    "with", "saath", "sathe", "shathe", "me", "mein", "is", "was", "for", "of", "babu", "da", "dada", "bhai",
    "ji", "bhaiya", "kar", "koto", "kitna", "kitne", "kaun", "who", "how", "much", "bolo", "batao", "dao",
    "sab", "total", "mot", "ei", "ye", "yeh", "wo", "woh", "that", "this", "it", "in", "on", "pore", "baad",
    "আজ", "আজকে", "আমি", "আমার", "আমাকে", "এর", "থেকে", "কাছে", "কাছ", "আর", "ও", "এ", "তে", "ছিল", "ছিলো",
    "দিন", "সাথে", "সঙ্গে", "কার", "কত", "বলো", "বলুন", "দাও", "মোট", "এই", "দা", "বাবু",
    "आज", "मैं", "मैंने", "मेरा", "मुझे", "ने", "से", "को", "का", "की", "के", "पर", "में", "किया", "था", "थी",
    "है", "और", "दिन", "साथ", "किसके", "कितना", "बताओ", "बोलो", "कुल", "यह", "वो", "भाई", "जी"]);

  function matchesWord(tok, list) {
    for (const w of list) {
      if (tok === w) return true;
      // Bengali/Hindi inflections: সাইটে, সাইটের, কাজে
      if (/[ঀ-৿ऀ-ॿ]/.test(w) && tok.startsWith(w) && tok.length - w.length <= 3) return true;
    }
    return false;
  }

  function hasPhrase(normText, phrases) {
    const padded = ` ${normText} `;
    return phrases.some((p) => padded.includes(` ${p} `) || (/[ঀ-৿ऀ-ॿ]/.test(p) && normText.includes(p)));
  }

  function hasToken(toks, s) {
    return toks.some((t) => s.has(t));
  }

  // ---------- language ----------
  const BN_ROMAN = set(["korlam", "dilo", "kaaj", "kaj", "taka", "pabo", "ami", "amar", "koto", "chhilo",
    "bolechhilo", "theke", "kache", "kachhe", "hisheb", "dao", "bolo", "kar", "pelam", "gotokal", "aajke", "ajke", "er"]);
  const HI_ROMAN = set(["kiya", "diya", "mila", "kitna", "hai", "tha", "kaam", "rupaye", "ne", "se", "mera",
    "batao", "mujhe", "kal", "paas", "milega", "baaki", "maine"]);

  function detectLang(text, fallback) {
    const bnChars = (text.match(/[ঀ-৿]/g) || []).length;
    const hiChars = (text.match(/[ऀ-ॿ]/g) || []).length;
    if (bnChars > hiChars && bnChars > 0) return "bn";
    if (hiChars > 0) return "hi";
    const toks = tokens(text);
    let bn = 0;
    let hi = 0;
    toks.forEach((t) => { if (BN_ROMAN.has(t)) bn++; if (HI_ROMAN.has(t)) hi++; });
    if (bn > hi) return "bn";
    if (hi > bn) return "hi";
    return fallback || "en";
  }

  // ---------- names and sites ----------
  function cleanName(name) {
    let n = name;
    if (/[ঀ-৿]$/.test(n)) n = n.replace(/(ের|এর|কে|দা)$/, "");
    if (/[ऀ-ॿ]$/.test(n)) n = n.replace(/(जी|भाई)$/, "");
    n = n.replace(/'s$/i, "");
    if (/^[a-z]/i.test(n)) n = n.charAt(0).toUpperCase() + n.slice(1).toLowerCase();
    return n;
  }

  function isWordy(tok) {
    return /^[\p{L}\p{M}]+$/u.test(tok) && tok.length >= 2;
  }

  function isCandidate(tok, used) {
    if (used && used.has(tok)) return false;
    if (!isWordy(tok)) return false;
    if (numberToken(tok)) return false;
    if (STOP.has(tok) || CURRENCY.has(tok) || YES.has(tok) || NO.has(tok)) return false;
    if (YESTERDAY.has(tok) || DAY_BEFORE.has(tok)) return false;
    if (matchesWord(tok, WORK) || matchesWord(tok, PAY) || matchesWord(tok, THEKEDAR) || matchesWord(tok, SITE)) return false;
    const all = [].concat(DUES, HISTORY, DELETE, COMPLAINT, HELP).filter((p) => !p.includes(" "));
    if (all.includes(tok) || matchesWord(tok, all.filter((p) => /[ঀ-৿ऀ-ॿ]/.test(p)))) return false;
    return true;
  }

  function findSite(toks, disp) {
    const idx = toks.findIndex((t) => matchesWord(t, SITE));
    if (idx < 0) return null;
    let i = idx - 1;
    while (i >= 0 && ["er", "r", "ka", "ki", "ke", "ের", "এর", "का", "की", "के"].includes(toks[i])) i--;
    const picked = [];
    while (i >= 0 && picked.length < 2 && isCandidate(toks[i])) {
      picked.unshift(i);
      i--;
    }
    if (!picked.length) return null;
    return { name: picked.map((k) => cleanName(disp[k] || toks[k])).join(" "), indexes: picked };
  }

  function levenshtein(a, b) {
    const m = a.length;
    const n = b.length;
    const d = Array.from({ length: m + 1 }, (_, i) => [i].concat(new Array(n).fill(0)));
    for (let j = 1; j <= n; j++) d[0][j] = j;
    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
    }
    return d[m][n];
  }

  // A known contractor that sounds like `name` but is not exactly it.
  function similarName(name, known) {
    const n = String(name || "").toLowerCase();
    if (!n) return null;
    for (const k of known || []) {
      const kl = k.toLowerCase();
      if (kl === n) return null;
    }
    for (const k of known || []) {
      const kl = k.toLowerCase();
      if (n.length >= 3 && kl.length >= 3 && (kl.startsWith(n) || n.startsWith(kl))) return k;
      const limit = Math.max(n.length, kl.length) >= 6 ? 2 : 1;
      if (Math.min(n.length, kl.length) >= 4 && levenshtein(n, kl) <= limit) return k;
    }
    return null;
  }

  function findContractor(toks, disp, known, used) {
    const knownLower = (known || []).map((k) => k.toLowerCase());
    for (let i = 0; i < toks.length; i++) {
      const t = toks[i];
      const k = knownLower.findIndex((kl) => t === kl || (t.startsWith(kl) && t.length - kl.length <= 3));
      if (k >= 0) return { name: known[k], index: i, known: true };
    }
    const m = toks.findIndex((t) => matchesWord(t, THEKEDAR));
    if (m >= 0) {
      for (let i = m - 1; i >= Math.max(0, m - 3); i--) {
        if (isCandidate(toks[i], used)) return { name: cleanName(disp[i] || toks[i]), index: i };
        if (!STOP.has(toks[i])) break;
      }
      for (let i = m + 1; i < Math.min(toks.length, m + 3); i++) {
        if (isCandidate(toks[i], used)) return { name: cleanName(disp[i] || toks[i]), index: i };
      }
    }
    return null;
  }

  // ---------- main ----------
  function parse(text, opts) {
    const options = opts || {};
    const known = options.contractors || [];
    const toks = tokens(text);
    const disp = displayTokens(text);
    const norm = toks.join(" ");
    const amountHit = findAmount(toks);
    const amount = amountHit ? amountHit.value : null;

    const site = findSite(toks, disp);
    const used = new Set(site ? site.indexes.map((i) => toks[i]) : []);
    let contractor = findContractor(toks, disp, known, used);

    const payCue = hasToken(toks, PAY) || toks.some((t) => matchesWord(t, [...PAY].filter((w) => /[ঀ-৿ऀ-ॿ]/.test(w))));
    const workCue = toks.some((t) => matchesWord(t, WORK) || matchesWord(t, THEKEDAR) || matchesWord(t, SITE));
    const duesCue = hasPhrase(norm, DUES);
    const historyCue = hasPhrase(norm, HISTORY);
    const deleteCue = hasPhrase(norm, DELETE);
    const complaintCue = hasPhrase(norm, COMPLAINT);
    const helpCue = hasPhrase(norm, HELP);
    const yes = hasToken(toks, YES) || hasPhrase(norm, ["thik ache", "theek hai", "sahi hai", "ঠিক আছে", "ठीक है", "सही है"]);
    const no = hasToken(toks, NO) || hasPhrase(norm, ["thik na", "thik noy", "ঠিক না", "ঠিক নয়", "सही नहीं"]);

    const candidates = toks
      .map((t, i) => ({ t, i }))
      .filter(({ t, i }) => isCandidate(t, used) && !(amountHit && i >= amountHit.start && i <= amountHit.end))
      .map(({ t, i }) => cleanName(disp[i] || t));

    if (!contractor && (payCue || amount) && candidates.length) {
      contractor = { name: candidates[0] };
    }

    let daysAgo = 0;
    if (hasToken(toks, DAY_BEFORE)) daysAgo = 2;
    else if (hasToken(toks, YESTERDAY)) daysAgo = 1;

    let intent = "UNKNOWN";
    if (complaintCue) intent = "COMPLAINT";
    else if (deleteCue) intent = "DELETE_LAST";
    else if (payCue && amount) intent = "PAYMENT";
    else if (workCue && amount) intent = "WORK";
    else if (duesCue && !amount) intent = "DUES";
    else if (historyCue && !amount) intent = "HISTORY";
    else if (payCue && contractor) intent = "PAYMENT";
    else if (workCue && (contractor || site)) intent = "WORK";
    else if (amount && contractor) intent = "WORK";
    else if (yes && !no) intent = "YES";
    else if (no) intent = "NO";
    else if (helpCue) intent = "HELP";

    return {
      raw: String(text || ""),
      lang: detectLang(String(text || ""), options.lang),
      intent,
      amount,
      contractor: contractor ? contractor.name : null,
      contractorKnown: Boolean(contractor && contractor.known),
      site: site ? site.name : null,
      daysAgo,
      advance: hasToken(toks, ADVANCE) || toks.some((t) => matchesWord(t, [...ADVANCE])),
      yes: yes && !no,
      no,
      payCue,
      workCue,
      candidates,
    };
  }

  const api = { parse, normalise, tokens, findAmount: (t) => { const h = findAmount(tokens(t)); return h ? h.value : null; }, detectLang, similarName, levenshtein };
  root.HisaabParser = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
