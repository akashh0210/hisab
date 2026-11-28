// Hisaab app: the conversation loop, screens and helper tools.
(function () {
  "use strict";

  const P = window.HisaabParser;
  const L = window.HisaabLedger;
  const I = window.HisaabI18n;
  const S = window.HisaabStore;
  const V = window.HisaabVoice;
  const $ = (id) => document.getElementById(id);

  // ---------- interface words (the spoken replies live in i18n.js) ----------
  const UI = {
    bn: {
      tagline: "মুখে বলা মজুরির খাতা", tabHome: "হোম", tabLedger: "খাতা", tabVolunteer: "সহায়ক",
      hold: "চেপে ধরে বলুন", listening: "শুনছি… ছেড়ে দিন", tapMode: "শুনছি… থামাতে আবার চাপুন", thinking: "বুঝছি…",
      whoOwes: "কার কাছে কত পাওনা", total: "মোট", nobody: "এখন কারও কাছে কিছু পাওনা নেই।", unpaidDays: "দিন বাকি",
      tryNoMic: "মাইক ছাড়া চেষ্টা করুন", tryHint: "প্রতিটি নমুনা বলা কথার মতোই কাজ করে।",
      runDemo: "৪০ সেকেন্ডের ডেমো চালান", send: "পাঠান",
      privacy: "আপনার হিসাব এই ফোনেই থাকে। আপনার হ্যাঁ ছাড়া কিছুই পাঠানো হয় না।",
      promised: "ঠিক হয়েছিল", paid: "পেয়েছেন", due: "পাওনা", days: "দিন", work: "কাজ", payment: "টাকা পেলেন",
      noEntries: "এখনও কিছু লেখা হয়নি। হোমে গিয়ে বলুন।", self: "নিজে বলা",
    },
    hi: {
      tagline: "बोलकर रखा मज़दूरी का हिसाब", tabHome: "होम", tabLedger: "खाता", tabVolunteer: "सहायक",
      hold: "दबाकर बोलिए", listening: "सुन रहा हूँ… छोड़ दीजिए", tapMode: "सुन रहा हूँ… रोकने के लिए फिर दबाइए", thinking: "समझ रहा हूँ…",
      whoOwes: "किस पर कितना बाकी", total: "कुल", nobody: "अभी किसी पर कुछ बाकी नहीं है।", unpaidDays: "दिन से बाकी",
      tryNoMic: "बिना माइक आज़माइए", tryHint: "हर नमूना बोली हुई बात की तरह ही चलता है।",
      runDemo: "40 सेकंड का डेमो चलाइए", send: "भेजिए",
      privacy: "आपका हिसाब इसी फ़ोन में रहता है। आपकी हाँ के बिना कुछ नहीं भेजा जाता।",
      promised: "तय हुआ", paid: "मिला", due: "बाकी", days: "दिन", work: "काम", payment: "पैसा मिला",
      noEntries: "अभी कुछ नहीं लिखा। होम पर जाकर बोलिए।", self: "खुद बोला",
    },
    en: {
      tagline: "Spoken wage diary", tabHome: "Home", tabLedger: "Ledger", tabVolunteer: "Volunteer",
      hold: "Hold to speak", listening: "Listening… release when done", tapMode: "Listening… tap again to stop", thinking: "Understanding…",
      whoOwes: "Who owes me", total: "Total", nobody: "Nobody owes you anything right now.", unpaidDays: "days unpaid",
      tryNoMic: "Try without a mic", tryHint: "Each sample runs through the same steps as a spoken note.",
      runDemo: "Play a 40-second demo", send: "Send",
      privacy: "Your record stays on this phone. Nothing is sent without your yes.",
      promised: "Promised", paid: "Received", due: "Owed", days: "days", work: "Work", payment: "Payment",
      noEntries: "Nothing recorded yet. Go to Home and speak.", self: "self-reported",
    },
  };

  const SAMPLES = [
    { group: "Bengali (spoken script)", items: [
      "আজ সল্টলেক সাইটে কাজ করলাম, বাবলু ঠিকাদার, ৬৫০ টাকা বলেছিল",
      "হ্যাঁ",
      "না, ৬০০ ছিল",
      "বাবলু ২০০০ টাকা দিল",
      "কার কাছে কত পাব?",
    ] },
    { group: "Bengali, romanized", items: [
      "Aaj Salt Lake-er site-e kaaj korlam, Bablu thekedar, 650 taka bolechhilo",
      "Bablu 2000 dilo",
      "Kar kachhe koto pabo?",
      "shesh ta mucche dao",
    ] },
    { group: "Hindi", items: [
      "आज न्यू टाउन साइट पर काम किया, रफ़ीक़ ठेकेदार, साढ़े छह सौ रुपये",
      "रफ़ीक़ ने दो हज़ार दिए",
      "किसके पास कितना बाकी है",
      "इस हफ्ते का हिसाब बताओ",
    ] },
  ];

  const DEMO_SCRIPT = [
    "Aaj Salt Lake-er site-e kaaj korlam, Bablu thekedar, 650 taka bolechhilo",
    "na, 600 chhilo",
    "haan",
    "Bablu 2000 dilo",
    "haan",
    "Kar kachhe koto pabo?",
  ];

  // ---------- state ----------
  const state = {
    entries: S.loadEntries(),
    uiLang: S.get("hisaab.lang", "bn"),
    worker: S.get("hisaab.worker", { name: "", phone: "" }),
    pending: null,
    offered: new Set(),
    config: { understand: null, transcribe: null },
    session: null,
    listening: false,
    tapMode: false,
    pressAt: 0,
    busy: false,
    complaints: {},
    fallbackNoted: false,
    noClip: S.get("hisaab.noClip", false),
  };

  const today = () => L.dateKey(new Date());
  const ui = (k) => (UI[state.uiLang] || UI.en)[k] || UI.en[k] || k;
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const sameName = (a, b) => String(a || "").toLowerCase() === String(b || "").toLowerCase();
  const knownNames = () => L.contractors(state.entries);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function persist() {
    S.saveEntries(state.entries);
    renderAll();
  }

  function toast(msg) {
    const t = $("toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => t.classList.remove("show"), 3200);
  }

  // ---------- conversation output ----------
  function addMe(text, clip) {
    const b = document.createElement("div");
    b.className = "bubble me";
    b.textContent = text;
    if (clip) {
      const row = document.createElement("div");
      row.className = "row";
      const btn = document.createElement("button");
      btn.textContent = "▶ " + (state.uiLang === "bn" ? "শুনুন" : state.uiLang === "hi" ? "सुनिए" : "Play");
      btn.onclick = () => playBlob(clip);
      row.appendChild(btn);
      b.appendChild(row);
    }
    pushBubble(b);
  }

  async function reply(texts, lang, extraNode) {
    const b = document.createElement("div");
    b.className = "bubble bot";
    const main = document.createElement("span");
    main.textContent = texts[lang] || texts.en;
    b.appendChild(main);
    if (lang !== "en") {
      const sub = document.createElement("span");
      sub.className = "sub";
      sub.textContent = texts.en;
      b.appendChild(sub);
    }
    const row = document.createElement("div");
    row.className = "row";
    const again = document.createElement("button");
    again.textContent = "🔊";
    again.setAttribute("aria-label", "Say it again");
    again.onclick = () => V.speak(texts, lang);
    row.appendChild(again);
    b.appendChild(row);
    if (extraNode) b.appendChild(extraNode);
    pushBubble(b);
    const spoken = await V.speak(texts, lang);
    if (spoken && spoken !== lang && !state.fallbackNoted) {
      state.fallbackNoted = true;
      const names = { bn: "Bengali", hi: "Hindi", en: "English" };
      toast(`No ${names[lang]} voice on this device, speaking ${names[spoken]}. Text stays in ${names[lang]}.`);
    }
  }

  function pushBubble(node) {
    const chat = $("chat");
    chat.appendChild(node);
    while (chat.children.length > 14) chat.removeChild(chat.firstChild);
    node.scrollIntoView({ behavior: "smooth", block: "end" });
  }

  function playBlob(blob) {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = new Audio(url);
    a.onended = () => URL.revokeObjectURL(url);
    a.play().catch(() => toast("Could not play this clip."));
  }

  // ---------- understanding ----------
  async function enrich(p) {
    if (!state.config.understand || state.pending) return p;
    const needs = p.intent === "UNKNOWN" || ((p.intent === "WORK" || p.intent === "PAYMENT") && (!p.amount || !p.contractor));
    if (!needs) return p;
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 7000);
      const r = await fetch("/api/understand", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: p.raw, contractors: knownNames() }),
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      if (!r.ok) return p;
      const ai = await r.json();
      if (!["WORK", "PAYMENT", "DUES", "HISTORY"].includes(ai.intent)) return p;
      return Object.assign({}, p, {
        intent: ai.intent,
        amount: p.amount || ai.amount,
        contractor: p.contractor || ai.contractor,
        site: p.site || ai.site,
        daysAgo: p.daysAgo || ai.daysAgo || 0,
        advance: p.advance || ai.advance,
        viaAI: true,
      });
    } catch (e) {
      return p;
    }
  }

  async function handleUtterance(text, clip) {
    const clean = String(text || "").trim();
    if (!clean) {
      await reply(I.say("askAgain"), state.uiLang);
      return;
    }
    addMe(clean, clip);
    let p = P.parse(clean, { contractors: knownNames(), lang: state.uiLang });
    p = await enrich(p);
    await route(p, clip);
  }

  async function route(p, clip) {
    const lang = p.lang;
    if (state.pending) return handlePending(p, clip);

    switch (p.intent) {
      case "WORK":
      case "PAYMENT": {
        const draft = {
          type: p.intent === "WORK" ? "work" : "payment",
          contractor: p.contractor,
          site: p.intent === "WORK" ? p.site : null,
          amount: p.amount,
          daysAgo: p.daysAgo,
          advance: p.intent === "PAYMENT" && p.advance,
          transcript: p.raw,
          lang,
        };
        return proceed(draft, clip, lang);
      }
      case "DUES":
        return tellDues(lang);
      case "HISTORY": {
        const w = L.weekSummary(state.entries, today());
        return reply(I.say("week", w), lang);
      }
      case "DELETE_LAST":
        return deleteLast(lang);
      case "COMPLAINT":
        return complaintRequested(p, lang);
      case "HELP":
      case "YES":
      case "NO":
        return reply(I.say("greet"), lang);
      default:
        return reply(I.say("askAgain"), lang);
    }
  }

  // Walks a draft through: who? -> same person? -> how much? -> read back.
  async function proceed(draft, clip, lang) {
    const known = knownNames();
    const exact = known.find((k) => sameName(k, draft.contractor));
    if (exact) draft.contractor = exact;

    if (!draft.contractor) {
      state.pending = { kind: "askWho", draft, clip };
      return reply(I.say("askWho"), lang);
    }
    if (!exact && !draft.skipSimilar) {
      const similar = P.similarName(draft.contractor, known);
      if (similar) {
        state.pending = { kind: "sameName", draft, clip, candidate: similar };
        return reply(I.say("sameName", { a: draft.contractor, b: similar }), lang);
      }
    }
    if (!draft.amount) {
      state.pending = { kind: "askAmount", draft, clip };
      return reply(I.say(draft.type === "work" ? "askAmountWork" : "askAmountPay", { who: draft.contractor }), lang);
    }
    state.pending = { kind: "confirm", draft, clip };
    return reply(confirmText(draft), lang);
  }

  function confirmText(d) {
    const vars = { who: d.contractor, site: d.site, amount: d.amount, daysAgo: d.daysAgo, advance: d.advance };
    return I.say(d.type === "work" ? "confirmWork" : "confirmPay", vars);
  }

  async function handlePending(p, clip) {
    const pend = state.pending;
    const lang = p.lang;
    const d = pend.draft;

    // The worker moved on to a new question: drop the half-finished step.
    if (["DUES", "HISTORY", "COMPLAINT"].includes(p.intent) && !p.yes && !p.amount && pend.kind !== "complaint") {
      state.pending = null;
      return route(p, clip);
    }

    if (pend.kind === "confirm") {
      if (p.intent === "DELETE_LAST") { state.pending = null; return reply(I.say("cancelled"), lang); }
      const newName = p.contractor && !sameName(p.contractor, d.contractor) && p.candidates.length ? p.contractor : null;
      const switchToPay = p.payCue && !p.workCue && d.type === "work";
      const switchToWork = p.workCue && !p.payCue && d.type === "payment" && p.site;
      if (p.amount || newName || p.site || switchToPay || switchToWork) {
        if (p.amount) d.amount = p.amount;
        if (newName) d.contractor = newName;
        if (p.site && d.type === "work") d.site = p.site;
        if (switchToPay) { d.type = "payment"; d.site = null; }
        if (switchToWork) d.type = "work";
        if (p.daysAgo) d.daysAgo = p.daysAgo;
        d.transcript = `${d.transcript} | correction: ${p.raw}`;
        return reply(I.join([I.say("changed"), confirmText(d)]), lang);
      }
      if (p.yes) { state.pending = null; return save(d, pend.clip, lang); }
      if (p.no) { state.pending = null; return reply(I.say("cancelled"), lang); }
      return reply(I.join([I.say("askYesNo"), confirmText(d)]), lang);
    }

    if (pend.kind === "askAmount") {
      if (p.amount) { d.amount = p.amount; state.pending = null; return proceed(d, pend.clip, lang); }
      if (p.no || p.intent === "DELETE_LAST") { state.pending = null; return reply(I.say("cancelled"), lang); }
      return reply(I.say(d.type === "work" ? "askAmountWork" : "askAmountPay", { who: d.contractor }), lang);
    }

    if (pend.kind === "askWho") {
      const name = p.contractor || p.candidates[0];
      if (name) {
        d.contractor = name;
        if (!d.amount && p.amount) d.amount = p.amount;
        state.pending = null;
        return proceed(d, pend.clip, lang);
      }
      if (p.no || p.intent === "DELETE_LAST") { state.pending = null; return reply(I.say("cancelled"), lang); }
      return reply(I.say("askWho"), lang);
    }

    if (pend.kind === "sameName") {
      if (p.yes) d.contractor = pend.candidate;
      else if (p.no) d.skipSimilar = true;
      else return reply(I.join([I.say("askYesNo"), I.say("sameName", { a: d.contractor, b: pend.candidate })]), lang);
      state.pending = null;
      return proceed(d, pend.clip, lang);
    }

    if (pend.kind === "complaint") {
      state.pending = null;
      if (p.yes) return makeComplaint(pend.contractor, lang);
      if (p.no) return reply(I.say("okay"), lang);
      return route(p, clip);
    }
    state.pending = null;
    return route(p, clip);
  }

  // ---------- actions ----------
  async function save(d, clip, lang) {
    const entry = {
      id: uid(),
      date: L.shiftDays(today(), -(d.daysAgo || 0)),
      type: d.type,
      contractor: d.contractor,
      site: d.site || null,
      amount: d.amount,
      advance: Boolean(d.advance),
      transcript: d.transcript,
      lang: d.lang,
      status: "self-reported",
      createdAt: Date.now(),
      hasClip: Boolean(clip),
    };
    state.entries.push(entry);
    if (clip) await S.putClip(entry.id, clip);
    persist();

    const b = L.balances(state.entries)[entry.contractor];
    let said;
    if (b.due > 0) said = I.say("owes", { who: entry.contractor, due: b.due });
    else if (b.due < 0) said = I.say("advanceLeft", { who: entry.contractor, extra: -b.due });
    else said = I.say("settled", { who: entry.contractor });

    const offer = complaintOffer(lang);
    await reply(offer ? I.join([said, offer]) : said, lang);
  }

  // Offers a complaint once per contractor per session when dues are 14+ days old.
  function complaintOffer() {
    const c = L.complaintCandidates(state.entries, today(), 14).find((x) => !state.offered.has(x.name));
    if (!c) return null;
    state.offered.add(c.name);
    state.pending = { kind: "complaint", contractor: c.name, draft: null };
    return I.say("complaintOffer", { who: c.name, due: c.due, days: c.unpaidDays });
  }

  async function tellDues(lang) {
    const list = L.dueList(state.entries);
    if (!list.length) return reply(I.say("duesNone"), lang);
    const parts = list.slice(0, 4).map((b) => I.say("duesItem", { who: b.name, due: b.due }));
    if (list.length > 1) parts.push(I.say("duesTotal", { total: list.reduce((s, b) => s + b.due, 0) }));
    const offer = complaintOffer(lang);
    if (offer) parts.push(offer);
    return reply(I.join(parts), lang);
  }

  async function deleteLast(lang) {
    if (!state.entries.length) return reply(I.say("nothingToDelete"), lang);
    const last = state.entries.slice().sort((a, b) => b.createdAt - a.createdAt)[0];
    state.entries = state.entries.filter((e) => e.id !== last.id);
    S.deleteClip(last.id);
    persist();
    const word = I.say(last.type === "work" ? "workWord" : "payWord");
    const what = {};
    ["en", "bn", "hi"].forEach((l) => { what[l] = `${last.contractor}, ${word[l]}, ${L.rupees(last.amount)}`; });
    const out = {};
    const tpl = I.say("deleted", { what: "{W}" });
    ["en", "bn", "hi"].forEach((l) => { out[l] = tpl[l].replace("{W}", what[l]); });
    return reply(out, lang);
  }

  async function complaintRequested(p, lang) {
    const list = L.dueList(state.entries);
    const pick = (p.contractor && list.find((b) => sameName(b.name, p.contractor))) || list[0];
    if (!pick) return reply(I.say("complaintNone"), lang);
    return makeComplaint(pick.name, lang);
  }

  async function makeComplaint(name, lang) {
    const text = L.buildComplaint(name, state.entries, today(), state.worker);
    state.complaints[name] = text;
    renderVolunteer();
    return reply(I.say("complaintReady"), lang, complaintNode(name, text));
  }

  function complaintNode(name, text) {
    const wrap = document.createElement("div");
    const pre = document.createElement("pre");
    pre.textContent = text;
    wrap.appendChild(pre);
    const row = document.createElement("div");
    row.className = "row";
    const share = document.createElement("button");
    share.textContent = "Share";
    share.onclick = () => shareText(`Wage dues: ${name}`, text);
    const dl = document.createElement("button");
    dl.textContent = "Download";
    dl.onclick = () => download(`hisaab-complaint-${name}-${today()}.txt`, text, "text/plain");
    row.append(share, dl);
    wrap.appendChild(row);
    return wrap;
  }

  async function shareText(title, text) {
    try {
      if (navigator.share) { await navigator.share({ title, text }); return; }
    } catch (e) { if (e && e.name === "AbortError") return; }
    try {
      await navigator.clipboard.writeText(text);
      toast("Copied. Paste it into WhatsApp or SMS.");
    } catch (e) {
      toast("Use Download instead.");
    }
  }

  function download(name, content, type) {
    const blob = content instanceof Blob ? content : new Blob([content], { type });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  // ---------- the microphone ----------
  function setMic(mode) {
    const mic = $("mic");
    mic.classList.toggle("listening", mode === "listening" || mode === "tap");
    mic.classList.toggle("thinking", mode === "thinking");
    $("micLabel").textContent = mode === "listening" ? ui("listening") : mode === "tap" ? ui("tapMode") : mode === "thinking" ? ui("thinking") : ui("hold");
    mic.setAttribute("aria-label", $("micLabel").textContent);
  }

  function voiceAvailable() {
    return V.canRecognise || (V.canRecord && state.config.transcribe);
  }

  function startListening() {
    if (state.listening || state.busy) return;
    if (!voiceAvailable()) {
      toast("Voice input needs Chrome or Edge here. Use a sample or type below.");
      $("tryout").open = true;
      return;
    }
    V.stopSpeaking();
    state.listening = true;
    $("live").textContent = "";
    state.session = V.createSession(state.uiLang, {
      noClip: state.noClip,
      onInterim: (t) => { $("live").textContent = t; },
    });
    state.session.start();
    setMic("listening");
  }

  async function stopListening() {
    if (!state.listening) return;
    state.listening = false;
    state.tapMode = false;
    state.busy = true;
    setMic("thinking");
    try {
      const { text, clip, error } = await state.session.stop();
      let heard = text;
      if (!heard && clip && state.config.transcribe && (!V.canRecognise || error === "network")) {
        heard = await transcribe(clip);
      }
      if (!heard && error === "network" && clip) {
        await S.queueAdd({ id: uid(), blob: clip, lang: state.uiLang, at: Date.now() });
        await reply(I.say("offlineSaved"), state.uiLang);
        renderQueue();
      } else if (!heard && (error === "not-allowed" || error === "service-not-allowed")) {
        toast("Microphone is blocked. Allow it in the browser's site settings.");
      } else if (!heard && error === "audio-capture" && !state.noClip) {
        state.noClip = true;
        S.set("hisaab.noClip", true);
        toast("This phone can't record and listen together. Clips are off now; please speak again.");
      } else {
        await handleUtterance(heard, clip);
      }
    } finally {
      $("live").textContent = "";
      state.busy = false;
      setMic("idle");
    }
  }

  async function transcribe(blob) {
    try {
      const lang = V.RECOG_LANG[state.uiLang] || "unknown";
      const r = await fetch(`/api/transcribe?lang=${encodeURIComponent(lang)}`, {
        method: "POST",
        headers: { "Content-Type": blob.type || "audio/webm" },
        body: blob,
      });
      if (!r.ok) return "";
      const data = await r.json();
      return data.transcript || "";
    } catch (e) {
      return "";
    }
  }

  function wireMic() {
    const mic = $("mic");
    mic.addEventListener("contextmenu", (e) => e.preventDefault());
    mic.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      if (state.listening && state.tapMode) { stopListening(); return; }
      state.pressAt = Date.now();
      try { mic.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      startListening();
    });
    mic.addEventListener("pointerup", () => {
      if (!state.listening) return;
      // A quick tap switches to tap-to-start, tap-to-stop.
      if (Date.now() - state.pressAt < 400) { state.tapMode = true; setMic("tap"); return; }
      stopListening();
    });
    mic.addEventListener("pointercancel", () => { if (!state.tapMode) stopListening(); });
    document.addEventListener("keydown", (e) => {
      if (e.code !== "Space" || e.repeat || /input|textarea/i.test(e.target.tagName)) return;
      if (location.hash && location.hash !== "#home") return;
      e.preventDefault();
      state.pressAt = Date.now() - 1000;
      startListening();
    });
    document.addEventListener("keyup", (e) => {
      if (e.code !== "Space" || /input|textarea/i.test(e.target.tagName)) return;
      if (state.listening) stopListening();
    });
  }

  // ---------- samples and demo ----------
  function renderSamples() {
    const box = $("samples");
    box.innerHTML = "";
    SAMPLES.forEach((g) => {
      const h = document.createElement("div");
      h.className = "group";
      h.textContent = g.group;
      box.appendChild(h);
      g.items.forEach((t) => {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = t;
        b.onclick = () => runText(t);
        box.appendChild(b);
      });
    });
  }

  async function runText(t) {
    if (state.busy) return;
    state.busy = true;
    try { await handleUtterance(t, null); } finally { state.busy = false; }
  }

  async function runDemo() {
    const btn = $("runDemo");
    btn.disabled = true;
    state.pending = null;
    try {
      for (const line of DEMO_SCRIPT) {
        $("live").textContent = line;
        await new Promise((r) => setTimeout(r, 700));
        $("live").textContent = "";
        await runText(line);
        await new Promise((r) => setTimeout(r, 400));
      }
    } finally {
      btn.disabled = false;
    }
  }

  // ---------- rendering ----------
  function renderTexts() {
    document.documentElement.lang = state.uiLang;
    document.querySelectorAll("[data-ui]").forEach((n) => { n.textContent = ui(n.dataset.ui); });
    document.querySelectorAll(".lang button").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.lang === state.uiLang)));
    setMic(state.listening ? "listening" : "idle");
  }

  function renderStatus() {
    const chips = [];
    if (V.canRecognise) chips.push(["ok", "Voice input ready"]);
    else if (V.canRecord && state.config.transcribe) chips.push(["ok", "Voice input via Sarvam"]);
    else chips.push(["warn", "Voice input needs Chrome or Edge, samples work everywhere"]);
    chips.push(state.config.understand ? ["ok", "Smart understanding on (Gemini)"] : ["warn", "AI key not set, built-in understanding in use"]);
    if (!V.canSpeak) chips.push(["warn", "Spoken replies not supported here"]);
    $("status").innerHTML = chips.map(([c, t]) => `<span class="chip ${c}">${esc(t)}</span>`).join("");
  }

  function renderOwes() {
    const list = L.dueList(state.entries);
    const late = new Set(L.complaintCandidates(state.entries, today(), 14).map((c) => c.name));
    const unpaid = {};
    L.complaintCandidates(state.entries, today(), 0).forEach((c) => { unpaid[c.name] = c.unpaidDays; });
    const total = list.reduce((s, b) => s + b.due, 0);
    let html = `<h2><span>${esc(ui("whoOwes"))}</span>${total ? `<span class="total">₹${L.rupees(total)}</span>` : ""}</h2>`;
    if (!list.length) html += `<div class="empty">${esc(ui("nobody"))}</div>`;
    list.forEach((b) => {
      html += `<div class="owe-row"><span>${esc(b.name)}${late.has(b.name) ? `<span class="late">${unpaid[b.name]} ${esc(ui("unpaidDays"))}</span>` : ""}</span><b>₹${L.rupees(b.due)}</b></div>`;
    });
    $("owes").innerHTML = html;
  }

  function renderLedger() {
    const box = $("ledgerList");
    const bal = L.balances(state.entries);
    const names = Object.keys(bal).sort((a, b) => bal[b].due - bal[a].due);
    if (!names.length) { box.innerHTML = `<div class="card empty">${esc(ui("noEntries"))}</div>`; return; }
    box.innerHTML = "";
    names.forEach((name) => {
      const b = bal[name];
      const card = document.createElement("div");
      card.className = "card ledger-card";
      card.innerHTML = `
        <h2><span>${esc(name)}</span><span class="tag">${b.days} ${esc(ui("days"))}${b.sites.length ? " · " + esc(b.sites.join(", ")) : ""}</span></h2>
        <div class="nums">
          <div class="num"><small>${esc(ui("promised"))}</small><b>₹${L.rupees(b.promised)}</b></div>
          <div class="num paid"><small>${esc(ui("paid"))}</small><b>₹${L.rupees(b.paid)}</b></div>
          <div class="num due"><small>${esc(ui("due"))}</small><b>₹${L.rupees(Math.max(0, b.due))}</b></div>
        </div>`;
      state.entries
        .filter((e) => sameName(e.contractor, name))
        .sort((x, y) => y.date.localeCompare(x.date) || y.createdAt - x.createdAt)
        .forEach((e) => card.appendChild(entryRow(e)));
      box.appendChild(card);
    });
  }

  function entryRow(e) {
    const row = document.createElement("div");
    row.className = "entry";
    const isWork = e.type === "work";
    row.innerHTML = `
      <span aria-hidden="true">${isWork ? "🧱" : "💵"}</span>
      <div class="what">
        <span class="${isWork ? "amt-work" : "amt-pay"}">${isWork ? "" : "+ "}₹${L.rupees(e.amount)}</span>
        ${esc(isWork ? ui("work") : ui("payment"))}${e.site ? " · " + esc(e.site) : ""}${e.advance ? " · advance" : ""}
        <small>${esc(L.prettyDate(e.date))} · “${esc((e.transcript || "").split(" | ")[0])}”</small>
      </div>
      <span class="tag">${esc(e.demo ? "demo" : ui("self"))}</span>`;
    if (e.hasClip) {
      const play = document.createElement("button");
      play.className = "mini";
      play.textContent = "▶";
      play.setAttribute("aria-label", "Play the original voice note");
      play.onclick = async () => playBlob(await S.getClip(e.id));
      row.appendChild(play);
    }
    const del = document.createElement("button");
    del.className = "mini";
    del.textContent = "✕";
    del.setAttribute("aria-label", "Delete entry");
    del.onclick = () => {
      if (!confirm(`Delete this entry? ${e.contractor}, ₹${L.rupees(e.amount)}, ${L.prettyDate(e.date)}`)) return;
      state.entries = state.entries.filter((x) => x.id !== e.id);
      S.deleteClip(e.id);
      persist();
    };
    row.appendChild(del);
    return row;
  }

  function renderVolunteer() {
    $("workerName").value = state.worker.name || "";
    $("workerPhone").value = state.worker.phone || "";

    const box = $("complaints");
    const list = L.dueList(state.entries);
    const ages = {};
    L.complaintCandidates(state.entries, today(), 0).forEach((c) => { ages[c.name] = c.unpaidDays; });
    if (!list.length) box.innerHTML = `<p class="empty">No dues recorded.</p>`;
    else {
      box.innerHTML = "";
      list.forEach((b) => {
        const div = document.createElement("div");
        div.className = "complaint";
        const age = ages[b.name] || 0;
        div.innerHTML = `<b>${esc(b.name)}</b>: owes ₹${L.rupees(b.due)} · unpaid for ${age} days ${age >= 14 ? '<span class="tag">complaint-ready</span>' : ""}`;
        const btn = document.createElement("button");
        btn.className = "mini";
        btn.style.marginLeft = "8px";
        btn.textContent = state.complaints[b.name] ? "Refresh summary" : "Prepare summary";
        btn.onclick = () => {
          state.complaints[b.name] = L.buildComplaint(b.name, state.entries, today(), state.worker);
          renderVolunteer();
        };
        div.appendChild(btn);
        if (state.complaints[b.name]) div.appendChild(complaintNode(b.name, state.complaints[b.name]));
        box.appendChild(div);
      });
    }

    const rows = state.entries.slice().sort((a, b) => b.date.localeCompare(a.date));
    $("entriesTable").innerHTML = `<tr><th>Date</th><th>Type</th><th>Contractor</th><th>Site</th><th>Amount</th><th>Status</th><th>What was said</th></tr>` +
      (rows.length ? rows.map((e) => `<tr><td>${esc(L.prettyDate(e.date))}</td><td>${e.type}${e.advance ? " (advance)" : ""}</td><td>${esc(e.contractor)}</td><td>${esc(e.site || "")}</td><td>₹${L.rupees(e.amount)}</td><td>${e.demo ? "demo" : "self-reported"}</td><td class="tx">${esc(e.transcript || "")}</td></tr>`).join("")
        : `<tr><td colspan="7" class="empty">No entries yet.</td></tr>`);
  }

  async function renderQueue() {
    const items = (await S.queueList()) || [];
    $("queueCard").hidden = !items.length;
    const box = $("queue");
    box.innerHTML = "";
    items.forEach((q) => {
      const row = document.createElement("form");
      row.className = "typebox";
      row.style.marginBottom = "8px";
      const play = document.createElement("button");
      play.type = "button";
      play.textContent = "▶";
      play.onclick = () => playBlob(q.blob);
      const input = document.createElement("input");
      input.placeholder = "Type what the worker said";
      const go = document.createElement("button");
      go.textContent = "Add";
      row.append(play, input, go);
      row.onsubmit = async (e) => {
        e.preventDefault();
        if (!input.value.trim()) return;
        await S.queueRemove(q.id);
        location.hash = "#home";
        await handleUtterance(input.value, q.blob);
        renderQueue();
      };
      box.appendChild(row);
    });
  }

  // When back online with a transcription key, process voice notes saved offline.
  async function drainQueue() {
    if (!state.config.transcribe || !navigator.onLine) return;
    const items = (await S.queueList()) || [];
    for (const q of items) {
      const text = await transcribe(q.blob);
      if (!text) continue;
      await S.queueRemove(q.id);
      await handleUtterance(text, q.blob);
    }
    renderQueue();
  }

  function renderAll() {
    renderOwes();
    renderLedger();
    renderVolunteer();
  }

  function showTab() {
    const tab = (location.hash || "#home").slice(1);
    const valid = ["home", "ledger", "volunteer"].includes(tab) ? tab : "home";
    document.querySelectorAll(".screen").forEach((s) => { s.hidden = s.id !== valid; });
    document.querySelectorAll(".tabs a").forEach((a) => a.classList.toggle("active", a.dataset.tab === valid));
  }

  // ---------- volunteer tools ----------
  function wireVolunteer() {
    const saveWorker = () => {
      state.worker = { name: $("workerName").value.trim(), phone: $("workerPhone").value.trim() };
      S.set("hisaab.worker", state.worker);
    };
    $("workerName").addEventListener("change", saveWorker);
    $("workerPhone").addEventListener("change", saveWorker);
    $("exportCsv").onclick = () => download(`hisaab-${today()}.csv`, L.toCSV(state.entries), "text/csv");
    $("exportJson").onclick = () => download(`hisaab-backup-${today()}.json`, JSON.stringify({ app: "hisaab", version: 1, worker: state.worker, entries: state.entries }, null, 2), "application/json");
    $("importJson").onchange = async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        const data = JSON.parse(await f.text());
        if (!Array.isArray(data.entries)) throw new Error("no entries");
        const ids = new Set(state.entries.map((x) => x.id));
        data.entries.forEach((x) => { if (!ids.has(x.id) && x.contractor && x.amount && x.date) state.entries.push(Object.assign({}, x, { hasClip: false })); });
        if (data.worker && !state.worker.name) { state.worker = data.worker; S.set("hisaab.worker", state.worker); }
        persist();
        toast("Backup imported.");
      } catch (err) {
        toast("That file is not a Hisaab backup.");
      }
      e.target.value = "";
    };
    $("loadDemo").onclick = () => {
      state.entries = state.entries.filter((x) => !x.demo).concat(L.demoEntries(today()));
      state.offered.clear();
      persist();
      toast("Demo data loaded: Bablu has owed money for over two weeks.");
    };
    $("resetAll").onclick = async () => {
      if (!confirm("Delete every entry and voice clip on this phone? This cannot be undone.")) return;
      state.entries = [];
      state.pending = null;
      state.complaints = {};
      state.offered.clear();
      await S.clearClips();
      persist();
      $("chat").innerHTML = "";
      toast("Everything deleted.");
    };
  }

  // ---------- start ----------
  async function init() {
    document.querySelectorAll(".lang button").forEach((b) => {
      b.onclick = () => {
        state.uiLang = b.dataset.lang;
        S.set("hisaab.lang", state.uiLang);
        renderTexts();
        renderAll();
      };
    });
    $("typeForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const v = $("typeInput").value;
      $("typeInput").value = "";
      runText(v);
    });
    $("runDemo").onclick = runDemo;
    window.addEventListener("hashchange", showTab);
    window.addEventListener("online", drainQueue);

    wireMic();
    wireVolunteer();
    renderSamples();
    renderTexts();
    showTab();
    renderAll();
    renderStatus();
    renderQueue();

    const hello = I.say("greet");
    const b = document.createElement("div");
    b.className = "bubble bot";
    b.innerHTML = `<span>${esc(hello[state.uiLang] || hello.en)}</span>${state.uiLang !== "en" ? `<span class="sub">${esc(hello.en)}</span>` : ""}`;
    pushBubble(b);

    try {
      const r = await fetch("/api/config");
      if (r.ok) state.config = await r.json();
    } catch (e) { /* offline or static hosting: keep defaults */ }
    renderStatus();
    drainQueue();
  }

  window.HisaabApp = { handleUtterance, state };
  init();
})();
