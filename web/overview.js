// A spoken overview of the chapter, or of the book so far: written once, kept like the other answers, and listened to with the words to follow.
// Nothing is written without a tap, and a saved one plays again without asking for anything.
import * as db from './store.js';
import {esc} from './covers.js';
import {call, K, AiError} from './ai.js';
import {Who} from './where.js';
import {unlockNarration, narrationBuffer} from './narration.js';
import {before, chapters, chapterAt, chapterText} from './guide.js';
import {fold, openTo, shut} from './levels.js';
import {okTalk, readTalk, script} from './talk.js';

export function setup({S, $, $$, B, books, chev, body, open: show, put, grow, toast, wait, fail, locked, place, passed, pageOf, answerLang, putAns, quiet, room, calm}) {
  const lang = () => S.mine ? S.lang : 'en';
  const synth = window.speechSynthesis;
  let V = null; // the sheet on screen
  let P = null; // what is being listened to
  let lock = null, hands = 0; // `hands`: when the reader last scrolled by themselves
  const making = new Map();
  const shown = v => v === V && S.kind === 'overview' && v.el.isConnected;

  // ---------- what the overview is written from ----------
  const reader = id => async s => (await db.sec(id, s))?.text || '';

  // One chapter. What has been read and what is ahead go separately, so the answer can be careful with the second.
  async function chapterMaterial(b, c, at) {
    const done = passed(b, c, at), begun = !!at && before(c, at) < 0, get = reader(b.id);
    const read = done ? c : begun ? {...c, end: at} : null, ahead = done ? null : begun ? {...c, s: at.s, o: at.o} : c;
    const text = async (part, most) => part ? (await chapterText(part, get, most)).text : '';
    const p = {scope: 'chapter', chapter: c.t, read: await text(read, 50000), ahead: await text(ahead, 20000)};
    if (!p.read && !p.ahead) throw new AiError('odd');
    return {p, done: done ? 1 : 0};
  }

  const finished = (b, at) => chapters(b).filter(c => passed(b, c, at));
  // Still on the first page of the first chapter: there is nothing to sum up yet.
  const fresh = (b, at) => { const c = chapters(b)[0]; return !finished(b, at).length && (!c || S.s < c.s || S.s === c.s && S.page <= pageOf(c.o)); };

  // The book so far: notes on the finished chapters and the current one up to the reading place. Nothing from further on, not even titles.
  async function bookMaterial(b, at) {
    const get = reader(b.id);
    if (fresh(b, at)) {
      let opening = '';
      for (const x of await db.secsOf(b.id, Math.min(5, b.lens.length))) if ((opening += x.text).length > 9000) break;
      return {p: {scope: 'start', desc: b.d, opening: opening.slice(0, 9000)}, done: -1};
    }
    const done = finished(b, at), here = at && chapterAt(b, at), now = here && !done.includes(here) && before(here, at) < 0 ? here : null;
    const read = s => at && (s < at.s || s === at.s && at.o >= b.lens[s]), used = new Set(), notes = [];
    for (const c of done) {
      const sums = [];
      for (let s = c.s; s <= c.end.s; s++) if (b.sums?.[s] && read(s) && !used.has(s)) { used.add(s); sums.push(b.sums[s]); }
      // A finished chapter without a note gives a little of its own text instead.
      notes.push({title: c.t, note: sums.join(' ') || (await chapterText(c, get, 700)).text});
    }
    const text = now ? (await chapterText({...now, end: at}, get, 30000)).text : '';
    return {p: {scope: 'book', desc: b.d, notes, chapter: now?.t || '', read: text}, done: done.length};
  }

  // Goes on when the sheet is closed, and the answer is there the next time.
  function make({key, b, c}) {
    if (!making.has(key)) making.set(key, (async () => {
      const at = place(b), l = lang(), m = c ? await chapterMaterial(b, c, at) : await bookMaterial(b, at);
      const talk = readTalk(await call('overview', {title: b.t, author: b.a, answerLang: answerLang(), ...m.p}), l);
      if (!talk) throw new AiError('odd');
      const row = {qa: [], ...talk, at, done: m.done, when: Date.now()};
      if (books()[b.id]) await putAns(key, row);
      return row;
    })().finally(() => making.delete(key)));
    return making.get(key);
  }

  // ---------- the sheet ----------
  const other = v => v.chapter ? `<button class="next" data-a="ovswitch">${v.c ? 'The book so far instead' : 'This chapter instead'}${chev}</button>` : '';
  const listenButton = '<div class="ovbar"><button class="btn" data-a="ovplay">Listen</button></div>';

  function promise(v) {
    const {b, c} = v, at = place(b);
    if (!c) return fresh(b, at) ? 'Hear what kind of book this is in about three minutes.' : 'Hear the book so far in about three minutes.';
    const midway = !passed(b, c, at) && !!at && before(c, at) < 0 && !(S.s === c.s && S.page <= pageOf(c.o));
    return `Hear what ${midway ? 'you have read of this chapter' : 'this chapter is about'} in about three minutes.`;
  }

  // Made a while ago: the reader finished the chapter since, or more than one chapter of the book.
  const stale = v => v.c ? passed(v.b, v.c, place(v.b)) > v.row.done : finished(v.b, place(v.b)).length - v.row.done > 1;

  const wantsWords = () => { try { const x = localStorage.getItem('ovwords'); if (x) return x === '1'; } catch {} return room(); };

  function words(text) {
    const paragraphs = [];
    script(text, lang()).sents.forEach((s, i) => (paragraphs[s.p] ||= []).push(`<span class="ovs" role="button" tabindex="0" data-a="ovjump" data-n="${i}">${esc(text.slice(s.a, s.z))}</span>`));
    const gap = /^(zh|ja)/.test(lang()) ? '' : ' ';
    return `<div class="ovw serif" lang="${lang()}" dir="auto">${paragraphs.filter(Boolean).map(p => `<p>${p.join(gap)}</p>`).join('')}</div>`;
  }

  function paint(v) {
    if (v.row) {
      (wantsWords() ? openTo : shut)('ov.words');
      const again = K.on && stale(v) ? `<button class="next" data-a="ovnew"><span>Make a new one<small>You have read further since this one.</small></span>${chev}</button>` : '';
      v.el.innerHTML = `<div class="gl"><p class="say">${esc(v.row.glance)}</p></div>${listenButton}<ul class="pts">${fold('ov.words', 'Follow the words', words(v.row.text))}</ul>${again}${other(v)}`;
      button(); mark();
    } else v.el.innerHTML = (K.on ? `<p class="say">${promise(v)}</p>${listenButton}` : locked()) + other(v);
    grow();
  }

  const problem = e => e.code === 'task' ? {code: 'task', message: 'This isn’t ready yet. Try again later.'} : e;

  // `play` is set when the reader tapped Listen here: it starts by itself once written, unless they have left.
  async function write(v, play) {
    v.el.innerHTML = wait('Writing your overview'); grow();
    try {
      const row = await make(v);
      if (!shown(v)) return;
      v.row = row; paint(v);
      if (play) start();
    } catch (e) {
      if (!shown(v)) return;
      if (v.row) { paint(v); toast(problem(e).message); } else { v.el.innerHTML = fail(problem(e), 'ovplay') + other(v); grow(); }
    }
  }

  async function overview(a = {}) {
    const b = B(), here = {s: S.s, o: S.anchor}, list = chapters(b);
    const chapter = chapterAt(b, here) || list.find(c => before(c, here) >= 0) || list.at(-1) || null, c = a.mode === 'book' ? null : chapter;
    end();
    put('', `<h3>${esc(c?.t || b.t)}</h3><div id="ov">${wait()}</div>`);
    const v = V = {b, c, chapter, key: `${b.id}/talk/${c ? c.k : 'book'}-${lang()}`, el: $('#ov'), row: null};
    v.el.addEventListener('click', tapped);
    v.el.addEventListener('keydown', e => { if (/^(Enter| )$/.test(e.key) && e.target.matches('.ovs')) { e.preventDefault(); e.target.click(); } });
    v.row = okTalk(await db.get('ans', v.key), lang());
    if (!shown(v)) return;
    making.has(v.key) ? write(v) : paint(v);
  }

  // The reader's choice about the words is remembered. The click itself is handled like every other line that opens.
  function tapped(e) {
    const b = e.target.closest('[data-id="ov.words"]');
    if (b) setTimeout(() => { const on = b.getAttribute('aria-expanded') === 'true'; try { localStorage.setItem('ovwords', on ? '1' : '0'); } catch {} hands = 0; if (on) follow(); }, 260);
  }

  // ---------- the words follow ----------
  function button() {
    const b = V && $('.ovbar .btn', V.el);
    if (b) b.textContent = P?.on ? 'Pause' : P?.begun ? 'Go on' : 'Listen';
  }
  function mark() {
    if (!V) return;
    $$('.ovs', V.el).forEach((e, i) => { const now = !!P?.begun && i === P.i; e.classList.toggle('now', now); now ? e.setAttribute('aria-current', 'true') : e.removeAttribute('aria-current'); });
  }
  // The sentence stays in view, but a reader who scrolls is left alone for a while.
  function follow() {
    const e = V && $('.ovs.now', V.el);
    if (!e?.getClientRects().length || Date.now() - hands < 4000) return;
    const r = e.getBoundingClientRect(), box = body.getBoundingClientRect(), top = $('.ovbar', V.el).getBoundingClientRect().height + box.top;
    if (r.top < top || r.bottom > box.bottom - 24) body.scrollBy({top: r.top - top - 24, behavior: calm ? 'auto' : 'smooth'});
  }
  for (const type of ['touchmove', 'wheel']) body.addEventListener(type, () => hands = Date.now(), {passive: true});
  function at(i) { if (P.i === i) return; P.i = i; mark(); follow(); }

  // ---------- listening ----------
  function load(v) {
    const text = v.row.text;
    return {title: v.c?.t || v.b.t, book: v.b.id, name: v.b.t.slice(0, 160), lang: lang(), text, ...script(text, lang()), i: 0, on: false, begun: false, run: 0, offset: null, clip: null, speaking: false, got: new Map(), abort: new AbortController()};
  }

  // The next piece is made ready while one plays, and a piece that was heard is kept for going back.
  function piece(p, k) {
    if (!p.got.has(k)) {
      const c = p.chunks[k], result = narrationBuffer(p.audio, {
        book: p.book, mode: S.voice === 'kokoro' ? 'kokoro' : 'auto', cloud: Who.user?.owner === true,
        text: p.text.slice(c.a, c.z), lang: p.lang, title: p.name, before: p.text.slice(Math.max(0, c.a - 320), c.a)
      }, p.abort.signal);
      p.got.set(k, result);
      result.then(buffer => { if (!buffer) p.got.delete(k); });
    }
    return p.got.get(k);
  }

  function silence(p) {
    cancelAnimationFrame(p.frame);
    if (p.clip) { const s = p.clip.source; p.clip = null; s.onended = null; s.stop(); s.disconnect(); }
    if (p.speaking) { p.speaking = false; synth.cancel(); }
  }

  async function sound() {
    const p = P, run = ++p.run, live = () => p === P && p.on && run === p.run;
    silence(p);
    const k = p.chunks.findIndex(c => p.i <= c.last), chunk = p.chunks[k];
    if (!p.audio) return speak(p, chunk, live);
    const slow = setTimeout(() => live() && toast('Preparing narration…'), 1400);
    const buffer = await piece(p, k);
    clearTimeout(slow);
    if (!live()) return;
    if (!buffer || p.audio.state !== 'running') return speak(p, chunk, live);
    // No word timings come with the sound, so a sentence's place in it is judged by its place in the text.
    const length = chunk.z - chunk.a, rate = S.rate, from = p.offset ?? (p.sents[p.i].a - chunk.a) / length * buffer.duration;
    p.offset = null;
    const source = p.audio.createBufferSource(), started = p.audio.currentTime - from / rate;
    source.buffer = buffer;
    source.playbackRate.value = rate;
    source.connect(p.audio.destination);
    p.clip = {source, started, rate, duration: buffer.duration};
    source.onended = () => { if (live()) { cancelAnimationFrame(p.frame); p.clip = null; source.disconnect(); onward(chunk.last + 1); } };
    source.start(0, Math.min(from, buffer.duration - .01));
    if (k + 1 < p.chunks.length) piece(p, k + 1);
    const tick = () => {
      if (!live()) return;
      const o = chunk.a + Math.min(1, (p.audio.currentTime - started) * rate / buffer.duration) * length;
      let i = p.i;
      while (i < chunk.last && p.sents[i + 1].a <= o) i++;
      at(i);
      p.frame = requestAnimationFrame(tick);
    };
    p.frame = requestAnimationFrame(tick);
  }

  function onward(i) {
    if (i >= P.sents.length) return done();
    at(i);
    sound();
  }

  // The device's own voice, one sentence at a time.
  function speak(p, chunk, live) {
    if (!synth) { pause(); return toast('This browser can’t read aloud.'); }
    const s = p.sents[p.i], u = new SpeechSynthesisUtterance(p.text.slice(s.a, s.z));
    const voices = synth.getVoices().filter(v => v.lang.startsWith(p.lang));
    const voice = voices.find(v => v.voiceURI === S.voice) || voices.find(v => /premium|enhanced|natural/i.test(v.name)) || voices[0];
    if (voice) u.voice = voice;
    u.lang = voice?.lang || p.lang;
    u.rate = S.rate;
    u.onend = () => {
      if (!live()) return;
      p.speaking = false;
      if (p.i >= chunk.last) return onward(p.i + 1);
      at(p.i + 1);
      speak(p, chunk, live);
    };
    u.onerror = e => { if (live() && !/cancel|interrupt/.test(e.error)) { pause(); toast('Reading aloud stopped. Tap Go on.'); } };
    p.offset = null;
    p.speaking = true;
    p.u = u; // Some browsers drop an utterance nobody holds on to, and never say it ended.
    synth.speak(u);
  }

  // These two have to be called inside the tap, or an iPhone stays silent once the words are ready.
  const unlock = () => !S.voice || S.voice === 'kokoro' ? unlockNarration() : null;
  const wakeDevice = () => { if (!synth || synth.speaking) return; const u = new SpeechSynthesisUtterance(' '); u.volume = 0; synth.speak(u); };

  function start() {
    quiet(); // The book's own listening and a spoken answer stop first.
    if (!V?.row) return;
    P ||= load(V);
    P.audio = unlock();
    P.on = P.begun = true;
    hands = 0;
    button(); mark(); follow(); session(P);
    navigator.wakeLock?.request('screen').then(l => P?.on && !lock ? lock = l : l.release()).catch(() => {});
    sound();
  }
  function rest() { lock?.release?.().catch?.(() => {}); lock = null; }
  function pause() {
    const p = P;
    if (!p?.on) return;
    if (p.clip) { const x = (p.audio.currentTime - p.clip.started) * p.clip.rate; p.offset = x < p.clip.duration ? x : null; }
    p.on = false; p.run++;
    silence(p);
    rest(); button();
    if (navigator.mediaSession) navigator.mediaSession.playbackState = 'paused';
  }
  function done() {
    P.on = P.begun = false; P.i = 0; P.offset = null;
    rest(); button(); mark(); session(null);
  }
  // The sheet is closed or changes: nothing may be heard after this.
  function end() {
    if (!P) return;
    pause();
    P.abort.abort();
    P = null;
    rest(); session(null); button(); mark();
  }

  // The lock screen knows the title and can pause.
  function session(p) {
    const m = navigator.mediaSession;
    if (!m) return;
    try {
      m.metadata = p ? new MediaMetadata({title: p.title, artist: p.name}) : null;
      m.setActionHandler('play', p ? start : null);
      m.setActionHandler('pause', p ? pause : null);
      m.playbackState = p ? 'playing' : 'none';
    } catch {}
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

  return {
    hush: end,
    KINDS: {overview},
    A: {
      overview: () => show('overview', 'half'),
      ovswitch: () => { S.arg = {mode: V.c ? 'book' : 'chapter'}; overview(S.arg); },
      ovplay() {
        if (P?.on) return pause();
        if (V.row) return start();
        quiet(); unlock(); wakeDevice(); write(V, true);
      },
      ovnew() { end(); quiet(); unlock(); wakeDevice(); write(V, true); },
      ovjump(e) {
        P ||= load(V);
        pause();
        P.i = +e.dataset.n; P.offset = null;
        start();
      }
    }
  };
}
