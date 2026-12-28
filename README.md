# Gloss

An ebook reader that helps you understand any book. It runs in the browser, installs on the home screen (a PWA), and is an iPhone app.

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
| iPhone app: the page's side, the native side | `web/native.js`, `ios/App/App/Gloss.swift` |

Settings (environment): `AI_KEY`, `AI_BASE` (any OpenAI-compatible address), `FAST` and `DEEP` (model names), `ACCESS` (the code in the install link), `DAILY` (answers per day).

Run it: `pnpm install`, `test/dev.sh`, then open `http://localhost:8080/?k=test-code`.

Checks: `node test/reader.mjs <se|std|max|pad> <clear|ink|slate|harbour>` (reading, notes, offline), `node test/answers.mjs <a|b|c|d>` (real answers and voice) and `node test/webkit.mjs` (Safari engine). Without a real key, start `node test/fake-ai.mjs 300` and set `AI_BASE=http://localhost:9090`.

## iPhone app

The same reader in a Capacitor shell, with its files inside the app. Only answers come from the live server, which lets in the app's origin (`capacitor://localhost`) and no other.

- `node build.mjs app` writes `dist-app`; `scripts/ios.sh web` also copies it into `ios/`.
- `gloss://key?k=CODE` switches the companion on. EPUBs arrive through Share or "Open in".
- `.github/workflows/ios.yml` has two parts. **Check** drives the app on a simulator against this repo's own server and a stand-in model, and saves screenshots. It runs when a pull request opens, when it gets the label `ios`, or by hand. **Release** signs the app and uploads it to TestFlight, on a push to `main` that touches the app, or by hand.
- Release needs these repository secrets: `APPLE_IOS_P12` and `APPLE_IOS_PROFILE` (base64), `APPLE_P12_PASSWORD`, `APPLE_API_KEY_P8`, `APPLE_API_KEY_ID`, `APPLE_API_ISSUER`.
- Reading aloud stops when the screen locks: iOS stops a web page's voice there.

Deploys from `main` with Dokploy on Contabo. Secrets are in Doppler, project `gloss`, config `prd`.

The three sample books come from Project Gutenberg and are in the public domain in the US.
