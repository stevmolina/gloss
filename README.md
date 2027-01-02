# Gloss

An ebook reader that helps you understand any book. It runs in the browser, installs on the home screen (a PWA), and is an iPhone and iPad app.

- **Books live on the device.** EPUB files, and PDFs with real text, are opened, cleaned and stored in the browser's own database, so reading works offline. Without an account the server never receives a book.
- **An account is optional.** Sign in, and your books, place, bookmarks, highlights, notes, shelves, book details, answers and look are the same on every device. They are then also stored on the server you signed in to.
- **The companion** gets only the passage you ask about, the text just before it, and short summaries of chapters you've read. It is told not to reveal what comes later.
- **Connect and Ask** first search what you've read on the device, then send the best few passages, so every source can be opened.
- **General first.** Every answer opens as one sentence, a small picture when it helps, and a few short points. A tap on a point explains it. When you have opened them all, you can go deeper. `docs/DESIGN.md` has the rule.
- **A chapter guide** says what a chapter is about before you read it, and below that what to look for, why it is there, the words to know and one question. It is made only when you tap. For a story it keeps the plot to itself.
- **The book map** goes from the whole book in one sentence to its few big parts, their chapters, and what each builds on. Chapters ahead of you are only titles until you reveal them.
- **A word so far** gathers its uses up to your place and says what the author means by it, or who the person is.
- **A highlight is one tap**, and it stays the start of something. Open it to add thoughts, tags, questions with their answers, pictures and connections to other passages. The app suggests passages that are close to it, on the device and without AI.
- **The knowledge graph** is a map of what you kept. From far away it is your books and tags; closer by, the passages; closer still, their words, your thoughts and why they are connected. It works without a connection, and the same is there as a list.
- **History** keeps what you asked, made, reviewed and read, by day or by book. Tap a line and it opens as it was, also without a connection. A guide, picture or answer you make again keeps the earlier ones: “Version 2 of 3”.
- **Ask your library** answers from what you have read and kept, in all your books. **Saved prompts** are your own instructions, for a passage or a chapter.
- **Talk about it.** The waves next to the microphone turn a question into a live call. Speak, interrupt, mute or end it. What was said stays under the passage as questions and answers.

| Part | File |
|---|---|
| Reader, sheets, listening | `web/app.js` |
| EPUB import | `web/epub.js` |
| PDF import (real text only, reflowed into a normal book) | `web/pdf.js`, `web/pdf-flow.js` |
| Answers client, on-device search, voice notes | `web/ai.js` |
| Three levels: a glance, a few points, the detail | `web/levels.js` |
| One highlight and what is under it: how it looks, how it is read, how it is saved | `web/card.js`, `web/thread.js`, `web/notes.js` |
| The knowledge graph: its map, its screen, and the list and the export | `web/atlas.js`, `web/graphview.js`, `web/graph.js` |
| Pictures, small and whole | `web/viz.js` |
| Pictures of what the book describes, in the page, and the map of its places | `web/pictures.js` (when, where, the sheet), `web/plates.js` (what may be drawn), `web/paint.js`, `web/props.js`, `web/places-kit.js`, `web/solid.js` (the drawing), `web/world.js` (the map) |
| History and earlier versions | `web/past.js` |
| A live call: the conversation, the microphone | `web/live.js`, `web/mic.js` |
| Chapter guide, book map, a word so far, library question, saved prompts | `web/learn.js` |
| Their rules: chapters, quotes, uses of a word, what is accepted from an answer | `web/guide.js` |
| What the companion is asked to do | `prompts.mjs` |
| Server: static files and `/api/ai` | `server.mjs` |
| Server: sign-in, limits, sync, book files | `account.mjs` |
| Server: profiles, friends, books read together | `together.mjs` |
| Sync on the device, how a book is packed for it | `web/sync.js`, `web/pack.js` |
| Signing in, sync state, server sheet | `web/me.js` |
| Profile and its screens | `web/profile.js` |
| Delete account, Download my data, the EPUB it writes | `web/leave.js`, `web/takeout.js`, `web/epub-out.js` |
| Privacy and help pages | `web/pages` |
| The page a first visitor sees, with `LANDING=on` | `site` |
| iPhone app: the page's side, the native side | `web/native.js`, `ios/App/App/Gloss.swift`, `ios/App/App/Account.swift` |

## On an iPad

The layout follows the size of the window, not the device. Under 700 points it is the phone's. A wider window (an iPad upright) holds one page, with the actions next to the sentence you hold and the answer in a sheet. From 1000 points, and wider than tall, two pages face each other and the answer opens on the right one, so the sentence stays in sight. Nothing is laid out again when it opens. A place is a character in the book, so turning the iPad or resizing its window keeps the page, the sentence, the answer and what you typed.

## Accounts and sync

- **Who can sign in.** The addresses in `OWNERS` (with Google) and whoever knows `PASSWORD` open one and the same library, the owner's, with no limits. Everyone else is refused unless `SIGNUPS=open`, or `SIGNUPS=invited` and they sign in through an invite link; they then get their own library with sync and `USER_STORAGE_MB` of space. Only the owner can use the server’s AI key. Other readers can connect their own plan in the iOS app. Old access codes no longer work.
- **What syncs.** Books and covers, place, finished, bookmarks, highlights, thoughts, tags, questions, pictures and connections under them, voice notes, saved answers, history and earlier versions, chapter summaries, chapter guides, book maps, saved prompts, and the look, colours, typeface, line spacing, reading speed and language. Text size, the voice, and how answers open stay with each device, because they depend on it.
- **How.** Every change is saved on the device first and sent when there is a connection. The server numbers each item it stores, and a device asks for everything after the last number it saw. For the same item the newest change wins; a deletion leaves a mark, so an old device can't bring it back.
- **Where.** One SQLite file and one file per book, in `DATA` (`/data` in the container).

## Reading together

Readers can have a profile, add friends and read a book with them. Nothing is public: there is no feed and no search by name, and a person is found only by their exact alias or Gloss ID. The rules are in `docs/TOGETHER.md`.

| Who | Sees |
|---|---|
| A friend, or someone you asked or who asked you | Your name, alias, Gloss ID, line about yourself, colour and picture. Never your email address. |
| Someone invited to a book, before joining | Its title, author and description, who invites them and the members’ names and pictures. The book’s file too, if its owner switched that on. No comments and no places. |
| The members of a book | Also the comments, shared lines and reactions, and your latest place unless you hide it. |
| Someone with an invite link | Your name, alias and colour, and the book’s title and author. |

Highlights and notes of your own stay private. Only what you write or share in a book goes to its members. Blocking someone ends the friendship, takes each out of the other’s books, and hides each from the other.

- **What the server stores.** In the same SQLite file as the accounts: profiles, pictures (your own, and a copy of your Google picture, so that other people’s devices never ask Google), friendships and blocks, the books read together, comments, the latest place in each, recent activity and invite links (only a hash of each code). The backup above covers it all.
- **Invite links** work for 7 days and up to 10 people. With `SIGNUPS=invited` they also let a new person make an account with Google. `off` is still the default.
- **Reports are yours to handle** if you run the server. They are in the `reports` table (when, who reported, which person, comment or book, and why), and the log says `report` with the row’s number. Nothing else tells you, so look now and then: `sqlite3 gloss.db 'SELECT * FROM reports'`.

## Deleting and downloading

- **Delete an account.** **Profile > Delete account** removes that account from the server: its books, places, notes, answers, sessions and daily counts, and its files on disk. Every device of that account is signed out and keeps the copy it has. Backups made earlier still hold the account until whoever runs the server deletes them.
- **The owner library can’t be deleted from the app.** One library is shared by every `OWNERS` sign-in and the server password, so no sign-in can erase it, and the server refuses. Whoever runs the server can: stop it, then delete the `DATA` folder (with Docker, `docker compose down -v`). This deletes every account on that server.
- **Download your data.** **Profile > Data > Download my data** makes one file on the device with the notes as Markdown, everything else as JSON, and each book as an EPUB.

## What the learning features send

| You tap | Sent |
|---|---|
| About this chapter, another picture, the whole chapter in short, a saved prompt on a chapter | That chapter, up to 60,000 characters, and short notes on the chapters you have read. Of a longer chapter the beginning and the end are used, and the guide says how much. |
| Nothing: Pictures, when they are on | Each chapter you open and the one after it, once, up to 46,000 characters at a time, with short notes on earlier chapters and the names of places met so far. |
| Add places from earlier chapters, on the map of places | The same, for each chapter you have read that was not sent yet. You can stop it. |
| Fill in the map | The titles of all chapters, the ideas already on the map, and the beginning and the end of each chapter to add (all of it when it is short), or its guide or summary when there is one. At most 24 chapters and 60,000 characters at a time. Chapters ahead only after you reveal them. |
| A word so far | Up to 14 passages with the word, none past your place. |
| Ask your library | Up to 14 passages your device finds, at most 5 from one book, none past your place in a book you have not finished. |

A quote in an answer becomes a link only when those words are in the text that was sent. Guides, maps, pictures and words are saved on the device and open again without a connection. Questions to your library and to Kept are saved in History.

## Your own server

You need Docker. In this folder:

```sh
cp .env.example .env      # then write a PASSWORD in it
docker compose up -d
```

Open `http://localhost:8080`, tap **Other ways to sign in** and enter the password. Every setting is explained in `.env.example`.

- **Phones and other computers** need an `https` address: browsers only store books on a secure page. Put any proxy with a certificate in front, for example `caddy reverse-proxy --from gloss.example.com --to localhost:8080`, and set `PUBLIC_URL=https://gloss.example.com`.
- **The iPhone and iPad app:** tap **Other ways to sign in**, then **Use another address**, and write that address.
- **Google instead of a password:** fill in the Google lines and `OWNERS` in `.env`. The redirect address is `PUBLIC_URL/auth/google/callback`.
- **Server answers** need your own `AI_KEY` (Google's Gemini), or `AI_BASE` and model names for any other OpenAI-compatible service.
- **After a change in `.env`, or to update:** `git pull`, then `docker compose up -d --build`.

### Personal ChatGPT on iPhone and iPad

Choose **Read without an account** or open your own synced library. Tap the avatar, then **Answers**, then **Sign in**. Review the permission request. Hosting and sync are optional and include no AI credits. For the server owner, the ChatGPT on the device answers while it is signed in, and the server steps in when it can’t.

The system browser returns to a temporary listener on this device. Gloss stores access in the device Keychain and sends questions and relevant passages directly to OpenAI. Saved answers may sync with your library. Use **Usage** for limits or **Sign out** in the same library to remove access. On shared devices, sign out before handing the device to someone else. The local library is shared by anyone who can unlock the device. Voice input needs the server owner’s provider.

For local verification run `node test/device-routing.mjs`, `node test/probe-contract.mjs` and on a Mac `bash scripts/ios.sh check`. Only debug simulator tests with GLOSS_PLAN_TEST=1 use the stand-in and temporary memory storage.

### Optional ChatGPT connection for a personal server

Use this preview only for the owner of an eligible open-source, personal self-hosted installation. Do not offer this connection in a paid service or to other hosted users. Keep Gemini configured. From a Mac or Linux desktop with Node 24, a browser and SSH access to Docker on your server, run this once. Replace the SSH host and container name as needed. Use `local` for Docker on this computer.

```sh
node scripts/connect-chatgpt.mjs my-server gloss-gloss-1
```

The browser returns to this computer. The command checks your identity and sends the credentials over SSH to the container. Each machine has a separate host ID. The server alone renews the session. Repeat the command with the same account if permission expires. The first listed Sol model is used unless you append a listed model slug to the command.

In ChatGPT Settings → Usage, keep paid credits off and choose a low weekly limit. Only signed-in Google owners can use the plan when OWNERS is set. Otherwise the server password gives owner access, so keep it private. Owner audio stays on the original provider. Set CHATGPT_FAST=0 to keep quick text answers there too. **Profile > Answers** says which one answers. Eligible requests send the selection and relevant context to OpenAI. Gloss waits for a complete answer before displaying it. On failure it sends the same request to the original provider and pauses ChatGPT attempts for a minute. The server log says why, with the task, the status and an error code. An answer may take 15 seconds, or 8 for a quick one. A whole chapter takes longer to read, so those tasks may take up to 45 seconds. If one runs out of time, only the long tasks pause.

Keep the private `DATA/.chatgpt` directory out of all backups and out of the web root. Reconnect after restoring on a new machine. See [OpenAI’s self-hosting guide](https://developers.openai.com/siwc/token-sharing-open-source/self-hosted-vms).

### Backups

Back up (the server is off for a few seconds, so the copy is whole):

```sh
docker compose stop
docker run --rm -v gloss_data:/data -v "$PWD":/to alpine tar --exclude=.chatgpt -czf /to/gloss-backup.tgz -C /data .
docker compose start
```

Restore, on this computer or a new one. This replaces what the server has now:

```sh
docker compose down
docker run --rm -v gloss_data:/data -v "$PWD":/to alpine sh -c 'rm -rf /data/* && tar xzf /to/gloss-backup.tgz -C /data'
docker compose up -d
```

Devices that are ahead of a restored copy send it what it is missing.

## Work on it

Run it: `pnpm install`, `test/dev.sh`, then open `http://localhost:8080/`.

Checks: `node test/pictures.mjs rules` and `URL_=... node test/pictures.mjs app [size] [theme]` (pictures of what the book describes, and the map), `node test/reader.mjs <se|std|max|pad> <clear|ink|slate|harbour>` (reading, notes, offline), `node test/answers.mjs <a|b|c|d>` (real answers and voice), `node test/pad.mjs <mini|pad|pad11|pro> <look> <a|b|c>` (iPad: two pages, panel, turning, window sizes, keyboard) and `node test/webkit.mjs` (Safari engine, iPhone and iPad), `node test/server.mjs` (accounts, limits, sync and files, with a stand-in for Google), `node test/together.mjs` (reading together, and who may see what) and `node test/sync.mjs [read|clash|first|tabs|odd|files|other|web|welcome]` (two and three devices with one account), `node test/levels.mjs` (the three levels, older answers, and answers sent while they are written), `node test/guide.mjs` (chapters, quotes and pictures, without a browser) and `node test/learn.mjs` (chapter guide, map, a word, library, prompts, offline and a second device; `OLD=<dist folder>` runs an earlier build next to this one), and `FAKE=<address of fake-ai> node test/live.mjs` (a live call with a stand-in for the voice service). More sizes, such as `padL` and `w507`, are in `test/lib.mjs`. `PW`, `EXE` and `WK` point at your own Playwright and browsers. Without a real key, start `node test/fake-ai.mjs 300` and set `AI_BASE=http://localhost:9090`.

## iPhone and iPad app

The same reader in a Capacitor shell, with its files inside the app. Answers, sign-in and sync go to the live server, or to the one chosen in the app; a server lets in the app's origin (`capacitor://localhost`) and no other site.

- `node build.mjs app` writes `dist-app`; `scripts/ios.sh web` also copies it into `ios/`.
- EPUBs arrive through Share or "Open in".
- `.github/workflows/ios.yml` has two parts. **Check** drives the app on an iPhone and an iPad simulator against this repo's own server and a stand-in model, and saves screenshots. It runs when a pull request opens, when it gets the label `ios`, or by hand. **Release** signs the app and uploads it to TestFlight, on a push to `main` that touches the app, or by hand.
- Release needs these repository secrets: `APPLE_IOS_P12` and `APPLE_IOS_PROFILE` (base64), `APPLE_P12_PASSWORD`, `APPLE_API_KEY_P8`, `APPLE_API_KEY_ID`, `APPLE_API_ISSUER`.
- Reading aloud goes on when the screen locks. In a browser on iPhone or iPad it stops there, because iOS stops a web page's voice.

Deploys from `main` with Dokploy on Contabo. Secrets are in Doppler, project `gloss`, config `prd`.

The three sample books come from Project Gutenberg and are in the public domain in the US.

## Help and privacy

`/privacy` and `/support` are plain pages in `web/pages`, served by your own Gloss. If you run Gloss for other people, read the privacy page: you are the person it says can read what is stored, and backups are yours to manage. Questions and problems: <https://github.com/stevmolina/gloss/issues>.

## License

The code is open source under the [MIT license](LICENSE). The sample books keep their own Project Gutenberg terms, which are inside each file.

## A live call

The button with the waves in any question box starts a voice call with Gemini Live (`gemini-live-1`, or the model named in `TALKER`). It is for the owner of the server, and needs an `AI_KEY` from Google.

1. The server asks Google for a pass that works once and expires in minutes. The rules, the voice and the text up to your place are locked inside it. The key never leaves the server.
2. The device connects straight to Google with that pass, so the sound takes the shortest way. The microphone is sent as 16 kHz sound, and the answer plays as it arrives. Speaking over it stops it.
3. Before it says something about the book, the companion asks the device to look it up. The device searches only the pages up to your place, in the book you are reading.

When the call ends, its words are saved as questions and answers and sync like the others. The sound is not saved. Google can use free-tier conversations to improve its products. Closing the sheet or leaving the page hangs up.

## Reading aloud

Tap **Listen**. Books, spoken answers and recaps use Automatic by default. You can override this in **Profile > Reading**. Automatic uses Gemini 3.8 Flash TTS for the signed-in owner. It sends the title, language, a short passage, and preceding text for pronunciation. The next few passages can be prepared during playback. Sentence highlighting is approximate. Dictation sends the recording and a short excerpt as spelling hints to the existing transcription model. Google can use free-tier inputs to improve its products. Keep the Google project on the free tier to avoid charges. A billed key will incur usage charges.

The moon in the player is a sleep timer: 15, 30 or 45 minutes, or the end of the chapter. It fades out and pauses, and is forgotten when the app restarts.

In the iPhone and iPad app the phone does the reading (`web/listen.js` and `ios/App/App/Listening.swift`), so it goes on with the screen locked, with play, pause and skip on the lock screen. The page hands over about an hour of sentences and adds ready audio while it is awake. A sentence without audio is read with the phone's own voice.

Automatic saves up to 256 MiB of recent Gemini audio per local library. Removing a book from the device removes its recordings. If Gemini is unavailable, Gloss tries Kokoro in English or Spanish and then a device voice. On the web, Automatic prepares both offline voices in the background during the first online listen (about 130 MB). Low storage or data saver can prevent the download. Device voices remain available. The iOS build includes the files. Spanish pronunciation in Misaki is experimental. Choose Device voice to avoid sending passages for narration.

The build downloads checksum-verified [Kokoro weights](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX) and caches them in node_modules. The reader runs [Misaki](https://www.npmjs.com/package/misaki-js) and ONNX Runtime Web in a worker. Run `node test/voice-server.mjs` after building. With the local test server and Playwright paths from test/lib.mjs, use `OFFLINE_VOICE=1 node test/voice-reader.mjs` for playback, dictation and real offline synthesis.
