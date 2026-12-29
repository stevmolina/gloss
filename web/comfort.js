// Reading comfort: the light that follows the system.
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

export function setup({dev, looks}) {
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

  return {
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
