// Hisaab ledger maths: balances, unpaid age, weekly summary, complaint text.
// Pure functions, so they can be tested in Node.
(function (root) {
  "use strict";

  const DAY = 24 * 60 * 60 * 1000;

  function dateKey(d) {
    const x = d instanceof Date ? d : new Date(d);
    const m = String(x.getMonth() + 1).padStart(2, "0");
    const day = String(x.getDate()).padStart(2, "0");
    return `${x.getFullYear()}-${m}-${day}`;
  }

  function fromKey(key) {
    const [y, m, d] = key.split("-").map(Number);
    return new Date(y, m - 1, d);
  }

  function daysBetween(fromKeyStr, toKeyStr) {
    return Math.round((fromKey(toKeyStr) - fromKey(fromKeyStr)) / DAY);
  }

  function shiftDays(key, n) {
    const d = fromKey(key);
    d.setDate(d.getDate() + n);
    return dateKey(d);
  }

  function prettyDate(key) {
    return fromKey(key).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  }

  function rupees(n) {
    return Math.round(n).toLocaleString("en-IN");
  }

  function sameName(a, b) {
    return String(a).toLowerCase() === String(b).toLowerCase();
  }

  function contractors(entries) {
    const seen = [];
    entries.forEach((e) => {
      if (e.contractor && !seen.some((s) => sameName(s, e.contractor))) seen.push(e.contractor);
    });
    return seen;
  }

  // Per-contractor totals. Payments are applied to the oldest workdays first,
  // so we know since when the remaining money has been unpaid.
  function balances(entries) {
    const out = {};
    contractors(entries).forEach((name) => {
      const mine = entries.filter((e) => sameName(e.contractor, name));
      const work = mine.filter((e) => e.type === "work").sort((a, b) => a.date.localeCompare(b.date));
      const promised = work.reduce((s, e) => s + e.amount, 0);
      const paid = mine.filter((e) => e.type === "payment").reduce((s, e) => s + e.amount, 0);
      let left = paid;
      let oldestUnpaid = null;
      for (const w of work) {
        if (left >= w.amount) { left -= w.amount; continue; }
        oldestUnpaid = w.date;
        break;
      }
      const sites = [...new Set(work.map((e) => e.site).filter(Boolean))];
      out[name] = {
        name,
        promised,
        paid,
        due: promised - paid,
        days: new Set(work.map((e) => e.date)).size,
        sites,
        firstDate: work.length ? work[0].date : null,
        lastDate: work.length ? work[work.length - 1].date : null,
        oldestUnpaid,
      };
    });
    return out;
  }

  function dueList(entries) {
    return Object.values(balances(entries))
      .filter((b) => b.due > 0)
      .sort((a, b) => b.due - a.due);
  }

  function complaintCandidates(entries, todayKey, minDays) {
    const limit = minDays == null ? 14 : minDays;
    return dueList(entries)
      .filter((b) => b.oldestUnpaid && daysBetween(b.oldestUnpaid, todayKey) >= limit)
      .map((b) => Object.assign({}, b, { unpaidDays: daysBetween(b.oldestUnpaid, todayKey) }));
  }

  function weekSummary(entries, todayKey) {
    const start = shiftDays(todayKey, -6);
    const inWeek = entries.filter((e) => e.date >= start && e.date <= todayKey);
    const work = inWeek.filter((e) => e.type === "work");
    return {
      days: new Set(work.map((e) => e.date)).size,
      promised: work.reduce((s, e) => s + e.amount, 0),
      paid: inWeek.filter((e) => e.type === "payment").reduce((s, e) => s + e.amount, 0),
    };
  }

  function buildComplaint(name, entries, todayKey, worker) {
    const b = balances(entries)[name];
    if (!b) return "";
    const mine = entries
      .filter((e) => sameName(e.contractor, name))
      .sort((x, y) => x.date.localeCompare(y.date));
    const lines = mine.map((e) => {
      const what = e.type === "work"
        ? `worked${e.site ? " at " + e.site : ""}, promised Rs ${rupees(e.amount)}`
        : `received Rs ${rupees(e.amount)}${e.advance ? " (advance)" : ""}`;
      return `- ${prettyDate(e.date)}: ${what} [recorded by voice${e.hasClip ? ", clip saved" : ""}]`;
    });
    const unpaidDays = b.oldestUnpaid ? daysBetween(b.oldestUnpaid, todayKey) : 0;
    return [
      "WAGE DUES SUMMARY (worker's own voice record)",
      `Prepared by Hisaab on ${prettyDate(todayKey)}`,
      "",
      `Worker: ${worker && worker.name ? worker.name : "(name to be filled by volunteer)"}`,
      `Worker phone: ${worker && worker.phone ? worker.phone : "(to be filled)"}`,
      `Contractor / thekedar: ${name}`,
      `Site(s): ${b.sites.length ? b.sites.join(", ") : "not stated"}`,
      `Days worked: ${b.days} (${b.firstDate ? prettyDate(b.firstDate) : "-"} to ${b.lastDate ? prettyDate(b.lastDate) : "-"})`,
      `Total promised: Rs ${rupees(b.promised)}`,
      `Total received: Rs ${rupees(b.paid)}`,
      `Amount due: Rs ${rupees(b.due)}${unpaidDays ? `, unpaid for ${unpaidDays} days` : ""}`,
      "",
      "Day-by-day record:",
      ...lines,
      "",
      "Each entry was spoken by the worker on the day and confirmed by him on read-back.",
      "This is the worker's own record, not a legal finding. Original voice clips are on his phone.",
    ].join("\n");
  }

  function toCSV(entries) {
    const head = ["date", "type", "contractor", "site", "amount", "advance", "status", "transcript"];
    const esc = (v) => `"${String(v == null ? "" : v).replace(/"/g, '""')}"`;
    const rows = entries
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((e) => [e.date, e.type, e.contractor, e.site || "", e.amount, e.advance ? "yes" : "", e.status || "self-reported", e.transcript || ""].map(esc).join(","));
    return [head.join(",")].concat(rows).join("\n");
  }

  // Two weeks of example entries so every flow, including the complaint, can be shown.
  function demoEntries(todayKey) {
    const mk = (n, type, contractor, site, amount, transcript, extra) =>
      Object.assign({
        id: `demo-${n}-${type}-${contractor}`,
        date: shiftDays(todayKey, -n),
        type,
        contractor,
        site,
        amount,
        transcript,
        lang: "bn",
        status: "self-reported",
        createdAt: Date.now(),
        hasClip: false,
        demo: true,
      }, extra || {});
    const out = [];
    [20, 19, 18, 17, 16, 15].forEach((n) =>
      out.push(mk(n, "work", "Bablu", "Salt Lake", 650, "Aaj Salt Lake site-e kaaj korlam, Bablu thekedar, 650 taka")));
    out.push(mk(14, "payment", "Bablu", null, 1000, "Bablu 1000 dilo"));
    [6, 5, 4, 3].forEach((n) =>
      out.push(mk(n, "work", "Rafiq", "New Town", 700, "Rafiq mistri, New Town site, 700 taka")));
    out.push(mk(2, "payment", "Rafiq", null, 2000, "Rafiq 2000 dilo"));
    return out;
  }

  const api = {
    dateKey, fromKey, daysBetween, shiftDays, prettyDate, rupees, contractors, balances,
    dueList, complaintCandidates, weekSummary, buildComplaint, toCSV, demoEntries,
  };
  root.HisaabLedger = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
