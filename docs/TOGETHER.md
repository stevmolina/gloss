# Reading together

People have a profile, friends, and books they read with each other. Reading stays the main thing: nothing here interrupts a page, and a reader without friends never sees more than one quiet tab.

## Rules for every screen

1. **Small circles.** A book is shared with people you chose. There is no public feed, no search of people by name, no discovery.
2. **Nothing of yours is shared by itself.** Highlights, thoughts and questions in Kept stay private. Only a comment or a line you share goes to the circle.
3. **Nothing ahead of you.** What others wrote past the furthest place you have read shows only as a count ("2 comments ahead"). You can open it on purpose.
4. **You decide if your place shows.** Joining a book says what others will see, with the switch right there. Hiding it takes one tap.
5. **Calm page.** In the margin: one small marker per paragraph. No avatars over the text, no movement, no pop-ups while reading. New markers appear at the next page turn.
6. **Colour is never the only sign.** A person is their picture or initials, their name, and a colour.
7. **The same words everywhere:** Friends, Read together, Comment, Share this line, Hide my place, Leave.

## Data (server, `together.mjs`, same SQLite file as the accounts)

`Person` = `{id, handle, name, bio, tint, pic}`. Never an email.
- `id`: the Gloss ID, made once: `GL-` and two groups of four from `23456789ABCDEFGHJKLMNPQRSTUVWXYZ`, as in `GL-7K3M-9QXD`.
- `handle`: unique alias, `^[a-z0-9][a-z0-9_.]{2,19}$`, lower case, not reserved (gloss, admin, support, help, owner, system, root, me, everyone).
- `name` 1 to 60 characters, `bio` up to 160, `tint` 0 to 5, `pic` a short version string or `''`.
`Me` = Person plus `{picFrom: 'google'|'own'|'none', google: bool (a Google picture is available), showPlace: bool (default for new books)}`.

`Circle` = `{id, book, t, a, d, lang, by: personId, made, file: bool, quiet: bool, members: [Member]}`; `book` is the 16 hex id of the book (made from the file's content, so the same file is the same book for everyone).
`Member` = Person plus `{state: 'in'|'asked', hidden: bool, pos: {s, o, f, at}|null}`. `f` is 0 to 1. `pos` is null when hidden.

`Note` = `{id, c, by, y, s, a, z, text, pre, post, txt, up, at, ed, gone, re, rev}`
- `y`: `note` (a comment on a passage), `line` (a shared line without words), `reply` (`up` is the id of the note or line it belongs to).
- `s, a, z`: section and character offsets; `text` the quote (up to 1000), `pre` and `post` 32 characters around it, so that it can be found again in a slightly different copy.
- `txt` up to 4000. `re`: `{emoji: [personId]}` with emoji out of ❤️ 😂 😮 🤔 👏 💯. `gone: 1` has no text, quote or reactions. `by` is `''` when the writer is blocked (either way) or deleted their account.

`Event` (activity) = `{n, at, y, by, c?, note?}` with `y`: `asked` (wants to be friends), `friend` (now friends), `shared` (shared a book with you), `joined`, `note`, `line`, `reply` (to you or in a thread you wrote in), `react`, `finished`.

## Server calls

All need a signed-in user, the same origin rules as `/api/sync`, and answer JSON. Errors are `{error: code}`.

- `POST /api/together` `{have: {circleId: rev}, log: n}` → `{now, me: Me, friends: [Person], asks: {in: [Person], out: [Person]}, blocked: [Person], circles: [Circle] (also those with my state `asked`), notes: [Note] (rev above `have`, only circles I am in; at most 1,000 or about 2 MB, lowest `rev` first), more: bool (ask again for the rest), log: [Event] (newest 60), seen: n, server: {invites: bool}}` (`invites`: an invite link also lets a new person sign up, that is `SIGNUPS` is `open` or `invited`). People who are not friends but are in a circle with me come inside that circle's members.
- `POST /api/together/do` `{ops: [Op]}` (1 to 50) → `{done: [{ok: 1, ...} | {error: code}]}`, in order, each op by itself. Every op can be sent twice without harm.
  - `{do: 'profile', name?, handle?, bio?, tint?, showPlace?}` → `{me}`; errors `handle` (not allowed), `taken`, `name`.
  - `{do: 'handle', handle}` → `{free: bool, ok: bool}`
  - `{do: 'pic', data: base64 JPEG up to 300 KB}`, `{do: 'pic', from: 'google'}`, `{do: 'pic', from: 'none'}` → `{me}`; the bytes must really be a JPEG.
  - `{do: 'find', q}` exact alias (with or without @) or exact Gloss ID → `{person, is: 'me'|'friend'|'asked'|'asks'|'none'}` or error `nobody`.
  - `{do: 'ask', id}` ask to be friends; when they asked first it accepts. `{do: 'answer', id, yes}`. `{do: 'unfriend', id}`. `{do: 'block', id}`, `{do: 'unblock', id}`.
  - `{do: 'invite', c?}` → `{code, until}`: a link for one circle or only for being friends. Works for 7 days and up to 10 people. `{do: 'uninvite', code}`.
  - `{do: 'join', code}` → befriends the inviter, and for a circle gives the state `asked` in it, `{c?, by: Person}`; errors `expired`, `full`.
  - `{do: 'share', book, t, a, d, lang, file, people: [id]}` → `{c}`. People must be friends. When I already have a circle of my own for this book, people are added to it. At most 12 members. `file` also applies to a circle that is already there. `{do: 'add', c, people}`, `{do: 'file', c, on}` and `{do: 'invite', c}` only by its owner (error `owner`), so that the owner's file and circle never reach people the owner did not choose.
  - `{do: 'accept', c, showPlace}`, `{do: 'decline', c}`, `{do: 'leave', c, notes: 'keep'|'drop'}` (the owner gets `owner` and uses `stop`), `{do: 'remove', c, id}` (owner only), `{do: 'stop', c}` (owner only, ends it for all).
  - `{do: 'place', c, s, o, f}`, `{do: 'hide', c, on}`, `{do: 'quiet', c, on}`.
  - `{do: 'note', c, id: uuid, y, s, a, z, text, pre, post, txt, up, at}` (a `reply` may leave out `s, a, z, text, pre, post`: it is stored with its root's `s, a, z`), `{do: 'edit', id, txt}`, `{do: 'drop', id}` (own, or the circle's owner), `{do: 'react', id, e, on}`.
  - `{do: 'seen', n}` the activity was read up to there. `{do: 'report', id? , note?, c?, why}` kept for the person who runs the server.
- `GET /api/pic/<personId>` the picture: only mine, a friend's, someone's who asked me or whom I asked, or someone's in a circle with me. `cache-control: private, max-age=86400`.
- `GET /api/together/book/<circleId>` the file of the book, from the circle's owner, when `file` is on and I am in it or asked.
- `GET /api/invite/<code>` without signing in → `{by: {name, handle, tint}, book: {t, a}|null}` or 404.

Limits: 200 friends, 50 waiting requests out, 100 circles, 5,000 notes in a circle, 20,000 and 20 MB for each account, 20 live invites, and 300 ops per minute for each account, of which 20 may be `find`, `handle` or `join` (error `slow`; other refusals are `full`, `none`, `friend`, or the name of the bad field). Removing a friend keeps circles. Blocking removes the friendship, takes both out of each other's small circles (the blocked person leaves the blocker's circles, the blocker leaves theirs) and hides each from the other. Deleting an account deletes the profile, picture, friendships, its circles, and everything it wrote.

Signing up: with `SIGNUPS=invited`, a Google account that has no library may make one only when it arrives with a working invite code (`/auth/google?invite=CODE`). `off` and `open` stay as they are, and `off` stays the default.

## Client

| File | What |
|---|---|
| `web/together.js` | The state, one timer, the queue that waits for a connection, pictures, who a person is. No screens |
| `web/people.js` `people.css` | My profile, another person's profile, adding friends |
| `web/shared.js` `shared.css` | The Friends tab, sharing a book, one shared book, invitations, activity |
| `web/margin.js` `margin.css` | Markers in the margin, shared lines, comment threads, writing a comment |
| `web/along.js` `along.css` | Where everyone is while reading, going to a person, reading along |

`together.js` exports:

```js
export const T = {on, ready, offline, me, friends: [], asks: {in: [], out: []}, blocked: [], circles: [], notes: new Map(), log: [], seen: 0, invites: false};
export function start({toast, books, native, add}); // add(circle, unpacked) puts a shared book in the library
//    // once. Loads what was saved on this device (kv 'tog:state', 'tog:queue')
export function who();                              // the account changed. Clears everything when it is another one or none
export function listen(f);                          // f() after any change. Returns the function that stops it
export const refresh = () => Promise;               // ask the server now
export const pace = 'live'|'fast'|'slow' => void;   // 2 s while reading along, 8 s in a shared book on screen, else 45 s; nothing while hidden or signed out
export async function act(op) → result;             // needs a connection. Throws Error with .code ('net' without one), then refreshes
export function queue(op);                          // saved first, shown at once, sent when it can be: note, edit, drop, react, place, hide, quiet, seen
export const SAY = {code: 'words'}, words = e => '…';
export const person = id => Person | null;          // me, friends, asks, members of any circle; null when unknown
export const face = (person, cls = '') => html;     // <span class="fc t3 cls" data-pic="…" aria-hidden="true">AB</span>, picture filled in later
export const faces = (people, max = 3) => html;     // overlapping, then +2
export const circlesOf = bookId => [Circle], circleOf = bookId => Circle | null;   // joined ones; the one used last first
export const pick = circleId => void;               // the circle to use for its book, when there are several
export const others = circle => [Member];           // joined members without me
export const roots = (circleId, s?) => [Note];      // notes and lines not gone (or gone with replies), in book order
export const replies = noteId => [Note], unreadIn = circleId => n, unread = () => n; // unread events that are not quiet
export const isNew = note => bool, sawThread = id => void;
export const furthest = book => {s, o};             // the furthest place read, kept on the device per book ('tog:far:<id>')
export const ahead = (book, note) => bool, reveal = id => void, revealed = id => bool;
export const moved = (book, pos, f, end) => void; // end: last character on the page.
                                                           // call on every page turn. Keeps the furthest place; sends the place at most every 1.5 s
export const copy = circle => Promise;              // download the shared file and put it in my library
export const when = t => '5 min ago';
```

Every UI module exports `setup(X)` and returns `{KINDS, A, FORMS, CH, NAMES, EXP, ...own}`; `X` is made in `app.js` (see "Reading together" there).
