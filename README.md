# Gloss

An ebook reader that helps you understand any book. It runs in the browser and installs on the home screen (a PWA).

- **Books stay on the device.** EPUB files are opened, cleaned and stored in the browser's own database. The server never receives a book.
- **The companion** gets only the passage you ask about, the text just before it, and short summaries of chapters you've read. It is told not to reveal what comes later.
- **Connect and Ask** first search what you've read on the device, then send the best few passages, so every source can be opened.

| Part | File |
|---|---|
| Reader, sheets, listening | `web/app.js` |
| EPUB import | `web/epub.js` |
| Answers client, on-device search, voice notes | `web/ai.js` |
| Pictures | `web/viz.js` |
| What the companion is asked to do | `prompts.mjs` |
| Server: static files and `/api/ai` | `server.mjs` |

Settings (environment): `AI_KEY`, `AI_BASE` (any OpenAI-compatible address), `FAST` and `DEEP` (model names), `ACCESS` (the code in the install link), `DAILY` (answers per day).

Run it: `pnpm install`, `test/dev.sh`, then open `http://localhost:8080/?k=test-code`. Tests: `node test/run.mjs`.

Deploys from `main` with Dokploy on Contabo. Secrets are in Doppler, project `gloss`, config `prd`.

The three sample books come from Project Gutenberg and are in the public domain in the US.
