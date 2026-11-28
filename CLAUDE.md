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
