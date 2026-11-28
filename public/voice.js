// Voice in and voice out.
// In: the browser's built-in speech recognition (no key needed, Chrome/Edge),
//     plus a recording of the same audio kept as the worker's evidence clip.
// Out: the browser's built-in speech synthesis, with a fallback language
//      when a Bengali voice is not installed on the device.
(function (root) {
  "use strict";

  const RECOG_LANG = { bn: "bn-IN", hi: "hi-IN", en: "en-IN" };
  const VOICE_CODES = { bn: ["bn-in", "bn-bd", "bn"], hi: ["hi-in", "hi"], en: ["en-in", "en-gb", "en-us", "en"] };
  const SR = root.SpeechRecognition || root.webkitSpeechRecognition || null;

  let voices = [];
  function loadVoices() {
    try { voices = root.speechSynthesis ? root.speechSynthesis.getVoices() : []; } catch (e) { voices = []; }
  }
  if (root.speechSynthesis) {
    loadVoices();
    root.speechSynthesis.onvoiceschanged = loadVoices;
  }

  function voiceFor(lang) {
    const codes = VOICE_CODES[lang] || [];
    for (const c of codes) {
      const v = voices.find((x) => x.lang && x.lang.replace("_", "-").toLowerCase().startsWith(c));
      if (v) return v;
    }
    return null;
  }

  // texts = {bn, hi, en}. Resolves with the language actually spoken.
  function speak(texts, lang) {
    return new Promise((resolve) => {
      if (!root.speechSynthesis) return resolve(null);
      loadVoices();
      const order = lang === "bn" ? ["bn", "hi", "en"] : lang === "hi" ? ["hi", "en"] : ["en"];
      let chosen = order.find((l) => voiceFor(l)) || null;
      // Voice list not loaded yet: ask for the wanted language and let the browser pick.
      if (!chosen && voices.length === 0) chosen = lang;
      if (!chosen) return resolve(null);
      try {
        root.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(texts[chosen] || texts.en);
        const v = voiceFor(chosen);
        if (v) u.voice = v;
        u.lang = (v && v.lang) || RECOG_LANG[chosen];
        u.rate = 0.95;
        const words = (u.text || "").split(/\s+/).length;
        const guard = setTimeout(() => resolve(chosen), 1500 + words * 550);
        u.onend = () => { clearTimeout(guard); resolve(chosen); };
        u.onerror = () => { clearTimeout(guard); resolve(chosen); };
        root.speechSynthesis.speak(u);
      } catch (e) {
        resolve(null);
      }
    });
  }

  function stopSpeaking() {
    try { if (root.speechSynthesis) root.speechSynthesis.cancel(); } catch (e) { /* ignore */ }
  }

  // One listening session: recognition + recording run together while the
  // button is held. stop() resolves with {text, clip, error}.
  function createSession(lang, opts) {
    const options = opts || {};
    let rec = null;
    let recorder = null;
    let stream = null;
    let chunks = [];
    let committed = "";
    let finalText = "";
    let interimText = "";
    let error = null;
    let stopping = false;
    let ended = Promise.resolve();

    async function startRecorder() {
      if (options.noClip || !navigator.mediaDevices || !root.MediaRecorder) return;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (stopping) { stream.getTracks().forEach((t) => t.stop()); return; }
        recorder = new MediaRecorder(stream);
        recorder.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
        recorder.start();
      } catch (e) {
        if (!error && !SR) error = e.name === "NotAllowedError" ? "not-allowed" : "audio-capture";
      }
    }

    function stopRecorder() {
      return new Promise((resolve) => {
        if (!recorder || recorder.state === "inactive") {
          if (stream) stream.getTracks().forEach((t) => t.stop());
          return resolve(null);
        }
        recorder.onstop = () => {
          if (stream) stream.getTracks().forEach((t) => t.stop());
          resolve(chunks.length ? new Blob(chunks, { type: recorder.mimeType || "audio/webm" }) : null);
        };
        try { recorder.stop(); } catch (e) { resolve(null); }
      });
    }

    function startRecognition() {
      if (!SR) return;
      rec = new SR();
      rec.lang = RECOG_LANG[lang] || "bn-IN";
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      let resolveEnd;
      ended = new Promise((r) => { resolveEnd = r; });
      rec.onresult = (e) => {
        let fin = "";
        let mid = "";
        for (let i = 0; i < e.results.length; i++) {
          const r = e.results[i];
          if (r.isFinal) fin += r[0].transcript + " ";
          else mid += r[0].transcript;
        }
        finalText = fin;
        interimText = mid;
        if (options.onInterim) options.onInterim((committed + " " + fin + mid).trim());
      };
      rec.onerror = (e) => { if (e.error !== "no-speech" && e.error !== "aborted") error = e.error; };
      rec.onend = () => {
        // Chrome ends a session after a pause; keep listening while the button is held.
        if (!stopping && !error) {
          try {
            committed = (committed + " " + finalText + " " + interimText).trim();
            finalText = "";
            interimText = "";
            rec.start();
            return;
          } catch (e) { /* fall through */ }
        }
        resolveEnd();
      };
      try { rec.start(); } catch (e) { error = "start-failed"; resolveEnd(); }
    }

    return {
      start() {
        startRecognition();
        startRecorder();
      },
      async stop() {
        stopping = true;
        const clipP = stopRecorder();
        if (rec) {
          try { rec.stop(); } catch (e) { /* ignore */ }
          await Promise.race([ended, new Promise((r) => setTimeout(r, 1800))]);
        }
        const clip = await clipP;
        return { text: (committed + " " + finalText + " " + interimText).replace(/\s+/g, " ").trim(), clip, error };
      },
    };
  }

  root.HisaabVoice = {
    canRecognise: Boolean(SR),
    canRecord: Boolean(root.MediaRecorder && navigator.mediaDevices),
    canSpeak: Boolean(root.speechSynthesis),
    hasVoice: (lang) => Boolean(voiceFor(lang)),
    speak,
    stopSpeaking,
    createSession,
    RECOG_LANG,
  };
})(window);
