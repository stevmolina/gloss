// Reading comfort: the light that follows the system, the time left in a chapter, the slider for the whole book, page margins
// and the device’s dictionary.
// Everything chosen here is for this device only and never syncs: older apps refuse values they do not know, and light depends on the device.
// No imports, so the arithmetic can be tested without a browser. Everything else is handed in by setup().

const KEY = 'gloss-comfort';
const DARK = /^(dusk|night)$/;
export const isDark = theme => DARK.test(theme);

// ---------- light and dark ----------
// The theme Auto shows: the last one of that light chosen here, else the look's first (light) or last (dark).
export function partner(themes, dark, last) {
  const want = last?.[dark ? 'dark' : 'light'];
  if (themes.includes(want) && isDark(want) === dark) return want;
  return dark ? themes.at(-1) : themes[0];
}

// ---------- time left ----------
// Characters a minute, learned from the pages turned. A page seen for a moment or left lying open says nothing, nor does one with hardly any text.
export function addTurn(list, chars, ms) {
  if (!(chars >= 100) || !(ms >= 3000 && ms <= 180000)) return list;
  return [...list, Math.round(chars / (ms / 60000))].slice(-40);
}
// The mean of the middle half, once there are eight.
export function pace(list) {
  const l = Array.isArray(list) ? list.filter(n => Number.isFinite(n) && n > 0).sort((a, b) => a - b) : [];
  if (l.length < 8) return 0;
  const cut = Math.floor(l.length / 4), mid = l.slice(cut, l.length - cut);
  return Math.min(3000, Math.max(150, Math.round(mid.reduce((a, n) => a + n, 0) / mid.length)));
}
export const minutesLeft = (chars, cpm) => Math.max(1, Math.round(chars / cpm));
export const timeText = min => min <= 1 ? 'About a minute left' : `${min} min left`;
// Some languages read very differently, so each has its own pace.
export const language = lang => String(lang || 'en').split(/[-_]/)[0].toLowerCase() || 'en';

// ---------- the whole book ----------
// The place at `f` (0 to 1) of the way through sections of these lengths.
export function spot(lens, f) {
  let t = Math.min(1, Math.max(0, f)) * lens.reduce((a, n) => a + n, 0), s = 0;
  while (s < lens.length - 1 && t >= lens[s]) t -= lens[s++];
  return {s, o: Math.max(0, Math.min(Math.floor(t), lens[s] - 1))};
}
// Where chapters start. So many that they would run together are not shown.
export function ticks(places) {
  const l = [...new Set(places)].filter(f => f > .004 && f < .996);
  return l.length > 30 ? [] : l;
}

// ---------- margins ----------
// `normal` is what the window asks for by itself, `page` the width of one page. Never under 14px, and wide leaves a line of 240px.
export function margin(normal, k, page) {
  if (k !== 0 && k !== 2) return normal;
  const m = k ? Math.max(normal, Math.min(Math.round(normal * 1.6), Math.floor((page - 240) / 2))) : Math.round(normal * .55);
  return Math.max(14, m);
}

// ---------- the dictionary ----------
// The word without the marks around it or a closing ’s.
export const headword = w => String(w || '').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').replace(/[’']s$/i, '');

export function setup({S, $, dev, esc, chev, toast, native, looks, blocked, relayout, repaint, quote, B, frac, chapIx, seen: onScreen, pageOf, jump, moveTo, turn, controls}) {
  let state = {};
  try { state = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} };
  const system = matchMedia('(prefers-color-scheme: dark)');
  const themes = look => (looks[look] || looks.clear).t.map(t => t[0]);
  const theme = (look, stored) => state.auto ? partner(themes(look), system.matches, state.last?.[look]) : stored;
  const note = (look, t) => {
    if (!themes(look).includes(t)) return;
    (state.last ??= {})[look] = {...state.last[look], [isDark(t) ? 'dark' : 'light']: t};
  };

  // The page on screen: when it came, and the pace as it was then, so the figure only changes at a turn.
  let seen = null;
  function page(key, lang) {
    if (seen?.key !== key) seen = {key, lang: language(lang), at: Date.now(), cpm: pace(state.pace?.[language(lang)]), spoilt: blocked()};
    return seen;
  }
  const spoil = () => { if (seen) seen.spoilt = true; };
  document.addEventListener('visibilitychange', () => { if (document.hidden) spoil(); });

  // ---------- the slider ----------
  const bar = $('#scrub');
  let aimed = null, drawn = '';
  bar.setAttribute('aria-label', 'Place in the book');
  bar.setAttribute('aria-valuemin', 0);
  bar.setAttribute('aria-valuemax', 100);
  bar.innerHTML = '<i></i><span class="ticks" aria-hidden="true"></span><b></b><p class="sl" aria-hidden="true" hidden></p>';
  const chapter = (b, p) => b.toc[chapIx(b, p.s, p.o)]?.t || (b.toc.length ? 'Start of the book' : b.t);
  const thumb = f => { $('i', bar).style.width = $('b', bar).style.left = f * 100 + '%'; };
  function slider() {
    const b = B();
    if (!b || aimed) return;
    const here = {s: S.s, o: S.anchor}, f = frac(b, here), pct = Math.round(f * 100);
    thumb(f);
    bar.setAttribute('aria-valuenow', pct);
    bar.setAttribute('aria-valuetext', `${chapter(b, here)}, ${pct}%`);
    const key = `${b.id}:${b.toc.length}:${b.lens.length}`;
    if (key !== drawn) { drawn = key; $('.ticks', bar).innerHTML = ticks(b.toc.map(c => frac(b, c))).map(t => `<u style="left:${t * 100}%"></u>`).join(''); }
  }
  // While the finger is down only the thumb and the words move. Nothing is drawn from the book until it lets go.
  function aim(x) {
    const b = B(), r = bar.getBoundingClientRect(), f = Math.min(1, Math.max(0, (x - r.left) / r.width));
    aimed = spot(b.lens, f);
    thumb(f);
    const label = $('.sl', bar);
    label.hidden = false;
    label.innerHTML = `<b>${esc(chapter(b, aimed))}</b><span>${Math.round(frac(b, aimed) * 100)}%</span>`;
  }
  async function release(cancelled) {
    const to = aimed, b = B();
    aimed = null;
    $('.sl', bar).hidden = true;
    if (to && !cancelled && !(to.s === S.s && onScreen(pageOf(to.o)))) {
      // Looking ahead stays looking ahead. Otherwise the place moves, with the way back on offer.
      // The controls close, so that offer sits in the margin and covers no words.
      if (S.ret) { await jump({b: b.id, ...to}); controls(false); } else if (await moveTo(to.s, to.o)) controls(false);
    }
    slider();
  }
  // Arrows, which is also how VoiceOver moves a slider, turn one page and leave the controls up.
  bar.addEventListener('keydown', e => {
    const d = {ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1}[e.key];
    if (!d || e.metaKey || e.ctrlKey || e.altKey) return;
    e.preventDefault();
    e.stopPropagation();
    turn(d);
  });

  const margins = () => state.margins === 0 || state.margins === 2 ? state.margins : 1;

  // Apple's own dictionary, where the device has it. The row joins a word's answer whenever that is drawn.
  let dictionary = native?.canDefine?.() ? native : null;
  const sheet = $('#sheet'), body = $('#body');
  function wordShown() {
    if (S.kind === 'term') return S.arg?.w;
    const w = S.kind === 'pass' && S.lens && S.lens !== 'highlight' && S.tapw;
    return w && S.sel?.[0] === w[0] && S.sel[1] === w[1] && w[1] - w[0] <= 24 ? quote() : '';
  }
  function row() {
    if (!dictionary || $('.cdict', body)) return;
    const w = headword(wordShown());
    if (w) body.insertAdjacentHTML('beforeend', `<button class="li go cdict" data-a="dict" data-w="${esc(w)}"><span><b>Dictionary</b></span><i>${chev}</i></button>`);
  }
  if (sheet) new MutationObserver(row).observe(body, {childList: true});

  return {
    set dictionary(d) { dictionary = d; },
    A: {
      margins(e) { state.margins = +e.dataset.n; save(); relayout(); repaint(); },
      dict(e) { dictionary.define(e.dataset.w).catch(() => toast('The dictionary didn’t open.')); }
    },
    margin: (normal, page) => margin(normal, margins(), page),
    marginRow: () => `<p class="lbl over">Margins</p><div class="seg">${['Narrow', 'Normal', 'Wide'].map((n, i) => `<button data-a="margins" data-n="${i}" aria-pressed="${margins() === i}">${n}</button>`).join('')}</div>`,
    slider, aim, release,
    spoil,
    // The reader turned on from the page `key`. `chars` counts what was on it.
    turned(key, chars) {
      if (seen?.key !== key || seen.spoilt || blocked()) return;
      seen.spoilt = true; // One page, one count.
      (state.pace ??= {})[seen.lang] = addTurn(state.pace[seen.lang] || [], chars(), Date.now() - seen.at);
      save();
    },
    // The right side of the footer. `short` is for when the middle of it is taken.
    left({key, lang, pages, chars, short, end}) {
      const {cpm} = page(key, lang);
      if (pages <= 0) return `<span>${end || short ? 'Last page' : 'Last page of this chapter'}</span>`;
      const tail = short ? '' : ' in this chapter', count = `${pages} page${pages > 1 ? 's' : ''} left${tail}`;
      if (!cpm) return `<span>${count}</span>`;
      const text = state.units === 'pages' ? count : timeText(minutesLeft(chars, cpm)) + tail;
      return `<button class="ftime" data-a="units" aria-label="${text}. Show ${state.units === 'pages' ? 'minutes' : 'pages'}">${text}</button>`;
    },
    units() { state.units = state.units === 'pages' ? 'min' : 'pages'; save(); },
    get auto() { return !!state.auto; },
    theme,
    // Before the library is read, so a dark screen never starts white.
    early() {
      if (!looks[state.look]) return;
      const t = theme(state.look, state.shown), colours = looks[state.look].t.find(x => x[0] === t);
      if (!colours) return;
      dev.dataset.look = state.look;
      dev.dataset.theme = t;
      document.documentElement.style.background = colours[2];
    },
    // A library with no settings saved yet follows the system. Anyone who has them keeps what they see.
    start(saved) { if (state.auto === undefined) { state.auto = !saved; save(); } },
    choose(look, t) { state.auto = false; note(look, t); save(); },
    follow(look, shown) { note(look, shown); state.auto = true; save(); },
    painted(look, shown) { state.look = look; state.shown = shown; save(); },
    // The system went light or dark, maybe while the app was in the background.
    watch(change) {
      system.addEventListener('change', () => state.auto && change());
      document.addEventListener('visibilitychange', () => { if (!document.hidden && state.auto) change(); });
    }
  };
}
