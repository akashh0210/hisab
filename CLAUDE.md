# Working on Hisaab

Hisaab is a voice-first wage diary for Indian daily-wage construction workers. Read README.md first.

## Hard rules (hackathon submission requirements)
- `docker compose up --build` must start the app on port 3000 with no `.env` and no keys.
- Never add a feature that blocks the main screen when a key is missing; show "key not set" instead.
- Keep the server dependency-free (Node standard library only) unless there is a strong reason.
- The worker must never need to read or type. Every action must be doable by voice.
- Never save an entry without a spoken yes. Never send anything outside the device without a yes.
- Hisaab records what the worker said. It never gives legal advice or decides that wages are legally owed.

## Layout
- `public/parser.js`: rule-based understanding (Bengali, Hindi, English, romanized). Add new words to the word lists, then add a test.
- `public/i18n.js`: every spoken reply, in bn, hi and en. Add all three for any new reply.
- `public/app.js`: conversation state machine (`state.pending` kinds: confirm, askAmount, askWho, sameName, complaint).
- `public/ledger.js`: pure ledger maths, tested in Node.
- `public/voice.js`: speech in and out.
- `server.js`: static server plus optional Gemini and Sarvam endpoints.

## Before committing
- `npm test` passes.
- `docker compose up --build`, open http://localhost:3000, run "Play a 40-second demo".
- Commit small and often with clear messages. The deck is checked against this code, so only claim what exists.

## Current status (29 Nov)
Done and tested in headless Chrome: voice logging with read-back, corrections, payments, advances,
similar-name check, dues, weekly summary, delete last, complaint summary at 14+ days unpaid, ledger with
voice clips, volunteer view with CSV and backup, sample notes and a 40-second demo, optional Gemini and
Sarvam endpoints. `docker compose up --build` has NOT yet been run on a real machine.

## Next tasks, in order (submission closes 30 Nov, 11:59 pm IST)
1. Run `npm test`, then `docker compose up --build`. Confirm http://localhost:3000 shows the app on a fresh clone. Fix anything that breaks.
2. Test live voice in Chrome: log a workday in Bengali and in Hindi, correct it, log a payment, ask dues. Fix parser misses by adding words to `public/parser.js` plus a test.
3. Make sure the repo is public on GitHub and the README lists every environment variable.
4. Deploy a live link (optional bonus) on Render or Railway using the Dockerfile. It must be HTTPS, or the browser blocks the microphone.
5. Only if time is left: small polish. Do not add big features. Cut features, never required items.
