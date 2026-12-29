// Reading comfort: the light that follows the system, and the time left in a chapter.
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
// Characters a minute, learned from pages he turned. A page seen for a moment or left lying open says nothing, nor does one with hardly any text.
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

export function setup({dev, looks, blocked}) {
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

  return {
    spoil,
    // He turned on from the page `key`. `chars` counts what was on it.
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
