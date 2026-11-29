[![docker-check](https://github.com/akashh0210/hisab/actions/workflows/docker-check.yml/badge.svg)](https://github.com/akashh0210/hisab/actions/workflows/docker-check.yml)

# Hisaab · হিসাব · हिसाब

**A spoken wage diary for daily-wage construction workers in India.**
Theme: Livelihoods and small business · Built for *India Runs on Voice* (Scaler × Wispr Flow), Round 2.

Migrant construction workers are hired on a thekedar's verbal promise and paid in cash, often short. Most cannot read or type, so they keep no record, and when a contractor pays less or disappears it is their memory against his word. Hisaab lets a worker keep that record by speaking for ten seconds after each shift, in Bengali, Hindi or a mix, and hear back who owes him how much.

## Run it

```bash
docker compose up --build
```

Open **http://localhost:3000**. No keys, no `.env`, no database needed.

Use **Chrome or Edge** for live voice input (the browser's built-in speech recognition needs no key, but needs internet). In any browser, open **"Try without a mic"** to run sample voice notes through the same pipeline, or press **"Play a 40-second demo"**. To see the complaint flow, go to **Volunteer → Load demo data**, then ask "Kar kachhe koto pabo?".

Without Docker: `node server.js` (Node 20+, zero dependencies).

## The core flow (all by voice)

1. Hold the big button and say: *"Aaj Salt Lake-er site-e kaaj korlam, Bablu thekedar, 650 taka bolechhilo."*
2. Hisaab reads it back aloud: *"Today, Salt Lake site, under Bablu, 650 rupees. Correct?"*
3. Say *"haan"* to save, or correct it: *"na, 600 chhilo."* Nothing is saved without a spoken yes.
4. Payday: *"Bablu 2000 dilo."* Hisaab confirms and speaks the new balance.
5. Anytime: *"Kar kachhe koto pabo?"* (who owes me how much?) and hear the answer.
6. If dues stay unpaid 14+ days, Hisaab offers once to prepare a dated complaint summary. It is only shared if the worker chooses to.

Also: *"is hafte ka hisaab batao"* (this week's summary), *"shesh ta mucche dao"* (delete the last entry), similar-name check (*"Is Babloo the same person as Bablu?"*), advances, yesterday / day-before entries, and each entry keeps the worker's original voice clip as evidence.

## How it works

| Part | What it does | Needs a key? |
|---|---|---|
| `public/voice.js` | Browser speech recognition (bn-IN, hi-IN, en-IN) while the button is held, plus a recording of the same audio as the evidence clip. Spoken replies via speech synthesis, falling back from Bengali to Hindi to English if a voice is missing. | No |
| `public/parser.js` | Built-in understanding: intents, contractor, site, day, and amounts from digits or number words ("saade chhe sau", "সাড়ে ছশো", "दो हज़ार") in Bengali, Hindi, English and romanized speech. | No |
| `public/app.js` | The conversation: read-back, corrections, questions when something is missing, saving, complaint offer. Ledger and volunteer screens. | No |
| `public/ledger.js` | Balances, payments applied oldest-first, unpaid age, weekly summary, complaint text, CSV. | No |
| `server.js` | Serves the app. Optional `/api/understand` (Gemini) for sentences the built-in parser misses, optional `/api/transcribe` (Sarvam) for browsers without speech recognition and for notes recorded offline. Both reply "key not set" when unconfigured. | Optional |

Data stays on the device (localStorage and IndexedDB). Volunteers can export CSV or a JSON backup.

## Optional keys

Copy `.env.example` to `.env` and fill in any of:

- `GEMINI_API_KEY` (and `GEMINI_MODEL`): smarter understanding of messy sentences.
- `SARVAM_API_KEY`: Indian-language speech-to-text when the browser has none, and for offline voice notes.
- `PORT`: port the server listens on (default `3000`).

The app works fully without them; the home screen shows which extras are on.

## Tests

```bash
npm test
```

Parser and ledger tests cover Bengali script, Bengali digits, romanized Bengali, Hindi, number words, corrections, advances, similar names and the complaint summary.

## Limits of this prototype

- Live voice input depends on the browser's speech service (Chrome/Edge, online).
- Bengali speech synthesis voices are missing on many devices; Hisaab then speaks Hindi and keeps the text in Bengali.
- Records are self-reported. A next step is letting the contractor confirm entries by WhatsApp voice, turning the diary into a shared record.
