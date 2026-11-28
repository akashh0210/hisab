const test = require("node:test");
const assert = require("node:assert");
const P = require("../public/parser.js");
const L = require("../public/ledger.js");

const parse = (t, known) => P.parse(t, { contractors: known || ["Bablu"] });

test("logs a workday in romanized Bengali", () => {
  const r = parse("Aaj Salt Lake-er site-e kaaj korlam, Bablu thekedar, 650 taka bolechhilo");
  assert.equal(r.intent, "WORK");
  assert.equal(r.amount, 650);
  assert.equal(r.contractor, "Bablu");
  assert.equal(r.site, "Salt Lake");
  assert.equal(r.lang, "bn");
});

test("logs a workday in Bengali script with Bengali digits", () => {
  const r = parse("আজ সল্টলেক সাইটে কাজ করলাম, বাবলু ঠিকাদার, ৬৫০ টাকা বলেছিল", []);
  assert.equal(r.intent, "WORK");
  assert.equal(r.amount, 650);
  assert.equal(r.contractor, "বাবলু");
  assert.equal(r.site, "সল্টলেক");
});

test("understands spoken number words", () => {
  assert.equal(P.findAmount("saade chhe sau taka"), 650);
  assert.equal(P.findAmount("साढ़े छह सौ रुपये"), 650);
  assert.equal(P.findAmount("সাড়ে ছশো টাকা"), 650);
  assert.equal(P.findAmount("do hazaar"), 2000);
  assert.equal(P.findAmount("dedh hajar"), 1500);
  assert.equal(P.findAmount("2,000 dilo"), 2000);
});

test("logs a payment in Hindi", () => {
  const r = parse("बबलू ने दो हज़ार दिए", []);
  assert.equal(r.intent, "PAYMENT");
  assert.equal(r.amount, 2000);
  assert.equal(r.contractor, "बबलू");
  assert.equal(r.lang, "hi");
});

test("marks an advance", () => {
  const r = parse("Rafiq se 500 advance mila", []);
  assert.equal(r.intent, "PAYMENT");
  assert.ok(r.advance);
});

test("answers dues and history questions", () => {
  assert.equal(parse("Kar kachhe koto pabo?").intent, "DUES");
  assert.equal(parse("কার কাছে কত পাব?").intent, "DUES");
  assert.equal(parse("किसके पास कितना बाकी है").intent, "DUES");
  assert.equal(parse("last week ka hisaab batao").intent, "HISTORY");
});

test("yes, no and corrections", () => {
  assert.ok(parse("হ্যাঁ").yes);
  assert.ok(parse("haan").yes);
  const c = parse("na, 600 chhilo");
  assert.ok(c.no);
  assert.equal(c.amount, 600);
  assert.equal(c.contractor, null);
});

test("yesterday and delete", () => {
  assert.equal(parse("kal Rajarhat site e kaaj korlam Sujit thekedar 700").daysAgo, 1);
  assert.equal(parse("shesh ta mucche dao").intent, "DELETE_LAST");
});

test("spots similar contractor names", () => {
  assert.equal(P.similarName("Babloo", ["Bablu"]), "Bablu");
  assert.equal(P.similarName("Sujit", ["Bablu"]), null);
  assert.equal(P.similarName("Bablu", ["Bablu"]), null);
});

test("ledger: balances, unpaid age and complaint", () => {
  const today = "2026-11-28";
  const entries = L.demoEntries(today);
  const b = L.balances(entries);
  assert.equal(b.Bablu.promised, 3900);
  assert.equal(b.Bablu.paid, 1000);
  assert.equal(b.Bablu.due, 2900);
  const late = L.complaintCandidates(entries, today, 14);
  assert.equal(late.length, 1);
  assert.equal(late[0].name, "Bablu");
  assert.ok(late[0].unpaidDays >= 14);
  const text = L.buildComplaint("Bablu", entries, today, { name: "Rahim" });
  assert.match(text, /Amount due: Rs 2,900/);
  assert.match(text, /Worker: Rahim/);
});
