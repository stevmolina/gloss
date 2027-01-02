// What a Mac window adds around the reader: its buttons in the top bar, the menu bar, links that leave the app,
// and saving a file where the person wants it. Only the Mac build calls any of it.
import {invoke} from './mac-core.js';

// A save panel, where an iPhone shows its share sheet. Resolves to the name it was saved as, or '' when closed.
export async function saveFile(blob, name) {
  const data = await new Promise((done, fail) => { const r = new FileReader(); r.onload = () => done(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = () => fail(r.error); r.readAsDataURL(blob); });
  const r = await invoke('Gloss', 'save', {data, name});
  return r.saved ? r.name : '';
}
const browse = url => invoke('Gloss', 'browse', {url}).catch(e => console.warn(e));

export function setup({$, menu, flush}) {
  const root = document.documentElement;
  root.classList.add('mac');
  window.__glossFullscreen = on => root.classList.toggle('full', on);
  invoke('Shell', 'fullscreen').then(r => window.__glossFullscreen(r.on)).catch(() => {});

  // The window has no title bar of its own: the empty parts of the top move it, and a double click zooms it.
  addEventListener('mousedown', e => {
    if (e.button || e.ctrlKey || e.clientY > (document.querySelector('#tabs:not([hidden])') ? 72 : 52)) return;
    if (e.target.closest('button,a,input,textarea,select,label,canvas,summary,[data-a],[role=button],[role=slider],#toast')) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    invoke('Shell', e.detail === 2 ? 'zoom' : 'drag').catch(() => {});
  }, true);

  window.__glossMenu = what => {
    if (what === 'help' || what === 'privacy') return menu[what]().then(browse);
    menu[what]();
  };
  window.__glossFlush = () => flush().catch(e => console.warn(e));
  window.__glossQuit = async () => { await window.__glossFlush(); await invoke('Shell', 'quit'); };

  // Links to the web open in the browser.
  window.open = url => { if (/^(https?|mailto):/i.test(url)) browse(String(url)); return null; };
  addEventListener('click', e => {
    const a = e.target.closest?.('a[target=_blank]');
    if (a && /^(https?|mailto):/i.test(a.href)) { e.preventDefault(); browse(a.href); }
  });

  // A key the page used must not also reach the window: it would beep, and Esc would leave full screen.
  addEventListener('keydown', e => {
    if (e.metaKey && e.key === '+') { e.preventDefault(); menu.larger(); return; }
    if (e.metaKey || e.ctrlKey || e.target.closest?.('input,textarea,select')) return;
    if (/^(Arrow(Left|Right|Up|Down)|Page(Up|Down)|Escape)$/.test(e.key)) e.preventDefault();
  });
}
