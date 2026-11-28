// Hisaab replies in Bengali, Hindi and English. Every reply is generated in
// all three, so the app can fall back to another voice if one is missing.
(function (root) {
  "use strict";

  const R = (n) => Math.round(n).toLocaleString("en-IN");

  const DAY_WORDS = {
    en: ["Today", "Yesterday", "Day before yesterday"],
    bn: ["আজ", "গতকাল", "পরশু"],
    hi: ["आज", "कल", "परसों"],
  };

  const T = {
    greet: {
      en: () => "Hold the button and speak. Tell me today's work, a payment, or ask who owes you.",
      bn: () => "বোতাম চেপে ধরে বলুন। আজকের কাজ, কত টাকা পেলেন, বা কার কাছে কত পাওনা, জিজ্ঞেস করুন।",
      hi: () => "बटन दबाकर बोलिए। आज का काम, मिला हुआ पैसा, या किस पर कितना बाकी है, पूछिए।",
    },
    confirmWork: {
      en: (v) => `${v.day}, ${v.site ? v.site + " site, " : ""}under ${v.who}, ${R(v.amount)} rupees. Correct?`,
      bn: (v) => `${v.day}, ${v.site ? v.site + " সাইটে, " : ""}${v.who}-র কাজ, ${R(v.amount)} টাকা। ঠিক আছে?`,
      hi: (v) => `${v.day}, ${v.site ? v.site + " साइट पर, " : ""}${v.who} का काम, ${R(v.amount)} रुपये। सही है?`,
    },
    confirmPay: {
      en: (v) => `${v.day}, ${v.who} paid you ${R(v.amount)} rupees${v.advance ? " as advance" : ""}. Correct?`,
      bn: (v) => `${v.day}, ${v.who} আপনাকে ${R(v.amount)} টাকা ${v.advance ? "অগ্রিম " : ""}দিয়েছে। ঠিক আছে?`,
      hi: (v) => `${v.day}, ${v.who} ने आपको ${R(v.amount)} रुपये ${v.advance ? "एडवांस " : ""}दिए। सही है?`,
    },
    changed: { en: () => "Changed.", bn: () => "বদলে দিলাম।", hi: () => "बदल दिया।" },
    owes: {
      en: (v) => `Saved. ${v.who} now owes you ${R(v.due)} rupees.`,
      bn: (v) => `লিখে রাখলাম। ${v.who}-র কাছে আপনার পাওনা এখন ${R(v.due)} টাকা।`,
      hi: (v) => `लिख लिया। ${v.who} पर अब आपके ${R(v.due)} रुपये बाकी हैं।`,
    },
    settled: {
      en: (v) => `Saved. ${v.who} owes you nothing now.`,
      bn: (v) => `লিখে রাখলাম। ${v.who}-র কাছে এখন কিছু বাকি নেই।`,
      hi: (v) => `लिख लिया। ${v.who} पर अब कुछ बाकी नहीं है।`,
    },
    advanceLeft: {
      en: (v) => `Saved. You have ${R(v.extra)} rupees in advance from ${v.who}.`,
      bn: (v) => `লিখে রাখলাম। ${v.who}-র থেকে আপনি ${R(v.extra)} টাকা অগ্রিম পেয়েছেন।`,
      hi: (v) => `लिख लिया। ${v.who} से आपको ${R(v.extra)} रुपये एडवांस मिले हैं।`,
    },
    duesItem: {
      en: (v) => `${v.who} owes you ${R(v.due)} rupees.`,
      bn: (v) => `${v.who}-র কাছে ${R(v.due)} টাকা।`,
      hi: (v) => `${v.who} पर ${R(v.due)} रुपये।`,
    },
    duesTotal: {
      en: (v) => `In total, ${R(v.total)} rupees.`,
      bn: (v) => `মোট পাওনা ${R(v.total)} টাকা।`,
      hi: (v) => `कुल ${R(v.total)} रुपये बाकी।`,
    },
    duesNone: {
      en: () => "Nobody owes you anything right now.",
      bn: () => "এখন কারও কাছে কিছু পাওনা নেই।",
      hi: () => "अभी किसी पर कुछ बाकी नहीं है।",
    },
    week: {
      en: (v) => `This week: ${v.days} days of work, ${R(v.promised)} rupees promised, ${R(v.paid)} rupees received.`,
      bn: (v) => `এই সপ্তাহে ${v.days} দিন কাজ, ${R(v.promised)} টাকা ঠিক হয়েছিল, পেয়েছেন ${R(v.paid)} টাকা।`,
      hi: (v) => `इस हफ्ते ${v.days} दिन काम, ${R(v.promised)} रुपये तय हुए, ${R(v.paid)} रुपये मिले।`,
    },
    askAgain: {
      en: () => "I didn't catch that. Please say it again, like: Bablu thekedar, 650 rupees.",
      bn: () => "ঠিক বুঝতে পারলাম না। আবার বলুন, যেমন: বাবলু ঠিকাদার, ৬৫০ টাকা।",
      hi: () => "समझ नहीं आया। फिर से बोलिए, जैसे: बबलू ठेकेदार, 650 रुपये।",
    },
    askYesNo: {
      en: () => "Please say yes or no.",
      bn: () => "হ্যাঁ বা না বলুন।",
      hi: () => "हाँ या ना बोलिए।",
    },
    askAmountWork: {
      en: (v) => `How much did ${v.who} promise for the day?`,
      bn: (v) => `${v.who} কত টাকা বলেছিল?`,
      hi: (v) => `${v.who} ने कितने रुपये बोले थे?`,
    },
    askAmountPay: {
      en: (v) => `How much did ${v.who} pay you?`,
      bn: (v) => `${v.who} কত টাকা দিল?`,
      hi: (v) => `${v.who} ने कितने रुपये दिए?`,
    },
    askWho: {
      en: () => "Which thekedar was it? Please say the name.",
      bn: () => "কোন ঠিকাদার? নামটা বলুন।",
      hi: () => "कौन सा ठेकेदार? नाम बोलिए।",
    },
    sameName: {
      en: (v) => `Is ${v.a} the same person as ${v.b}?`,
      bn: (v) => `${v.a} আর ${v.b} কি একই লোক?`,
      hi: (v) => `${v.a} और ${v.b} एक ही आदमी हैं?`,
    },
    cancelled: {
      en: () => "Okay, not saved. Please say it again.",
      bn: () => "ঠিক আছে, লিখলাম না। আবার বলুন।",
      hi: () => "ठीक है, नहीं लिखा। फिर से बोलिए।",
    },
    deleted: {
      en: (v) => `Deleted the last entry: ${v.what}.`,
      bn: (v) => `শেষ লেখাটা মুছে দিলাম: ${v.what}।`,
      hi: (v) => `आख़िरी एंट्री हटा दी: ${v.what}।`,
    },
    nothingToDelete: {
      en: () => "There is nothing to delete.",
      bn: () => "মোছার মতো কিছু নেই।",
      hi: () => "हटाने को कुछ नहीं है।",
    },
    complaintOffer: {
      en: (v) => `${v.who} has owed you ${R(v.due)} rupees for ${v.days} days. Should I prepare a complaint?`,
      bn: (v) => `${v.who} ${v.days} দিন ধরে আপনার ${R(v.due)} টাকা দেয়নি। অভিযোগ তৈরি করব?`,
      hi: (v) => `${v.who} ने ${v.days} दिन से आपके ${R(v.due)} रुपये नहीं दिए। शिकायत तैयार करूँ?`,
    },
    complaintReady: {
      en: () => "Your complaint summary is ready. Nothing has been sent. Share it with a volunteer or a helpline only if you want to.",
      bn: () => "অভিযোগের সারাংশ তৈরি। কিছুই পাঠানো হয়নি। আপনি চাইলে তবেই শেয়ার করুন।",
      hi: () => "शिकायत का सार तैयार है। कुछ भी भेजा नहीं गया। आप चाहें तभी शेयर करें।",
    },
    complaintNone: {
      en: () => "No dues are old enough for a complaint right now.",
      bn: () => "এখন অভিযোগ করার মতো পুরনো বাকি নেই।",
      hi: () => "अभी शिकायत लायक पुराना बकाया नहीं है।",
    },
    okay: { en: () => "Okay.", bn: () => "ঠিক আছে।", hi: () => "ठीक है।" },
    workWord: { en: () => "work", bn: () => "কাজ", hi: () => "काम" },
    payWord: { en: () => "payment", bn: () => "টাকা পাওয়া", hi: () => "पैसा मिला" },
    offlineSaved: {
      en: () => "No internet. I kept your voice note and will add it when you are back online.",
      bn: () => "ইন্টারনেট নেই। আপনার কথা রেখে দিলাম, নেট এলে লিখে নেব।",
      hi: () => "इंटरनेट नहीं है। आपकी बात रख ली है, नेट आने पर लिख लूँगा।",
    },
  };

  function say(key, vars) {
    const t = T[key];
    const v = vars || {};
    const out = {};
    ["en", "bn", "hi"].forEach((lang) => {
      const day = v.daysAgo != null ? (DAY_WORDS[lang][v.daysAgo] || v.dateLabel || "") : "";
      out[lang] = t ? t[lang](Object.assign({}, v, { day })) : "";
    });
    return out;
  }

  function join(parts) {
    const out = { en: "", bn: "", hi: "" };
    parts.forEach((p) => ["en", "bn", "hi"].forEach((l) => { out[l] = (out[l] + " " + (p[l] || "")).trim(); }));
    return out;
  }

  const api = { say, join, DAY_WORDS };
  root.HisaabI18n = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
