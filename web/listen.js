// Reading aloud in the iPhone app. The phone does the reading (ios/App/App/Listening.swift), because this page can be
// suspended soon after the screen locks. The page hands over the sentences from here on, adds the ready audio while it is
// awake, and follows along. A sentence without audio is spoken with the phone's own voice, so reading never goes quiet.
import {narrationBuffer} from './narration.js';
import {split} from './text.js';

const AHEAD = 60000, LOW = 30000, CLIPS = 3, CHUNK = 500, BEFORE = 5, KEY = 'gloss-listen';
const pause = ms => new Promise(r => setTimeout(r, ms));
export const sentencesOf = (text, lang) => {
  let a = 0;
  return text.split('\n').flatMap(line => {
    const at = a;
    a += line.length + 1;
    return line.trim() ? split(line, at, lang).map(([from, z]) => ({a: from, z})) : [];
  });
};
// The sound as the phone takes it: 16 bit mono at 24 kHz, in base64.
export function encode(samples) {
  const bytes = new Uint8Array(samples.length * 2), view = new DataView(bytes.buffer);
  for (let i = 0; i < samples.length; i++) view.setInt16(i * 2, Math.max(-32768, Math.min(32767, Math.round(samples[i] * 32768))), true);
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
}
async function picture(html) {
  try {
    const t = document.createElement('template');
    t.innerHTML = html;
    let src = t.content.querySelector('img')?.getAttribute('src');
    if (!src) {
      const svg = t.content.querySelector('svg');
      svg.setAttribute('width', 400);
      svg.setAttribute('height', 600);
      src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg));
    }
    const image = new Image();
    image.src = src;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = 400;
    canvas.height = Math.round(400 * image.naturalHeight / image.naturalWidth) || 600;
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', .8).split(',')[1];
  } catch { return ''; }
}

export function listening(plugin, app) {
  const {S} = app;
  // The queue the phone holds now. An item's id is its place in `items`.
  // `held` says the phone has a queue, also while a new one is being made here.
  let q = null, held = false, voices = [], latest = null, showing = false, context;
  const call = (name, value) => plugin[name](value).catch(e => console.warn(e));
  const timerCode = choice => choice === 'end' ? -1 : choice;
  const clipped = () => !S.voice || S.voice === 'kokoro';
  const loadVoices = () => plugin.voices().then(r => { voices = r.voices.map(v => ({voiceURI: v.id, name: v.name, lang: v.lang})); }, () => {});

  function drop() {
    q?.abort.abort();
    q = null;
  }
  // Adds sentences until `goal` characters are ahead of the one being read.
  async function fill(mine, goal) {
    const b = mine.b, added = [];
    const ahead = () => (mine.items.at(-1)?.total || 0) - (mine.items[mine.current]?.total || 0);
    while (mine.section < b.lens.length && ahead() < goal) {
      const n = mine.section;
      let text = mine.texts.get(n);
      if (text === undefined && b.lens[n] >= 3) {
        text = (await app.sec(b.id, n))?.text;
        if (q !== mine || text === undefined) break;
        mine.texts.set(n, text);
      }
      const list = text === undefined ? [] : sentencesOf(text, b.lang);
      let k = mine.sentence;
      for (; k < list.length && ahead() < goal; k++) {
        const {a, z} = list[k];
        const item = {id: mine.items.length, s: n, a, z, c: app.chapIx(b, n, a), text: text.slice(a, z), lang: b.lang || 'en', total: (mine.items.at(-1)?.total || 0) + z - a};
        mine.items.push(item);
        added.push(item);
      }
      if (k < list.length) { mine.sentence = k; break; }
      mine.section++;
      mine.sentence = 0;
    }
    return added;
  }
  // The audio for the next run of sentences, the same runs the browser asks for, so what is saved is used again.
  async function clip(mine) {
    const i = mine.next, first = mine.items[i];
    let j = i;
    while (mine.items[j + 1]?.s === first.s && mine.items[j + 1].c === first.c && mine.items[j + 1].z - first.a <= CHUNK) j++;
    mine.next = j + 1;
    mine.clips.push(j);
    if (first.z - first.a > CHUNK) return null;
    const text = mine.texts.get(first.s), Audio = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    // Only holds the samples. A playing context would take the phone's sound from the reader.
    context ||= new Audio(1, 1, 24000);
    const buffer = await narrationBuffer(context, {
      book: mine.b.id, mode: mine.voice === 'kokoro' ? 'kokoro' : 'auto', cloud: app.cloud(),
      text: text.slice(first.a, mine.items[j].z), lang: first.lang, title: mine.b.t.slice(0, 160),
      before: text.slice(Math.max(0, first.a - 320), first.a)
    }, mine.abort.signal);
    return buffer && {first: i, last: j, pcm: encode(buffer.getChannelData(0))};
  }
  // Keeps a few runs of audio and enough sentences ahead, for as long as the page is awake.
  async function more(mine) {
    if (mine.busy || !mine.started) return;
    mine.busy = true;
    try {
      if ((mine.items.at(-1)?.total || 0) - (mine.items[mine.current]?.total || 0) < LOW) {
        const items = await fill(mine, AHEAD);
        if (q === mine && items.length) await call('add', {session: mine.id, items});
      }
      while (q === mine && clipped()) {
        if (mine.next < mine.current) mine.next = mine.current;
        if (mine.clips.filter(j => j >= mine.current).length >= CLIPS || !mine.items[mine.next]) break;
        const sound = await clip(mine);
        if (sound && q === mine) await call('clip', {session: mine.id, ...sound});
      }
    } finally { mine.busy = false; }
  }
  // `again` is a new queue in the middle of listening: the phone's timer goes on as it was.
  async function start(again) {
    // The old voice does not read on while the new queue is made.
    if (held) call('pause');
    drop();
    const b = app.book(), play = S.play, at = app.sentence();
    if (!b || !play) return;
    const mine = q = {id: Math.random().toString(36).slice(2), b, voice: S.voice, rate: S.rate, abort: new AbortController(), items: [], texts: new Map(), section: S.s, sentence: Math.max(0, play.i - BEFORE), current: 0, next: 0, clips: [], started: false, busy: false};
    mine.texts.set(S.s, app.text());
    keep();
    // A few sentences from before come too, so Back works from the first moment.
    await fill(mine, CHUNK * BEFORE);
    const found = mine.items.findIndex(x => x.s > S.s || x.s === S.s && at && x.a >= at.a);
    mine.current = Math.max(0, found);
    await fill(mine, AHEAD);
    if (q !== mine) return;
    if (found < 0) { drop(); app.on(false); return; }
    mine.next = mine.current;
    const slow = setTimeout(() => q === mine && app.toast('Preparing narration…'), 1400);
    // The first audio is waited for, so reading does not start in one voice and change. Not for long: the phone has its own.
    const first = clipped() ? clip(mine) : Promise.resolve(null);
    const [sound, cover] = await Promise.all([Promise.race([first, pause(8000)]), picture(app.cover(b))]);
    clearTimeout(slow);
    if (q !== mine) return;
    mine.started = held = true;
    await call('start', {session: mine.id, book: b.id, title: b.t, author: b.a || '', cover, chapters: b.toc.map(c => c.t), items: mine.items, index: mine.current, rate: mine.rate, voice: mine.voice, clips: sound ? [sound] : [], ...(again ? {} : {timer: timerCode(app.timer())})});
    // Audio that was too slow for the start still counts.
    if (sound === undefined) first.then(late => late && q === mine && call('clip', {session: mine.id, ...late}));
    more(mine);
  }

  // Where this page last saved the place while listening. If the book is still there, nothing else has moved it.
  function keep() {
    const b = app.book();
    try {
      if (!b?.pos || S.ret) localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, JSON.stringify({book: b.id, s: b.pos.s, o: b.pos.o}));
    } catch {}
  }
  async function show(e, book) {
    latest = e;
    if (showing) return;
    showing = true;
    try {
      while (latest) {
        const x = latest;
        latest = null;
        if (S.play && S.book === book) { await app.at(x.s, x.a); keep(); }
      }
    } finally { showing = false; }
  }
  function heard(e) {
    const mine = q;
    if (!mine || e.session !== mine.id) return;
    if (e.type === 'word') { if (!document.hidden) app.word(e.s, e.a + e.from, e.length); return; }
    if (e.timer) app.told({choice: e.timer.minutes < 0 ? 'end' : e.timer.minutes, left: e.timer.left});
    if (e.id != null) mine.current = e.id;
    app.on(e.state === 'playing');
    // The end of what was handed over. Playing again starts from the sentence on screen.
    if (e.state === 'ended') { held = false; drop(); }
    if (!document.hidden && e.s != null) show(e, mine.b.id);
    if (q === mine) more(mine);
  }

  plugin.addListener('listen', heard);
  loadVoices();
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden) return;
    loadVoices();
    const mine = q;
    if (!mine?.started) return;
    const now = await plugin.state().catch(() => null);
    if (!now || q !== mine) return;
    if (now.session !== mine.id) { held = false; drop(); app.on(false); } else heard(now);
  });
  // The page goes when another account takes over. The reading goes with it.
  addEventListener('pagehide', () => { drop(); held = false; call('stop'); });

  return {
    voices: () => voices,
    play() {
      if (!q) return start();
      // Still on its way: it starts by itself.
      if (!q.started) return;
      if (q.voice !== S.voice) return start(true);
      if (q.rate !== S.rate) call('tune', {rate: q.rate = S.rate});
      call('play');
      more(q);
    },
    pause() {
      if (!q) return;
      if (!q.started) drop(); else call('pause');
    },
    stop() {
      drop();
      if (!held) return;
      held = false;
      call('stop');
    },
    back() {
      if (q?.started) call('back');
    },
    timer(choice) { if (q?.started) call('timer', {minutes: timerCode(choice)}); },
    // At the next start: the place the phone reached after this page was gone, and reading that is still going.
    async boot() {
      const now = await plugin.state().catch(() => null), place = await plugin.place().catch(() => null);
      let saved = null;
      try { saved = JSON.parse(localStorage.getItem(KEY)); localStorage.removeItem(KEY); } catch {}
      const b = app.books()[place?.book], p = b?.pos;
      // Only forward, only in that book, and only if the place was not moved since.
      if (p && saved?.book === b.id && saved.s === p.s && saved.o === p.o && place.s < b.lens.length && (place.s > p.s || place.s === p.s && place.a > p.o)) await app.moved(b, {s: place.s, o: place.a}, place.at);
      if (now?.state !== 'playing' && now?.state !== 'paused') return;
      held = true;
      const there = app.books()[now.book];
      if (now.state === 'playing' && there && !there.away && !S.play && await app.reopen(now.book, now.s, now.a)) {
        if (now.timer) app.told({choice: now.timer.minutes < 0 ? 'end' : now.timer.minutes, left: now.timer.left});
        await start(true);
      } else if (!S.play) this.stop();
    }
  };
}
