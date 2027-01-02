import {prepareOfflineVoice} from './local-speech.js';
import {unlockNarration, narrationBuffer} from './narration.js';
import {organize,practiceCards,clearFilters,onlyTag} from './focus.js';
import {network,graphHtml,searchGraph} from './graph.js'; import {setup as graphs, keyOf, switcher, bookColor} from './graphview.js'; import * as past from './past.js';
import {labelTask,drill,sourceHtml} from './drill.js';
import {today,schedule,valid,day} from './review.js';
import * as db from './store.js'; import {parseEpub, hashOf} from './epub.js'; import {isPdf, parsePdf} from './pdf.js'; import {cover, esc, measure, tintOf, darkTint, freeCover} from './covers.js'; import {draw, sketch, openBox, bind, tidy} from './viz.js'; import * as SCENE from './scene.js'; import {call, inLevels, K, AiError, paras, rank, toks, forget, recorder} from './ai.js'; import {Who, server} from './where.js'; import * as sync from './sync.js'; import {setup, words} from './me.js';
import * as meta from './meta.js'; import {setup as shelf} from './book.js'; import {setup as picker} from './shelf.js';
import {plan} from './plan.js'; import {setup as calls} from './live.js'; import {split} from './text.js'; import {levels, fold, readLevels, okLevels, fromText, fromLines, allText, toggle, reveal, reset, hold, state} from './levels.js';
import {proofOf, proven, saved, promptsOf, isPrompt, okPrompt} from './guide.js'; import {setup as learn} from './learn.js'; import * as notes from './notes.js'; import {setup as cards} from './card.js';
import {setup as finder} from './find.js'; import {setup as pictures} from './pictures.js';
import {setup as comfort, isDark} from './comfort.js';
const N = __APP__ ? await import('./native.js') : null; // Only inside the iPhone, iPad and Mac apps.
import {setup as macWindow} from './mac.js';
if (N) await plan.run('status').catch(() => {});
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const dev = $('#dev'), flow = $('#flow'), lift = $('#lift'), pager = $('#pager'), sheet = $('#sheet'), head = $('#head'), body = $('#body'), act = $('#act');
import {selected} from './selected.js';
import {sleeper} from './sleep.js';
import {listening} from './listen.js';
import * as TOG from './together.js'; import {setup as people} from './people.js'; import {setup as sharing} from './shared.js'; import {setup as margins} from './margin.js'; import {setup as along} from './along.js';
let PEOPLE, SHARED_, MARGIN, ALONG; // Set further down, once everything they need is there.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const I = (d, x = '') => `<svg viewBox="0 0 24 24" aria-hidden="true"${x}>${d.split('|').map(p => `<path d="${p}"/>`).join('')}</svg>`;
const IC = {live:'M4 10v4|M8 7v10|M12 4v16|M16 7v10|M20 10v4',explain:'M9 18h6|M10 21h4|M12 3a6.5 6.5 0 0 0-4 11.6c.7.6 1 1 1 1.9h6c0-.9.3-1.3 1-1.9A6.5 6.5 0 0 0 12 3z',highlight:'M4 20.5h16|M8.5 13.5l7-9.5 4 3-7 9.5-4.5 .5z',translate:'M5 8l6 6|M4 14l6-6 2-3|M2 5h12|M7 2h1|M22 22l-5-10-5 10|M14 18h6',visualize:'M4 19V9|M10 19V5|M16 19v-7|M21 19H3',connect:'M8.7 15.2l6.6-6.4|M6.2 14.2a3.2 3.2 0 1 0 .1 0z|M17.8 3.5a3.2 3.2 0 1 0 .1 0z',list:'M4 6h16|M4 12h16|M4 18h10',type:'M2.5 18L7.5 5l5 13|M4.2 14h6.6|M21 18v-7.5|M21 14.2a3.3 3.8 0 1 0 0 .1',listen:'M4 15v-3a8 8 0 0 1 16 0v3|M4 14.5h3v6H6a2 2 0 0 1-2-2z|M20 14.5h-3v6h1a2 2 0 0 0 2-2z',ask:'M4 5h16v11h-9l-4 4v-4H4z',mark:'M7 4h10v16l-5-4-5 4z',back:'M15 5l-7 7 7 7',fwd:'M9 5l7 7-7 7',rew:'M12 6l-6 6 6 6|M19 6l-6 6 6 6',play:'M8 5l11 7-11 7z',pause:'M8.5 5v14|M15.5 5v14',look:'M12 3.5a8.5 8.5 0 1 0 .1 0z|M12 3.5v17|M12 7.5h7|M12 12h8.5|M12 16.5h7',grow:'M14 4.5h5.500V10|M10 19.5H4.5V14|M19.5 4.5L13.5 10.5|M4.5 19.5l6-6',shrink:'M19.5 10H14V4.5|M4.5 14H10v5.5|M14 10l6-6|M10 14l-6 6',mic:'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z|M5.5 11a6.5 6.5 0 0 0 13 0|M12 17.5V21',up:'M12 19V5|M6 11l6-6 6 6',plus:'M12 5v14|M5 12h14',x:'M6.5 6.5l11 11|M17.5 6.5l-11 11',me:'M12 4a4 4 0 1 0 .1 0z|M4.500 20c.6-4 3.700-6 7.500-6s6.900 2 7.500 6',share:'M12 15V4|M8 7.500L12 3.500l4 4|M7 11H5v9.500h14V11h-2'};
const chev = I(IC.fwd);
const FACES = [['Literata',"'Literata Variable',Georgia,serif",1],['Garamond',"'EB Garamond Variable',Garamond,serif",1.12],['Hyperlegible',"'Atkinson Hyperlegible Next Variable',Verdana,sans-serif",.98],['Source Serif',"'Source Serif 4 Variable',Georgia,serif",1.04],['Geist',"'Geist Variable',-apple-system,sans-serif",.93]], LHS = [['Tight',1.42],['Book',1.56],['Loose',1.75]];
const LOOKS = {clear:{n:'Clear',d:'White and quiet',f:[3,1,2],t:[['paper','Light','#ffffff','#1d1d1f'],['night','Dark','#000000','#e8e8ed']],sh:['#ffffff','#1d1d1f'],mk:'#cfe2ff'},ink:{n:'Ink',d:'White page, black tools',f:[4,3,2],t:[['paper','Light','#ffffff','#0a0a0a'],['night','Dark','#000000','#e6e6e6']],sh:['#0a0a0a','#ffffff'],mk:'#0a0a0a'},slate:{n:'Slate',d:'Cool and organized',f:[0,3,2],t:[['paper','Light','#f5f6f7','#1a1d21'],['night','Dark','#121416','#d9dce0']],sh:['#ffffff','#1a1d21'],mk:'#bfe6d3'},harbour:{n:'Harbour',d:'Warm paper',f:[0,1,2],t:[['paper','Paper','#f1ebdb','#22303a'],['white','White','#fff','#1d2529'],['dusk','Dusk','#343a3d','#e6dfcd'],['night','Night','#0f1519','#cfc8b6']],sh:['#faf6ea','#22303a'],mk:'#f3cf63'}};
const LANGS = {en:'English',es:'Spanish',pt:'Portuguese',fr:'French',de:'German',it:'Italian',nl:'Dutch',pl:'Polish',sv:'Swedish',tr:'Turkish',ru:'Russian',uk:'Ukrainian',ar:'Arabic',hi:'Hindi',zh:'Chinese',ja:'Japanese',ko:'Korean'};
const SAMPLES = [{art:'time',f:'time-machine',t:'The Time Machine',a:'H. G. Wells',d:'A Victorian inventor travels to the year 802,701 and slowly works out what became of us. Short, strange and easy to love.'},{art:'med',f:'meditations',t:'Meditations',a:'Marcus Aurelius',d:'A Roman emperor’s private notes to himself on staying calm, being useful and not minding other people. The English is old, so this is a good one to ask about.'},{art:'frank',f:'frankenstein',t:'Frankenstein',a:'Mary Shelley',d:'A young scientist makes a living being and abandons it. Everything after is about who is to blame.'}];
const S = {view:'lib', look:'clear', theme:'paper', openIn:0, fs:19, face:0, lh:1, rate:1, pauseEnd:1, lang:'', mine:0, pics:-1, voice:'', book:null, s:0, page:0, pages:1, anchor:0, sel:null, lens:null, kind:null, snap:null, play:null, ret:null, kb:0, tall:0};
const SAVE = ['look','theme','openIn','fs','face','lh','rate','pauseEnd','lang','mine','pics','voice','voiceChosen']; const promptKeys = () => Object.keys(S).filter(isPrompt), pick = l => Object.fromEntries(l.map(k => [k, S[k]]));
const setRows = () => [['kv', 'set', pick(SAVE)], ['kv', 'prompts', pick(promptKeys())]]; // Prompts have a row of their own: an older version in another tab writes the first one again without them.
// These settings are the same on every device. Text size, voice and how answers open fit one screen, so they stay with it.
const SHARED = ['look','theme','face','lh','rate','pauseEnd','lang','mine','pics'], was = {}, noted = () => SHARED.forEach(k => was[k] = S[k]), saveSet = () => { const d = SHARED.filter(k => S[k] !== was[k]); noted(); return db.many([...setRows(), ...d.flatMap(k => sync.row('set', k))]); };
const L_ = () => LOOKS[S.look]; const COMFORT = comfort({S, $, dev, esc, chev, toast: t => toast(t), native: N, quote: () => quote(), looks: LOOKS, blocked: () => !!(S.kind || S.play || S.ret || document.hidden), B: () => B(), frac: (b, p) => frac(b, p), chapIx: (b, s, o) => chapIx(b, s, o), seen: p => seen(p), pageOf: o => pageOf(o), relayout: () => size(), repaint: () => repaint(), jump: to => jump(to), moveTo: (s, o) => FIND.to(s, o), turn: d => { next(d); chrome(true); }, controls: on => chrome(on)}); COMFORT.early(); let BOOKS = {}, KEPT = [], W = 393, H = 852;
// The window decides the layout, never the device. ROOM: space for more than a phone. WIDE: two pages, like an open book. P is the width of one page, Z how much larger its text is.
let ROOM = false, WIDE = false, P = 393, Z = 1;
const B = () => BOOKS[S.book], order = () => Object.values(BOOKS).filter(b => !b.away || Who.user).sort((a, b) => (b.opened || b.added) - (a.opened || a.added));
const pend = {}, moved = {}; const writeBook = b => { clearTimeout(pend[b.id]); delete pend[b.id]; const k = [...(moved[b.id] || [])]; delete moved[b.id]; return db.many([['books', b.id, b], ...sync.rows(k)]); };
// `k` and `id` name the part that changed, when it is one that goes to the other devices.
const saveBook = (b, k, id, more) => { if (k) { sync.note(k, id, more); (moved[b.id] ??= new Set()).add(k + '/' + id); } clearTimeout(pend[b.id]); pend[b.id] = setTimeout(() => writeBook(b), 250); }, flush = () => Promise.all(Object.values(BOOKS).filter(b => pend[b.id]).map(writeBook)); addEventListener('pagehide', flush);
const putAns = (k, v) => db.many([['ans', k, v], ...sync.row('ans', k)]), putKept = k => db.many([['kept', k.id, k], ...sync.row('kept', k.id)]);
const total = b => b.total ??= b.lens.reduce((a, x) => a + x, 0) || 1, frac = (b, p = b.pos) => p ? clamp((b.lens.slice(0, p.s).reduce((a, x) => a + x, 0) + p.o) / total(b), 0, 1) : 0;
const chapIx = (b, s, o) => { let r = -1; b.toc.forEach((c, i) => { if (c.s < s || c.s === s && c.o <= o + 2) r = i; }); return r; }, chap = (b, s, o) => b.toc[chapIx(b, s, o)]?.t || '';
const when = t => { const d = Math.floor((Date.now() - t) / 864e5); return d < 1 && new Date(t).getDate() === new Date().getDate() ? 'Today' : d < 2 ? 'Yesterday' : new Date(t).toLocaleDateString('en-GB', {day: 'numeric', month: 'long'}); };
let tt; function toast(t, act) { const e = $('#toast'); e.innerHTML = `<span>${esc(t)}</span>${act || ''}`; e.hidden = false; clearTimeout(tt); tt = setTimeout(() => e.hidden = true, act || t.length > 60 ? 7000 : 3600); }

/* ---------- drag helper: touch + mouse, one path ---------- */
let lastTouch = 0, dragged = 0;
// Speed comes from when the finger moved (timeStamp), not from when a busy page got to the event.
function drag(el, h) { let s = null; const pt = e => e.touches ? e.touches[0] || e.changedTouches[0] : e;
  const mv = e => { if (!s) return; const p = pt(e), n = e.timeStamp; if (n - s.t > 8) { s.vx = (p.clientX - s.lx) / (n - s.t); s.vy = (p.clientY - s.ly) / (n - s.t); s.lx = p.clientX; s.ly = p.clientY; s.t = n; } if (h.move(p.clientX - s.x, p.clientY - s.y, p, e) && e.cancelable) e.preventDefault(); };
  const up = e => { if (!s) return; const p = pt(e), q = s, dx = p.clientX - q.x, dy = p.clientY - q.y, old = e.timeStamp - q.t > 90; s = null; removeEventListener('mousemove', mv); removeEventListener('mouseup', up); if (Math.hypot(dx, dy) > 7) dragged = Date.now(); if (e.touches) lastTouch = Date.now(); h.end && h.end(dx, dy, old ? 0 : q.vx, old ? 0 : q.vy, p, e); };
  const dn = e => { if (e.button || (e.touches && e.touches.length > 1) || (!e.touches && (e.ctrlKey || Date.now() - lastTouch < 900))) return; // Control and click is the other button.
    const p = pt(e); s = {x: p.clientX, y: p.clientY, lx: p.clientX, ly: p.clientY, t: e.timeStamp, vx: 0, vy: 0}; if (h.start && h.start(p, e) === false) { s = null; return; } if (!e.touches) { addEventListener('mousemove', mv); addEventListener('mouseup', up); } };
  el.addEventListener('touchstart', dn, {passive: true}); el.addEventListener('touchmove', mv, {passive: false}); el.addEventListener('touchend', up); el.addEventListener('touchcancel', up); el.addEventListener('mousedown', dn); }
addEventListener('click', e => { if (Date.now() - dragged < 60 && e.detail) { e.stopPropagation(); e.preventDefault(); } }, true);

/* ---------- a section on the page: every place is a character offset ---------- */
let nodes = [], starts = [], text = '', blocks = [], sentC = null, urls = [];
const sents = () => sentC ??= blocks.flatMap((b, i) => split(b.t, b.a, B().lang).map(([a, z]) => ({a, z, p: i}))), sentAt = o => { const s = sents(); let r = 0; for (let i = 0; i < s.length; i++) if (s[i].a <= o) r = i; else break; return r; };
async function renderSec(n) {
  const b = B(), sc = await db.sec(b.id, n); if (!sc || S.book !== b.id) return false; if (S.play && !S.play.turning && n !== S.s) stop(); S.s = n; const old = urls; urls = []; flow.innerHTML = sc.html; flow.lang = b.lang; text = sc.text; S.ids = sc.ids;
  let prev = ''; for (const e of flow.children) { if (e.tagName === 'P' && !e.className && prev !== 'P') e.classList.add('first'); prev = e.tagName === 'P' && e.className ? 'x' : e.tagName; }
  const h = flow.firstElementChild; if (h && /^H/.test(h.tagName)) h.classList.add('ct');
  await Promise.all($$('img', flow).map(async im => { const bl = await db.get('imgs', b.id + '/' + im.dataset.src); if (!bl) { im.remove(); return; } const u = URL.createObjectURL(bl); urls.push(u); im.src = u; im.draggable = false; await im.decode().catch(() => {}); if (im.naturalWidth && im.naturalWidth < 60 && im.naturalHeight < 60) im.classList.add('gl'); })); old.forEach(u => URL.revokeObjectURL(u));
  nodes = []; starts = []; let o = 0; const w = document.createTreeWalker(flow, 4); while (w.nextNode()) { nodes.push(w.currentNode); starts.push(o); o += w.currentNode.data.length; }
  blocks = []; let a = 0; for (const t of text.split('\n')) { if (t.trim()) blocks.push({a, z: a + t.length, t}); a += t.length + 1; } sentC = null; paint(); await PICS.entered(b.id); return S.book === b.id && S.s === n;
}
const loc = o => { let a = 0, z = starts.length - 1; while (a < z) { const m = (a + z + 1) >> 1; starts[m] <= o ? a = m : z = m - 1; } return [nodes[a], Math.min(o - starts[a], nodes[a]?.data.length || 0)]; };
function rng(a, z) { const r = document.createRange(), [n, i] = loc(a), [m, j] = loc(Math.max(a, z - 1)); r.setStart(n, i); r.setEnd(m, Math.min(j + 1, m.data.length)); return r; }
// A picture between two paragraphs is not text: what runs past it is taken in parts.
const bits = (a, z) => { const c = PICS.cuts().filter(c => c > a && c < z); return [a, ...c].map((x, i) => [x, c[i] ?? z]); };
const rects = (a, z) => nodes.length ? bits(a, z).flatMap(r => [...rng(...r).getClientRects()]).filter(r => r.width > .5 && r.height > 2) : [];
const solid = o => { while (o < text.length - 1 && /\s/.test(text[o])) o++; return o; };
const rectAt = o => { o = solid(o); for (let k = 0; k < 8 && o + k < text.length; k++) { const r = rects(o + k, o + k + 1)[0]; if (r) return r; } return null; };
const colOf = r => Math.max(0, Math.floor((r.left - flow.getBoundingClientRect().left + 2) / P)), pageOf = o => { const r = rectAt(o); return r ? colOf(r) : 0; };
const firstOn = p => { let a = 0, z = Math.max(0, text.length - 1); while (a < z) { const m = (a + z) >> 1; pageOf(m) >= p ? z = m : a = m + 1; } return solid(a); };
// Safari's letter boxes overlap from line to line, so a line is where its middle is, half a line up and down.
function at(x, y) { const L = parseFloat(getComputedStyle(flow).lineHeight) || 24; for (const d of [0, -L / 3, L / 3]) { const o = hit(x, y + d, L); if (o >= 0) return o; } return -1; }
function hit(x, y, L) { let a = 0, z = text.length - 1, best = -1; if (z < 0) return -1; const f = flow.getBoundingClientRect().left, col = Math.floor((x - f) / P), line = r => { const m = (r.top + r.bottom) / 2, h = r.height > L * 1.3 ? r.height * .42 : L / 2; return y >= m + h ? -1 : y < m - h ? 1 : 0; }; while (a <= z) { const m = (a + z) >> 1, r = rectAt(m); if (!r) { z = m - 1; continue; } const c = colOf(r), v = line(r), before = c < col || c === col && (v < 0 || !v && r.left <= x); if (before) { best = m; a = m + 1; } else z = m - 1; }
  let o = -1, bd = 1e9; for (const c of [best, best + 1, best - 1]) { if (c < 0 || c >= text.length) continue; const r = rectAt(c); if (!r) continue; const d = Math.hypot(clamp(x, r.left, r.right) - x, (clamp(y, r.top, r.bottom) - y) * 2.5); if (d < bd) { bd = d; o = solid(c); } } return bd < 40 ? o : -1; }
const WCH = /[\p{L}\p{N}’'\-]/u, word = o => { let a = o, z = o; while (a > 0 && WCH.test(text[a - 1])) a--; while (z < text.length && WCH.test(text[z])) z++; return z > a ? [a, z] : [o, o + 1]; };

/* ---------- painting ---------- */
const HL = {}; if (window.Highlight) for (const [k, p] of [['asked', 0], ['hl', 1], ['more', 1], ['now', 2], ['on', 3], ['say', 4], ...[0, 1, 2, 3, 4, 5].map(i => ['f' + i, 1])]) { HL[k] = new Highlight(); HL[k].priority = p; CSS.highlights.set('g-' + k, HL[k]); }
const mark = (k, l) => { const h = HL[k]; if (!h) return; h.clear(); if (nodes.length) for (const [a, z] of l) if (a < text.length) for (const r of bits(a, Math.min(z, text.length))) h.add(rng(...r)); };
const hlStyle = document.head.appendChild(document.createElement('style'));
function inks() { const c = getComputedStyle(dev), v = n => c.getPropertyValue('--' + n).trim(), ink = S.look === 'ink'; hlStyle.textContent = [0, 1, 2, 3, 4, 5].map(i => `::highlight(g-f${i}){text-decoration:underline 2px ${v('t' + i)};text-underline-offset:.3em}`).join('') + `::highlight(g-asked){text-decoration:underline 1px ${v('faint')};text-underline-offset:.26em}::highlight(g-hl){${ink ? `text-decoration:underline 2.5px ${v('ink')};text-underline-offset:.24em` : `background-color:color-mix(in srgb,${v('mark')} 58%,${v('bg')})`}}::highlight(g-more){text-decoration:${ink ? `underline double 2px ${v('ink')}` : `underline 1.5px color-mix(in srgb,${v('ink')} 55%,transparent)`};text-underline-offset:.26em}::highlight(g-now){background-color:${v('now')}}::highlight(g-on){background-color:${v('mark')};color:${v('markink')};text-decoration:none}::highlight(g-say){background-color:${ink ? v('pen') : v('mark')};color:${ink ? '#0a0a0a' : v('markink')}}`; $('meta[name=theme-color]').content = v('bg'); }
const keptHere = () => KEPT.filter(k => k.b === S.book && k.s === S.s && k.z > k.a);
function paint() { mark('hl', keptHere().map(k => [k.a, k.z])); mark('more', keptHere().filter(notes.under).map(k => [k.a, k.z])); mark('asked', S.sel ? [] : (B()?.asked?.[S.s] || [])); MARGIN?.paint(); }

/* ---------- pages ---------- */
// A panel covers the right page, so only one page shows then. The text under it never moves to another line.
const reading = () => !S.kind || S.kind === 'live' || side() && !big();
const side = () => WIDE && !!S.kind && !!S.snap && S.snap !== 'compact', shown = () => WIDE && !side() ? 2 : 1, lastOn = () => Math.min(S.pages - 1, S.page + shown() - 1), seen = p => p >= S.page && p <= lastOn();
// `keep` is his place, when the page only moves to show something and he did not turn it.
function go(p, anim = true, keep) { p = clamp(p, 0, S.pages - 1); S.page = shown() > 1 ? p - p % 2 : p; flow.classList.toggle('drag', !anim); flow.style.transform = `translateX(${-S.page * P}px)`; if (!anim) { flow.offsetWidth; flow.classList.remove('drag'); } S.anchor = keep ?? firstOn(S.page); if (!S.ret) keepPos(); foot(); }
const settle = () => { const p = pageOf(S.anchor), n = shown(), q = n > 1 ? S.page - S.page % 2 : S.page; if (p < q || p >= q + n) go(q); else if (q !== S.page) go(q, true, S.anchor); else foot(); };
// Only a page that he turned is a new place. Opening a book, a turn of the iPad or a larger letter must never win over the place from another device.
function keepPos() { ALONG?.moved(); const b = B(), was = frac(b), p = {s: S.s, o: S.anchor}, a = S.at, same = a?.b === b.id && a.s === p.s && a.o === p.o, first = !b.pos && p.s === (b.start || 0) && !p.o; if (same && S.far) return; S.at = {b: b.id, ...p}; S.far = null; b.pos = p; b.opened = Date.now(); if (S.view === 'reader' && !S.ret) past.reading(b, {...p, f: Math.round(frac(b) * 100)}); if (lastOn() === S.pages - 1) (b.seen ??= {})[S.s] = 1; if (same || first) return saveBook(b); saveBook(b, 'pos', b.id); const read = meta.turned(b, was, frac(b)); if (read) sync.setMeta(b.id + '/state', read); }
const chapNext = () => B().toc.find(c => c.s === S.s && c.o > S.anchor + 2 && pageOf(c.o) > S.page), pageKey = () => `${S.book}:${S.s}:${S.page}:${S.pages}`;
function foot() { if (!B()) return; const b = B(), after = chapNext(), l = (after ? pageOf(after.o) : S.pages) - 1 - lastOn(), n = shown(), last = S.s === b.lens.length - 1; const about = LEARN.offer(b); $('#foot').innerHTML = `<span>${Math.round(frac(b, {s: S.s, o: S.anchor}) * 100)}%</span>${about}${COMFORT.left({key: pageKey(), lang: b.lang, pages: l, chars: (after ? after.o : text.length) - S.anchor, short: !!about, end: last})}`; COMFORT.slider(); MARGIN?.place(); ALONG?.place(); const m = (b.marks || []).some(k => k.s === S.s && seen(pageOf(k.o))); $('#bm').classList.toggle('set', m); $('#bm').setAttribute('aria-pressed', m); FIND.show(); }
function layout(anchor = S.anchor) { const f = FACES[L_().f[S.face]]; dev.style.setProperty('--face', f[1]); dev.style.setProperty('--fs', S.fs * f[2] * Z + 'px'); dev.style.setProperty('--lh', LHS[S.lh][1]); inks(); if (!S.book || S.view !== 'reader') return; PICS.plant(); paint(); if (S.sel) mark('on', [S.sel]); const r = [...(flow.lastElementChild?.getClientRects() || [])].at(-1); S.pages = Math.max(r ? colOf(r) : 0, pageOf(text.length - 1)) + 1; anchor = anchor || 0; go(pageOf(S.sel && S.kind && !S.turned ? S.sel[0] : anchor), false, anchor); if (S.sel) { handles(); liftFor(); } fontsIn(); }
// WebKit does not always send `loadingdone`, and pages counted in the stand-in font are too few: the end of a chapter would be skipped. Count again when the font is in.
let awaited = false; function fontsIn() { if (awaited || document.fonts.status !== 'loading') return; awaited = true; document.fonts.ready.then(() => { awaited = false; if (S.view === 'reader') layout(); }); }
let turning = false;
async function goSec(n, end) { const b = B(); if (n < 0 || n >= b.lens.length || turning) { go(S.page); return; } turning = true; MARGIN?.turning(); try { const d = end ? 1 : -1, m = b.lens.length; if (!calm) await flow.animate([{transform: flow.style.transform}, {transform: `translateX(${-S.page * P + d * W}px)`}], {duration: 190, easing: 'ease-in', fill: 'forwards'}).finished; if (!await renderSec(n)) return; flow.getAnimations().forEach(a => a.cancel()); layout(0); if (end) go(S.pages - 1, false); FIND.turn(); if (!calm) flow.animate([{transform: `translateX(${-S.page * P - d * W * .5}px)`, opacity: 0}, {transform: flow.style.transform, opacity: 1}], {duration: 240, easing: 'cubic-bezier(.2,.7,.2,1)'}); if (!end && b.lens[n - 1] > 1500) sumFor(b, n - 1).catch(() => {}); } finally { turning = false; } }
function next(d) { if (S.chrome) chrome(false); const b = B(); if (d > 0) COMFORT.turned(pageKey(), () => (lastOn() < S.pages - 1 ? firstOn(lastOn() + 1) : text.length) - firstOn(S.page)); if (S.kind === 'live') { S.turned = 1; if (S.sel) dark(); }
  if (side()) S.turned = 1; if (side() && (d > 0 ? S.page === S.pages - 1 : !S.page)) { go(S.page, true, S.anchor); return; } if (d > 0 && lastOn() === S.pages - 1) { const last = S.s === b.lens.length - 1; if (S.ret) { go(S.page); return; } const big = b.lens[S.s] > 2500; if (last || S.pauseEnd && big && !(b.paused ??= {})[S.s]) { (b.paused ??= {})[S.s] = 1; saveBook(b); go(S.page); open('end', 'half'); return; } goSec(S.s + 1); return; } if (d < 0 && S.page === 0) { goSec(S.s - 1, true); return; } go(S.page + d * shown()); FIND.turn(); PICS.turned(); }

/* ---------- navigation ---------- */
function view(v) { COMFORT.spoil(); S.view = v; if (v !== 'reader') FIND.forget(); PICS.shut(); $('#lib').hidden = v !== 'lib'; $('#kept').hidden = v !== 'kept'; $('#pals').hidden = v !== 'pals'; $('#tabs').hidden = v === 'reader'; $('#reader').hidden = v !== 'reader'; $$('#tabs [data-v]').forEach(b => b.dataset.v === v ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')); if (v === 'lib') lib(); if (v === 'kept') kept(); if (v === 'pals') SHARED_.view(); if (v !== 'reader') ALONG?.left(); }
const alone = () => __APP__ || matchMedia('(display-mode:standalone)').matches || navigator.standalone === true, iOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1); let installer = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installer = e; if (S.view === 'lib') lib(); });
const banner = () => alone() || S.noBanner ? '' : installer ? `<div class="inst"><p><b>Keep Gloss on this device</b>It opens like an app and works offline.</p><button class="quiet" data-a="install">Install</button></div>` : iOS ? `<div class="inst"><p><b>Put Gloss on your Home Screen first</b>Tap the menu in Safari’s address bar, then Share, View More, “Add to Home Screen”. Books you add here in the browser don’t move to the app.</p></div>` : '';
const samp = (s, i) => `<button data-a="sample" data-n="${i}">${cover({...s, id: s.f})}<span><b>${s.t}</b><small>${s.a}</small></span></button>`;
const st8 = x => { if (x.away) return x.id in sync.st.down ? 'Downloading' : 'Not downloaded'; return meta.said(x, Math.round(frac(x) * 100)); };
// The library with room: the book he is in beside its cover, the rest across the full width.
function roomy(l) { const k = S.look, b = l[0], o = PICK.shelf(l), have = new Set(l.map(x => x.art)), free = SAMPLES.map((s, i) => [s, i]).filter(([s]) => !have.has(s.art));
  if (!b) return `<div class="hello"><div><h1>Read anything.<br>Understand it.</h1><p class="lead2">Hold any sentence and Gloss explains it, draws it, or links it to something you’ve already read. It never gives away what comes next.</p>${banner()}<button class="btn" data-a="pick">Add your own book</button></div><div class="cl"><h2>Or start with a classic</h2><div class="trio">${SAMPLES.map((s, i) => `<button data-a="sample" data-n="${i}">${cover({...s, id: s.f})}<b>${s.t}</b><small>${s.a}</small><span>${s.d}</span></button>`).join('')}</div></div></div>`;
  const f = Math.round(frac(b) * 100), c = b.pos ? chap(b, b.pos.s, b.pos.o) : '', T = esc(b.t), big = b.t.length > 34 ? ' class="sm"' : b.t.length > 17 ? ' class="md"' : '';
  const card = (a, cv, t, au, s) => `<button ${a}>${k === 'clear' ? `<span class="tile">${cv}</span>` : cv}<span><b>${esc(t)}</b><small>${k === 'ink' || k === 'slate' ? esc(au) + (k === 'ink' ? '. ' + s : '') : s}</small></span>${k === 'slate' ? `<small>${s}</small>` : ''}</button>`;
  const cards = o.map(x => card(`data-a="book" data-id="${x.id}"`, cover(x), x.t, x.a, st8(x))).join('') + (o.length < 5 && !(Who.user && l.some(x => x.away)) ? free.map(([s, i]) => card(`data-a="sample" data-n="${i}"`, cover({...s, id: s.f}), s.t, s.a, 'Free classic')).join('') : '');
  return `<div class="stage"><button class="hero" data-a="open" data-id="${b.id}" aria-label="Open ${T}">${cover(b)}</button><div class="meta"><h1${big}>${T}</h1><p class="au">${esc(b.a)}</p>${b.d ? `<p class="ds">${esc(b.d)}</p>` : ''}<div class="prog"><i class="pg" style="--p:${f}%"></i><p><span>${esc(f > 0 && f < 99 && c.toLowerCase() !== b.t.toLowerCase() ? c : '')}</span><span>${st8(b)}</span></p></div><button class="btn" data-a="open" data-id="${b.id}">${f > 0 ? 'Continue reading' : 'Start reading'}</button></div></div><div id="reviewSlot"></div>${LEARN.askLibrary()}${banner()}${cards ? `<h2>${o.length ? 'On the shelf' : 'Next on the shelf'}</h2><div class="${{clear: 'grid', ink: 'names', slate: 'rows', harbour: 'shelf'}[k]} rg">${cards}</div>` : ''}`; }
let reviewVersion = 0, queue = [];
async function refreshReview() {
  const version = ++reviewVersion;
  const rows = await Promise.all(Object.keys(BOOKS).map(async id => {
    const prefix = id + '/review/';
    return (await db.under('ans', prefix)).map(([key,v]) => [prefix + key, v]);
  }));
  const entries = rows.flat(), sources = new Map();
  for (const [key,v] of entries.filter(([,v]) => valid(v)).sort((a,b) => a[1].due-b[1].due)) {
    if (version !== reviewVersion) return;
    if (sources.size === 3) break;
    if (v.retired || v.due > day() || !v.quote) continue;
    const id = key.slice(0,16), b = BOOKS[id];
    if (!b || b.away) continue;
    const section = (await db.sec(id,v.s))?.text;
    if (!section) continue;
    const k = v.kept && KEPT.find(k => k.id === v.kept && k.b === id && k.s === v.s);
    if (v.kept && !k) continue;
    const a = k ? k.a : v.a ?? section.indexOf(v.quote);
    const z = a + v.quote.length;
    if (!Number.isInteger(a) || a < 0 || section.slice(a,z).replace(/\n/g,' ') !== v.quote.replace(/\n/g,' ')) continue;
    if (!k && v.a == null && section.lastIndexOf(v.quote) !== a) continue;
    sources.set(v,sourceHtml(b,section,a,z,'Read in context'));
  }
  const slot = $('#reviewSlot');
  if (!slot || version !== reviewVersion) return;
  const cards = today(entries, BOOKS, v => sources.has(v)).map(([key,v]) => [key,v,sources.get(v)]);
  slot.innerHTML = cards.length ? '<button class="next" data-a="review">Review ' + cards.length + (cards.length === 1 ? ' question' : ' questions') + chev + '</button>' : '';
  slot.cards = cards;
}
function midnight() {
  const d = new Date();
  d.setHours(24,0,0,0);
  setTimeout(() => { if (S.view === 'lib') refreshReview(); midnight(); }, d - Date.now() + 100);
}
midnight();
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.view === 'lib') refreshReview(); });
function missed(x) {
  if (x.quote && !/^which (of these|of the following|one)\s*\??$/i.test(x.q.trim())) S.quiz.misses.push(x);
}
async function saveMiss(id,x) {
  const s = x.source;
  const key = id + '/review/' + await hashOf(new TextEncoder().encode(s + '/' + x.q).buffer);
  await putAns(key, schedule({s, a:x.a, q:x.q, options:x.options, answer:x.answer, why:x.why || '', quote:x.quote}, false));
}
// One line in the history for all the cards of one sitting.
let marks = []; function graded() { const l = marks; marks = []; if (!l.length) return; const one = l.every(x => x.b === l[0].b) && BOOKS[l[0].b]; past.log({y: 'review', ...(one ? {b: one.id, t: one.t} : {}), n: l.length, right: l.filter(x => x.ok).length, l: l.map(({q, ok}) => ({q, ok}))}); }
function reviewCard(mode) {
  if (mode === 'loading') return put('',wait('Checking passages'));
  const [key,v,source,last] = queue[0], b = BOOKS[key.slice(0,16)];
  if (!b) return closeSheet();
  const options = v.options.map((o,i) => '<button data-a="reveal" data-n="' + i + '">' + esc(o) + '</button>').join('');
  put('', '<div class="practice"><p class="muted">' + esc(b.t) + (!practice && queue.length > 1 ? ' · ' + queue.length + ' left' : '') + '</p><h3 class="serif">' + esc(v.q) + '</h3>' +
    (mode === 'answer' ? '<p class="say">' + esc(v.options[v.answer]) + '</p>' + (v.why ? '<p class="card-why">' + esc(v.why) + '</p>' : '') +
      (v.quote && v.quote !== v.options[v.answer] ? '<blockquote class="serif">' + esc(v.quote) + '</blockquote>' : '') +
      source + '<div class="actions">' + (practice ? last ? '<button class="btn" data-a="close">Done</button>' : '<div class="row-a"><button class="quiet" data-a="close">Done</button><button class="btn" data-a="nextPractice">Next</button></div>' :
      '<div class="row-a"><button class="quiet" data-a="grade">Again</button><button class="btn" data-a="grade" data-got="1">Got it</button></div><button class="quiet" data-a="grade" data-retire="1">Retire question</button>') + '</div>' :
      '<p class="muted">Try saying it aloud first.</p>' + (!v.kept && mode === 'choices' ? '<div class="opts">' + options + '</div>' : '') +
      '<div class="actions">' + (!v.kept && mode !== 'choices' ? '<button class="quiet wide" data-a="choices">Show choices</button>' : '') +
      '<button class="btn" data-a="reveal">Show answer</button></div>') + '</div>');
  grow();
}

function lib() {
  const welcome = ME.welcome();
  $('#tabs').hidden = !!welcome;
  if (welcome) {
    const el = $('#lib');
    el.className = 'view scroll welcome';
    el.innerHTML = welcome;
    el.onscroll = null;
    return;
  }
  ME.show();
  queueMicrotask(refreshReview);
  const l = order(), el = $('#lib'), k = S.look, b = l[0], o = PICK.shelf(l), lk = ME.corner(); dev.style.setProperty('--tint', b ? tintOf(b) : 'transparent'); dev.classList.toggle('lighttint', !!b && !darkTint(tintOf(b)));
  if (ROOM) { el.innerHTML = roomy(l); el.className = 'view scroll' + (b ? '' : ' empty'); SHELF.dress(el); SHARED_?.dress(el); el.scrollTop = 0; el.onscroll = null; dev.classList.remove('past'); return; }
  if (!b) { el.className = 'view scroll empty'; el.innerHTML = lk + `<h1>Read anything.<br>Understand it.</h1><p class="lead2">Hold any sentence and Gloss explains it, draws it, or links it to something you’ve already read. It never gives away what comes next.</p>${banner()}<button class="btn" data-a="pick">Add your own book</button><h2>Or start with a classic</h2><div class="rows">${SAMPLES.map(samp).join('')}</div>`; return; }
  el.className = 'view scroll'; const f = Math.round(frac(b) * 100), c = b.pos ? chap(b, b.pos.s, b.pos.o) : '', where = b.away ? st8(b) : f > 0 && f < 99 && meta.status(b, f) === 'read' ? `${c && c.length < 34 && c.toLowerCase() !== b.t.toLowerCase() ? c + '. ' : ''}${f}% read` : meta.said(b, f), T = esc(b.t), st = st8, ad = '<div id="reviewSlot"></div>' + LEARN.askLibrary() + banner();
  const hero = x => `<button class="hero" data-a="open" data-id="${b.id}" aria-label="Open ${T}">${x}</button>`, bt = `<button class="btn" data-a="open" data-id="${b.id}">${f > 0 ? 'Continue reading' : 'Start reading'}</button>`, row = (x, h) => `<button data-a="book" data-id="${x.id}">${h}</button>`, big = b.t.length > 34 ? ' class="sm"' : b.t.length > 17 ? ' class="md"' : '';
  el.innerHTML = lk + (k === 'clear' ? hero(`<h1${big}>${T}</h1><p>${esc(b.a)}${b.a ? '. ' : ''}${esc(where)}</p><span class="tile">${cover(b)}</span>`) + bt + ad + (o.length ? `<h2>On the shelf</h2><div class="grid">${o.map(x => row(x, `<span class="tile">${cover(x)}</span><b>${esc(x.t)}</b><small>${st(x)}</small>`)).join('')}</div>` : '')
    : k === 'ink' ? hero(cover(b)) + `<div class="under"><p><b>${T}</b><span>${f > 0 || meta.status(b, f) !== 'new' ? meta.said(b, f) : ''}</span></p>${bt}</div>${ad}<div class="names">${o.map(x => row(x, `<span><b>${esc(x.t)}</b><small>${esc(x.a)}. ${st(x)}</small></span>${cover(x)}`)).join('')}</div>`
    : k === 'slate' ? `<h1 class="ttl">Library</h1><div class="now">${hero(cover(b) + `<span><h2>${T}</h2><p>${esc(b.a)}</p><i class="pg" style="--p:${f}%"></i><p>${esc(where)}</p></span>`)}${bt}</div>${ad}${o.length ? `<h2>All books</h2><div class="rows">${o.map(x => row(x, `${cover(x)}<span><b>${esc(x.t)}</b><small>${esc(x.a)}</small></span><small>${st(x)}</small>`)).join('')}</div>` : ''}`
    : hero(cover(b) + `<h1${big}>${T}</h1><p>${esc(b.a)}${b.a ? '. ' : ''}${esc(where)}</p>`) + bt + ad + (o.length ? `<h2>On the shelf</h2><div class="shelf">${o.map((x, i) => `<button data-a="book" data-id="${x.id}" aria-label="${esc(x.t)}">${cover(x, `--h:${[148, 158, 140, 152][i % 4]}px`)}</button>`).join('')}</div>` : ''));
  SHELF.dress(el); SHARED_?.dress(el); el.scrollTop = 0; dev.classList.remove('past'); el.onscroll = () => dev.classList.toggle('past', S.look === 'ink' && el.scrollTop > H * .5);
}
// `stored` says the theme comes from storage or another device. Without it, naming a theme is the reader's own choice, and ends Auto.
function look(k, th, stored) { const nt = isDark(th || S.theme); if (k !== S.look) S.face = 0; S.look = k; dev.dataset.look = k; const t = L_().t; if (th && !stored) COMFORT.choose(k, th); if (!COMFORT.auto) S.theme = (t.find(x => x[0] === (th || S.theme)) || t[nt ? t.length - 1 : 0])[0]; else if (th) S.theme = th; paintTheme(); if (S.view === 'lib') lib(); if (S.view === 'kept') kept(); if (S.view === 'pals') SHARED_.view(); layout(); if (S.kind === 'look') KINDS.look(); if (S.kind) snapTo(S.snap); }
// The theme on screen. With Auto it can differ from S.theme, which is the one that is saved and synced.
function paintTheme() { const theme = dev.dataset.theme = COMFORT.theme(S.look, S.theme), bg = L_().t.find(x => x[0] === theme)[2]; document.documentElement.style.background = bg; N?.paint(bg, isDark(theme), COMFORT.auto); COMFORT.painted(S.look, theme); }
COMFORT.watch(() => { if (COMFORT.theme(S.look, S.theme) === dev.dataset.theme) return; paintTheme(); inks(); if (['type', 'look'].includes(S.kind)) repaint(); });
let graphState, graph; const emptyHead = () => `<div class="keptHead"><h1>Kept</h1><button class="quiet" data-a="past">${I(IC.past)}History</button></div>`;
// The map first. The same as a list, one passage at a time, is one tap away.
function showMap(s = {}) { graphState = {key:'',start:0,map:true,...s}; S.item = ''; kept(); $('#kept canvas')?.focus({preventScroll:true}); }
function showGraph(key, start = 0) {
  graphState = {key,start,from:graphState?.from};
  S.item = '';
  kept();
  $('#kept').scrollTop = 0;
  ($('.gPlot [role=heading]') || $('[data-a=graphList]')).focus({preventScroll:true});
}
let pastOn = false;
function kept() {
  if (pastOn) { MAP.stop(); $('#kept').classList.remove('mapped'); return PAST.show($('#kept')); }
  const toolbar = '<div class="gTools"><button class="quiet" data-a="' +
    (graphState && KEPT.length ? 'graphMap">'+I(IC.connect)+'Map</button><button class="quiet" data-a="graphList">Done' : graphState ? 'graphList">'+I(IC.list)+'List' : 'graphShow">'+I(IC.connect)+'Knowledge graph') +
    '</button>' + (KEPT.length && graphState ? '<button class="quiet" data-a="out">'+I(IC.share)+'Export</button>' : '') + '</div>';
  if (!graphState?.map || !KEPT.length) MAP.stop(); $('#kept').classList.toggle('mapped',!!graphState?.map && !!KEPT.length);
  if (graphState?.map && KEPT.length) { MAP.show($('#kept'),H > W); return; }
  if (graphState) {
    graph = network(KEPT,BOOKS);
    $('#kept').innerHTML = '<h1>Knowledge graph</h1>'+toolbar+graphHtml(graph,graphState,BOOKS);
    const input = $('.gSearch input');
    if (input) input.oninput = () => input.nextElementSibling.innerHTML = searchGraph(graph,input.value);
    return;
  }
  const el = $('#kept');
  if (!KEPT.length) {
    el.innerHTML = `${emptyHead()}${toolbar}<p class="say">Nothing here yet.</p><p class="muted" style="margin-top:8px">Hold a sentence while you read and tap Highlight. Answers and links you keep land here too.</p><button class="btn" data-a="importOpen" style="margin-top:22px">Bring in highlights</button>`;
    return;
  }
  el.innerHTML = `<div class="keptFeed">${switcher(false)}<div class="focusTools"></div><div class="focusResults"></div></div>`;
  organize(el,[...KEPT].sort((a,b) => b.when-a.when),BOOKS,keptList,startPractice);
  DAILY.line($('.focusMore select',el));
}
// What is under a highlight, at a glance: the first thought, the tags, and how much more there is.
function holds(k) {
  const l = notes.thread(k), t = l.find(x => x.y === 'say')?.txt, n = (y, a, b) => { const c = l.filter(x => x.y === y).length - (y === 'say' && t ? 1 : 0); return c > 0 && `${c} ${y === 'say' && t ? 'more ' : ''}${c === 1 ? a : b}`; };
  const more = [n('say', 'thought', 'thoughts'), n('ask', 'question', 'questions'), n('pic', 'picture', 'pictures'), n('link', 'connection', 'connections')].filter(Boolean).join(' · ');
  const tags = notes.tags(k).filter(tag => !notes.tagsIn(t).includes(tag));
  return (t ? `<b>${esc(t)}</b>` : '') + (tags.length ? `<span class="tagl">${tags.map(x => '#' + esc(x)).join(' ')}</span>` : '') + (more ? `<small class="holds">${more}</small>` : '');
}
function keptList(l) {
  if (WIDE) queueMicrotask(CARD.after);
  const cur = WIDE && l.find(k => k.id === S.item);
  if (S.item && !l.some(k => k.id === S.item)) S.item = '';
  const rows = l.map(k => `<button class="item${k === cur ? ' sel' : ''}" data-a="item" data-id="${esc(k.id)}"${k === cur ? ' aria-current="true"' : ''}>
    <small class="keptSource" style="--book:${bookColor(k.b)}">${esc(BOOKS[k.b]?.t || k.t)}<span>${k.ch ? ' · ' + esc(k.ch) : ''} · ${when(k.when)}</span></small>
    <q><i>${esc(k.text)}</i></q>${holds(k)}</button>`).join('');
  return cur ? `<div class="two"><div class="list">${rows}</div><div class="note"><div>${CARD.html(cur)}</div></div></div>` : rows;
}
let practice;
function startPractice(items) {
  practice = practiceCards(items,BOOKS,() => KEPT);
  open('review','full','loading');
  nextPractice();
}
async function nextPractice() {
  const session = practice;
  if (queue.length) put('',wait('Checking passages'));
  try {
    const {value} = await session.next();
    if (session !== practice || S.kind !== 'review') return;
    if (value) { queue = [value]; reviewCard(); }
    else { closeSheet(); toast('Open the matching books to check their passages'); }
  } catch {
    if (session === practice && S.kind === 'review') { closeSheet(); toast('Couldn’t load practice'); }
  }
}
async function openBook(id, from, then) { if (S.play) stop(); closeSheet(); if (BOOKS[id].away && !await bring(id)) return; const c = from && (from.matches('.cover') ? from : $('.cover', from) || $('.hero .cover')); let cl;
  if (c && !calm) { const r = c.getBoundingClientRect(), d = dev.getBoundingClientRect(); cl = c.cloneNode(true); cl.id = 'clone'; Object.assign(cl.style, {left: r.left - d.left + 'px', top: r.top - d.top + 'px', width: r.width + 'px', height: r.height + 'px'}); dev.append(cl); const sx = Math.max(P / r.width, H / r.height), full = `translate(${d.left + W - P - r.left}px,${d.top + H / 2 - (r.top + r.height / 2)}px) scale(${sx})`; await cl.animate([{transform: 'none'}, {transform: full}], {duration: 340, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards'}).finished; cl.full = full; }
  const b = BOOKS[id], since = b.opened, fresh = !b.pos; S.book = id; view('reader'); chrome(false); $('#tt').textContent = b.t; ALONG?.opened(); $('#pill').hidden = !S.ret; $('#reader').classList.toggle('away', !!S.ret); const p = then?.at || b.pos || {s: b.start || 0, o: 0}; S.far = null; S.at = b.pos && {b: id, ...b.pos}; await renderSec(p.s); layout(p.o);
  if (cl) cl.animate([{transform: `perspective(1500px) ${cl.full} rotateY(0)`}, {transform: `perspective(1500px) ${cl.full} rotateY(-96deg)`}], {duration: 480, easing: 'cubic-bezier(.5,0,.3,1)', fill: 'forwards'}).finished.then(() => cl.remove());
  if (then?.f) return then.f(); if (S.ret) return; const away = Date.now() - (since || 0); if (Who.user?.owner && (fresh || away > 432e5 && frac(b) > .01)) setTimeout(() => S.view === 'reader' && S.book === id && !S.kind && open('resume', 'compact', fresh ? 'intro' : {days: Math.floor(away / 864e5)}), calm ? 50 : 620); else hint(); }
function leave() { stop(); past.stopped(); closeSheet(); const f = () => { S.ret = null; view('lib'); }; calm ? f() : $('#reader').animate([{opacity: 1, transform: 'none'}, {opacity: 0, transform: 'scale(.95)'}], {duration: 200, easing: 'ease-in'}).finished.then(f); }
function chrome(on) { S.chrome = on; $('#top').classList.toggle('off', !on); $('#bar').classList.toggle('off', !on || !!S.play); if (on) $('#hint').hidden = true; }
function hint() { const h = $('#hint'); if (S.hinted >= 3) return; h.textContent = 'Hold a sentence to ask about it'; h.hidden = false; clearTimeout(S.ht); S.ht = setTimeout(() => h.hidden = true, 6500); }

/* ---------- selection ---------- */
function light(a, z) { S.sel = [a, z]; S.turned = 0; mark('on', [[a, z]]); mark('asked', []); flow.classList.add('lit'); handles(); }
function dark() { S.sel = null; flow.classList.remove('lit'); $('#hs').hidden = $('#he').hidden = true; mark('on', []); if (nodes.length) paint(); }
// Where the sentence is once the page has stopped moving.
const drift = () => dev.getBoundingClientRect().left - S.page * P - flow.getBoundingClientRect().left;
const onPage = () => { if (!S.sel) return []; const d = drift(), l = dev.getBoundingClientRect().left, e = side() ? P : W; return rects(...S.sel).map(r => ({left: r.left + d, right: r.right + d, top: r.top, bottom: r.bottom})).filter(r => r.left - l >= -2 && r.left - l < e - 4); };
function handles() { const show = S.kind === 'pass' && S.snap === 'compact' || S.lp, rs = S.sel ? rects(...S.sel) : [], d = drift(); ['hs', 'he'].forEach((id, k) => { const h = $('#' + id), r = k ? rs.at(-1) : rs[0]; if (!r) { h.hidden = true; return; } const l = lift.getBoundingClientRect(), x = (k ? r.right : r.left) + d - l.left, out = x < 0 || x > W; h.hidden = !show || out; h.style.left = x + 'px'; h.style.top = r.top - l.top + (r.height - 30) / 2 + 'px'; }); }
['hs', 'he'].forEach((id, k) => drag($('#' + id), {start(p, e) { e.stopPropagation(); }, move(dx, dy, p) { const o = at(p.clientX, p.clientY - (k ? 10 : -10)); if (o >= 0 && S.sel) { const [a, z] = word(o), [x, y] = S.sel; act.classList.add('off'); k ? light(x, Math.max(word(x)[1], z)) : light(Math.min(word(Math.max(0, y - 1))[0], a), y); } return true; }, end() { S.lens = null; S.tapw = null; passage(); snapTo('compact'); }}));
const pickSent = o => { const s = sents()[sentAt(o)]; if (!s) return; S.tapw = word(o); light(s.a, s.z); S.lens = null; open('pass', 'compact'); };
let lp, turn;
// Safari only paints highlights on selectable text, so the text is selectable and the browser's own selection is stopped here.
pager.addEventListener('touchstart', e => e.cancelable && e.preventDefault(), {passive: false}); for (const t of ['mousedown', 'selectstart', 'contextmenu', 'dragstart']) pager.addEventListener(t, e => e.preventDefault());
// With a mouse or a trackpad, dragging over the words selects them, as everywhere on a computer. A finger is as it was.
const textUnder = (x, y) => { if (!blocks.length) return -1; const o = at(x, y), r = o < 0 ? null : rectAt(o); return r && x >= r.left - 12 && x <= r.right + 12 && y >= r.top - 10 && y <= r.bottom + 10 ? o : -1; };
let dragSel = false, dragFrom = -1; // Whether a mouse is selecting, and where it began.
const selecting = p => { const o = at(p.clientX, p.clientY); if (o < 0) return; const [a, z] = word(dragFrom), [c, d] = word(o); light(Math.min(a, c), Math.max(z, d)); };
drag(pager, {start(p, e) { turn = 0; S.lp = dragSel = false; clearTimeout(lp); dragFrom = !e.touches && !S.play && S.kind !== 'live' && !MARGIN?.markerAt(p) ? textUnder(p.clientX, p.clientY) : -1; lp = setTimeout(() => { if (turn) return; const o = at(p.clientX, p.clientY); if (o < 0 || !blocks.length) return; pause(); S.lp = true; chrome(false); $('#hint').hidden = true; S.hinted = (S.hinted || 0) + 1; db.put('kv', 'hinted', S.hinted); S.lp0 = sentAt(o); S.tapw = word(o); const s = sents()[S.lp0]; light(s.a, s.z); N ? N.tap() : navigator.vibrate?.(8); }, 340); },
  move(dx, dy, p) { if (!dragSel && !S.lp && !turn && dragFrom >= 0 && Math.hypot(dx, dy) > 4) { clearTimeout(lp); dragSel = true; if (S.kind && S.kind !== 'pass') closeSheet(); pause(); chrome(false); $('#hint').hidden = true; act.classList.add('off'); }
    if (dragSel) { selecting(p); return true; } if (S.lp) { const o = at(p.clientX, p.clientY); if (o >= 0) { const i = sentAt(o), a = Math.min(S.lp0, i), z = Math.max(S.lp0, i); light(sents()[a].a, sents()[z].z); } return true; } const free = reading(); if (!turn && Math.hypot(dx, dy) > 9) { clearTimeout(lp); turn = Math.abs(dx) > Math.abs(dy) ? 1 : -1; } if (turn === 1 && free && !turning) { const edge = (S.page === 0 && dx > 0) || (lastOn() === S.pages - 1 && dx < 0); flow.classList.add('drag'); flow.style.transform = `translateX(${-S.page * P + (edge ? dx * .4 : dx)}px)`; } return true; },
  end(dx, dy, vx, vy, p) { clearTimeout(lp); flow.classList.remove('drag'); if (S.lp || dragSel) { if (dragSel) S.tapw = word(dragFrom); S.lp = dragSel = false; if (!S.sel) return; const k = S.lens; S.lens = null; if (side() && S.kind === 'pass') { passage(); lens(k || 'explain'); } else open('pass', 'compact'); return; } if (turn === 1 && reading()) { const f = W * (WIDE ? .12 : .2), d = dx < -f || vx < -.3 ? 1 : dx > f || vx > .3 ? -1 : 0; d ? next(d) : go(S.page, true, S.anchor); return; } if (turn === -1 && !ROOM && S.kind === 'pass' && dy < -30) { snapTo('half'); return; } if (turn) return; tap(p); }});
function tap(p) { const x = p.clientX - dev.getBoundingClientRect().left; if (MARGIN?.markerAt(p)) return; if (S.kind === 'live') {
    const edge = W * (ROOM ? .15 : .22);
    if (x < edge || x > W - edge) next(x < edge ? -1 : 1);
    return;
  }
  if (S.kind) { closeSheet(); return; } if (!S.play && PICS.tap(p.clientX, p.clientY)) { chrome(false); return; } if (S.chrome) { chrome(false); return; }
  const a = document.elementFromPoint(p.clientX, p.clientY)?.closest?.('#flow a'); if (a) { a.dataset.x ? window.open(a.dataset.x, '_blank', 'noopener') : follow(a); return; }
  const o = at(p.clientX, p.clientY); if (o >= 0 && !S.play && x > W * (ROOM ? .04 : .12) && x < W * (ROOM ? .96 : .88) && MARGIN?.tap(o)) return; const k = o >= 0 && !S.play && keptHere().find(k => o >= k.a && o <= k.z), known = o >= 0 && !S.play && [...keptHere().map(k => [k.a, k.z]), ...(B().asked?.[S.s] || [])].find(r => o >= r[0] && o <= r[1]); if (known && x > W * (ROOM ? .04 : .12) && x < W * (ROOM ? .96 : .88)) { S.tapw = word(o); if (k) return CARD.openCard(k); light(...known); S.lens = null; open('pass', 'compact'); return; }
  const e = W * (ROOM ? .15 : .22); if (x < e) return next(-1); if (x > W - e) return next(1); if (S.play) { S.play.on ? pause() : resume(); return; } chrome(true); }
// The other mouse button on a sentence, or on the words selected, offers the same actions. A long press on glass does not come here.
let mousing = false; addEventListener('pointerdown', e => mousing = e.pointerType === 'mouse', true);
pager.addEventListener('contextmenu', e => { if (!mousing || S.view !== 'reader' || S.play || S.kind === 'live') return; const o = textUnder(e.clientX, e.clientY); if (o < 0) return;
  if (S.sel && o >= S.sel[0] && o < S.sel[1]) { if (S.kind !== 'pass') open('pass', 'compact'); else if (ROOM) snapTo('compact'); return; }
  if (S.kind && S.kind !== 'pass') closeSheet(); chrome(false); $('#hint').hidden = true; pickSent(o); });
pager.addEventListener('mousemove', e => { if (mousing && !e.buttons) pager.classList.toggle('text', textUnder(e.clientX, e.clientY) >= 0); });
// Copying takes the words that are lit, unless something is selected the usual way.
const litCopy = e => S.view === 'reader' && S.sel && !typing() && !String(getSelection()).trim();
addEventListener('beforecopy', e => { if (litCopy(e)) e.preventDefault(); });
addEventListener('copy', e => { if (!litCopy(e)) return; e.clipboardData.setData('text/plain', quote()); e.preventDefault(); });
async function follow(a) { const [p, f] = a.dataset.h.split(/#(?=[^#]*$)/), b = B(), s = b.idx[p]; if (s == null) return; const sc = await db.sec(b.id, s), o = f ? sc.ids[f] ?? 0 : 0, z = sc.text.indexOf('\n', o), t = sc.text.slice(o, z < 0 ? undefined : z).trim(); if (a.textContent.trim().length < 7 && f && t.length < 1600) open('note', 'half', {t: t.length > 6 ? t : sc.text.slice(o, o + 600).trim(), s, o}); else jump({b: b.id, s, o}); }
async function jump(to, ret = true) { if (BOOKS[to.b].away && !await bring(to.b)) return; const from = {book: S.book, s: S.s, o: S.anchor, sel: S.sel && [...S.sel], lens: S.lens, snap: S.snap, tall: S.tall, kind: S.kind, arg: S.arg, open: state()}, was = ret ? null : FIND.origin(); if (ret && !S.ret) S.ret = from; else if (!ret) S.ret = null; if (S.play) stop(); closeSheet(); await fade(async () => { S.book = to.b; $('#tt').textContent = B().t; $('#reader').classList.toggle('away', !!S.ret); await renderSec(to.s); layout(to.o); if (to.z) { light(to.o, to.z); setTimeout(() => S.kind || dark(), 2600); } }); const same = S.ret?.book === to.b; $('#pill').textContent = same ? 'Back to where you were' : `Back to ${BOOKS[S.ret?.book]?.t || ''}`; $('#pill').hidden = !S.ret; if (ret) FIND.show(); else FIND.went(was); }

/* ---------- sheet ---------- */
const px = n => parseFloat(getComputedStyle(dev).getPropertyValue(n)) || 0, st = () => px('--st'), sb = () => px('--sb');
const EXP = ['guide', 'map', 'term', 'library', 'prompts', 'pass', 'recap', 'toc', 'quiz', 'review', 'makeCard', 'out', 'ask', 'end', 'type', 'item', 'note', 'own'], big = () => S.snap === 'screen', gh = () => side() ? st() + 46 : big() ? st() + 50 : S.snap !== 'compact' && EXP.includes(S.kind) ? 44 : 24;
const natural = () => { const h = body.style.height, y = body.scrollTop; body.style.height = 'auto'; const n = body.scrollHeight; body.style.height = h; body.scrollTop = y; return gh() + head.offsetHeight + n; };
const passH = () => { const r = onPage(); return r.length ? Math.max(...r.map(x => x.bottom)) - Math.min(...r.map(x => x.top)) : 0; };
// He can leave the sheet at any height. S.tall is that height as a share of the screen; from FULL up it becomes a page of its own.
const FULL = .9, TALLEST = .88;
const vis = s => s === 'screen' || WIDE && s !== 'compact' ? H : s === 'full' ? S.tall ? Math.max(H * S.tall, vis('half')) : (S.kind === 'pass' ? Math.min(S.openIn === 1 ? H : Math.max(natural(), vis('half')), clamp(H - st() - 102 - passH(), H * .6, H * .82)) : clamp(natural(), H * .3, H - st() - 24)) : s === 'half' ? (S.kind === 'pass' ? clamp(natural(), H * .36, H * (H < 500 ? .8 : H < 760 ? .64 : .58)) : clamp(natural(), Math.min(H * .3, 230), H * .74)) : Math.min(H * .5, 24 + head.offsetHeight + sb() + (S.kind === 'pass' ? 6 : 14));
const stops = () => { const o = []; if (S.kind === 'pass' || S.kind === 'resume') o.push('compact'); o.push('half'); const h = vis('half'); if (S.kind !== 'resume' && !WIDE && (S.tall || vis('full') > h + 30)) o.push('full'); if (EXP.includes(S.kind)) o.push('screen'); return o; };
const NAMES = {live: 'Live conversation', pass: 'About this passage', type: 'Reading settings', look: 'Look', toc: 'Contents', ask: 'Ask about the book', resume: 'Welcome back', end: 'End of chapter', quiz: 'Check yourself', review: 'Review', makeCard: 'Review tomorrow', study: 'Quiz or flashcards', own: 'In your own words', out: 'Export', item: 'Kept passage', sleep: 'Sleep timer', note: 'Note', guide: 'About this chapter', map: 'Book map', term: 'In the book so far', library: 'Ask your library', prompts: 'Saved prompts', add: 'Add a book', sorting: 'Sort and filter', me: 'Profile', other: 'Other ways to sign in', server: 'Use another address'};
function open(kind, snap, arg) { COMFORT.spoil(); if (!K.on && ['ask','live','quiz','recap','resume'].includes(kind)) kind = 'locked'; if (S.kind && S.kind !== kind) hush(); if (S.kind === 'ask' && kind !== 'ask') dropRec(); if (S.kind === 'live') leaveCall(); S.kind = kind; S.arg = arg; S.snap = null; S.tall = 0; S.conView = S.ver = null; reset();
  if (kind === 'live') {
    document.activeElement?.blur();
    sheet.classList.remove('open', 'drag');
    sheet.style.transform = '';
    sheet.parentNode.style.setProperty('--v', '0px');
    $('#scrim').classList.remove('on');
    dev.classList.remove('split');
    S.vis = S.turned = 0;
    lift.style.transform = '';
    pager.classList.remove('up');
    chrome(false); bar(); $('#player').classList.add('off');
    dev.classList.add('calling');
    LIVE.show();
    layout();
    return;
  }
  sheet.setAttribute('aria-label', NAMES[kind] || 'Details'); sheet.dataset.kind = kind; if (!ROOM) sheet.dataset.snap = snap; body.classList.remove('scr'); KINDS[kind](arg); $('#scrim').classList.toggle('on', ['sleep', 'library', 'makeCard', 'review', 'book', 'sorting', 'add', 'out', 'locked', 'me', 'other', 'server', 'you', 'person', 'addfriend', 'share', 'circle', 'invited', 'activity'].includes(kind) || !!arg?.from && S.view !== 'reader' || kind === 'item' && S.view === 'kept'); chrome(false); $('#player').classList.toggle('off', !S.play || ['pass', 'ask', 'live'].includes(kind)); snapTo(snap); sheet.focus({preventScroll: true}); }
const lay = v => { sheet.style.transform = `translateY(${H - v}px)`; sheet.parentNode.style.setProperty('--v', v + 'px'); };
const put = (h, b) => { head.innerHTML = h; body.innerHTML = b; body.scrollTop = 0; }, repaint = () => { const y = body.scrollTop; KINDS[S.kind](S.arg); body.scrollTop = y; };
// With room, the five actions float by the sentence: below it or above it, inside its own page, never over it.
function bar() { const on = ROOM && S.kind === 'pass' && S.snap === 'compact'; act.classList.toggle('off', !on); if (!on) { act.innerHTML = ''; return; } if (!act.firstChild) passage();
  const rs = onPage(), w = act.offsetWidth, h = act.offsetHeight, hi = H - sb() - 4 - h, col = r => Math.floor((r.left + 2) / P); if (!rs.length) return; let c = col(rs.at(-1)), l = rs.filter(r => col(r) === c), a = Math.min(...l.map(r => r.top)), z = Math.max(...l.map(r => r.bottom)), m = (Math.min(...l.map(r => r.left)) + Math.max(...l.map(r => r.right))) / 2, y = z + 22 <= hi ? z + 22 : a - 22 - h >= st() ? a - 22 - h : -1;
  if (y < 0) { const o = 1 - c; if (WIDE && !rs.some(r => col(r) === o)) { c = o; m = (c + .5) * P; y = clamp((a + z - h) / 2, st(), hi); } else y = hi; } act.style.left = clamp(m - w / 2, c * P + 12, Math.max(c * P + 12, (c + 1) * P - 12 - w)) + 'px'; act.style.top = y + 'px'; }
// A sentence that runs on under the panel is finished inside the panel.
function runOn() { const p = ROOM && S.kind === 'pass' && S.snap !== 'compact' && !big() && S.sel && !S.turned && pageOf(S.sel[1] - 1) > S.page ? firstOn(S.page + 1) : 0, t = p > S.sel?.[0] ? text.slice(p, S.sel[1]).replace(/\n/g, ' ') : ''; let e = $('#ro'); if (!t) { e?.remove(); return; } if (!e) { body.insertAdjacentHTML('afterbegin', '<div id="ro"><small>It goes on, on the next page</small><p class="serif"><span></span></p></div>'); e = $('#ro'); } const s = $('span', e); if (s.textContent !== t) s.textContent = t; }
let shrink;
function snapTo(s) { if (!S.kind || S.kind === 'live') return; if (WIDE && s === 'full') s = 'half'; const shut = !sheet.classList.contains('open'), was = S.vis || 0, from = S.snap, only = S.kind === 'pass' || S.kind === 'resume'; if (s === 'compact' && !only) s = 'half'; if (S.kind === 'resume' && s !== 'compact') { S.kind = 'recap'; head.innerHTML = ''; KINDS.recap(S.arg); } if (s === 'screen' && !EXP.includes(S.kind)) s = 'half'; if (s === 'screen' && from !== 'screen') S.prev = from === 'full' ? 'full' : 'half';
  if (s === 'half' || s === 'compact') S.tall = 0; S.snap = s; sheet.dataset.snap = s; if (S.kind === 'pass' && s !== 'compact' && (!S.lens || (from === 'screen') !== (s === 'screen'))) lens(S.lens || 'explain', true); if (s === 'full' && !stops().includes('full')) S.snap = sheet.dataset.snap = s = 'half';
  dev.classList.toggle('split', side());
  if (ROOM && S.kind === 'pass' && s === 'compact') { S.vis = 0; sheet.classList.remove('open', 'drag'); sheet.style.transform = ''; sheet.parentNode.style.setProperty('--v', '0px'); body.inert = true; if (WIDE) settle(); liftFor(); bar(); handles(); return; } bar();
  if (WIDE && shut) { sheet.classList.add('drag'); sheet.style.transform = side() ? `translateX(${W / 2}px)` : `translateY(${H}px)`; sheet.offsetWidth; } sheet.classList.add('open');
  if (WIDE && !shut && !calm && from && from !== 'compact' && (from === 'screen') !== (s === 'screen')) sheet.animate([{transform: `translateX(${s === 'screen' ? W / 2 : -W / 2}px)`}, {transform: 'none'}], {duration: 360, easing: 'cubic-bezier(.32,.72,0,1)'});
  if (side() && S.sel && !S.turned && pageOf(S.sel[0]) !== S.page) go(pageOf(S.sel[0]), true, S.anchor); else if (WIDE) foot(); runOn();
  const x = $('#ex'), b = s === 'screen'; x.innerHTML = I(b ? IC.shrink : IC.grow); x.setAttribute('aria-label', b ? 'Back to the page' : 'Full screen'); x.hidden = s === 'compact' || !EXP.includes(S.kind); $('#xt').textContent = b ? (S.view === 'reader' && B() ? B().t : S.kind === 'review' ? 'Review' : S.kind === 'out' ? 'Export' : S.kind === 'library' ? 'Library' : S.kind === 'prompts' ? 'Saved prompts' : ['item', 'makeCard'].includes(S.kind) ? 'Kept' : '') : ''; const g = gh(); $('#grab').style.height = g + 'px';
  let v = vis(s); const kb = S.kb > 80 ? S.kb : 0; dev.style.setProperty('--kb', kb + 'px'); if (kb && !side()) v = Math.min(H - (b ? 0 : st() + 8), Math.max(v, kb + Math.min(340, H - kb - st() - 12))); S.vis = v; sheet.classList.remove('drag'); lift.classList.remove('drag'); lay(v); clearTimeout(shrink); const fit = () => body.style.height = Math.max(0, v - g - head.offsetHeight - (kb ? kb - 8 : 0)) + 'px'; v >= was || b || kb || WIDE ? fit() : shrink = setTimeout(fit, 430); body.inert = s === 'compact'; liftFor(); if (S.sel) handles(); }
let gr; const grow = () => { if (gr) return; gr = setTimeout(() => { gr = 0; if (S.kind && S.snap !== 'compact' && !sheet.classList.contains('drag')) { const y = body.scrollTop; snapTo(S.snap); body.scrollTop = y; } }, 130); };
function liftFor(v = S.vis) { let y = 0; if (WIDE) v = S.kb && S.kb + 8; if (S.sel && v && S.kind) { const cur = new DOMMatrix(getComputedStyle(lift).transform).m42, d = dev.getBoundingClientRect(), rs = onPage(); if (rs.length) { const bot = Math.max(...rs.map(r => r.bottom)) - d.top - cur, top = Math.min(...rs.map(r => r.top)) - d.top - cur; y = clamp(bot + 26 - (H - v), 0, Math.max(0, top - st() - clamp(H - v - st() - 64, 8, 76))); } } lift.style.transform = `translateY(${-y}px)`; pager.classList.toggle('up', y > 1); }
function closeSheet() { if (!S.kind) return; const k = S.kind; if (k === 'review') { practice = null; queue = []; graded(); } if (k === 'ask') dropRec(); if (k === 'live') leaveCall(); hush(); document.activeElement?.blur?.(); S.kind = S.snap = S.conView = null; S.vis = 0; sheet.classList.remove('open', 'drag'); sheet.style.transform = WIDE && sheet.dataset.snap === 'compact' ? `translateY(${H}px)` : ''; dev.classList.remove('split'); bar(); sheet.parentNode.style.setProperty('--v', '0px'); $('#scrim').classList.remove('on'); lift.classList.remove('drag'); lift.style.transform = ''; pager.classList.remove('up'); dark(); if (S.view === 'reader') { if (k === 'resume') layout(); else settle(); $('#player').classList.toggle('off', !S.play); if (k === 'resume') hint(); pager.focus({preventScroll: true}); } if (S.view === 'kept') kept(); }
let sd;
drag(sheet, {start(p, e) { sd = {in: body.contains(e.target), st: body.scrollTop, on: 0, v: S.vis, sc: body.scrollHeight > body.clientHeight + 2, s: S.snap}; return !S.kb && !e.target.closest('input,textarea,select,pre'); },
  move(dx, dy) { if (side()) { if (!sd.on && Math.hypot(dx, dy) > 9) { sd.on = !big() && dx > Math.abs(dy) * 1.5 ? 2 : -1; if (sd.on > 0) sheet.classList.add('drag'); } if (sd.on !== 2) return false; sheet.style.transform = `translateX(${Math.max(0, dx)}px)`; return true; }
    if (!sd.on) { if (Math.abs(dy) < 7 || Math.abs(dx) > Math.abs(dy) * 1.3) return false; if (sd.in && sd.sc && /half|full|screen/.test(S.snap) && !(sd.st <= 0 && dy > 0) && !(S.snap === 'half' && sd.st <= 0 && stops().at(-1) !== 'half' && S.kind === 'pass')) sd.on = -1; else { sd.on = 1; clearTimeout(shrink); sheet.classList.add('drag'); lift.classList.add('drag'); if (S.kind === 'pass' && !S.lens) lens('explain', true); sd.o = stops().map(s => [s, vis(s)]); sd.m = sd.o.at(-1)[1]; } } if (sd.on < 0) return false; let v = sd.v - dy; const m = sd.m; if (v > m) v = m + (v - m) * (m < H ? .15 : 0); lay(v); body.style.height = Math.max(0, Math.min(v, m) - gh() - head.offsetHeight) + 'px'; liftFor(Math.max(0, v)); if (EXP.includes(S.kind) && sd.v < H * FULL && v >= H * FULL !== !!sd.past) { sd.past = !sd.past; N?.tap(); } sd.now = v; return true; },
  end(dx, dy, vx, vy) { if (sd.on < 1) return; if (sd.on === 2) { sheet.classList.remove('drag'); dx > W * .1 || vx > .35 ? closeSheet() : lay(H); return; } const v = clamp(sd.now - vy * 220, 0, sd.m), o = sd.o, lo = o[0][1]; if (v < lo * .62) return closeSheet(); if (EXP.includes(S.kind)) return rest(v, vy); const near = q => o.reduce((m, x, i) => Math.abs(x[1] - q) < Math.abs(o[m][1] - q) ? i : m, 0), from = near(sd.v), a = near(sd.now); let to = near(v); to = clamp(to, Math.min(from - 1, a), Math.max(from + 1, a)); S.vis = sd.now; snapTo(o[clamp(to, 0, o.length - 1)][0]); }});
// Where a released sheet comes to rest: where he let go, the usual height when that is close, or full screen past FULL. A flick alone never fills the screen from a low sheet.
function rest(v, vy) { if (Math.abs(vy) < .25) v = clamp(sd.now, 0, sd.m); const up = sd.now > sd.v, half = vis('half'), c = stops().includes('compact') ? vis('compact') : 0; S.vis = sd.now;
  if (up && (sd.now >= H * FULL || sd.v >= H * .8 && vy < -.5)) return snapTo('screen'); if (!up && v >= H * FULL) return snapTo(sd.s);
  if (sd.s === 'compact' && vy < -.25) v = Math.min(v, half); v = Math.min(v, H * TALLEST); if (c && v < (c + half) / 2) return snapTo('compact'); if (v < half + 16) return snapTo('half'); S.tall = v / H; snapTo('full'); }
$('#grab').onclick = () => { if (S.kind === 'pass' && !S.lens) lens('explain', true); if (S.snap === 'half' && !WIDE && EXP.includes(S.kind) && !stops().includes('full') && vis('half') < H * .7) S.tall = .74; const o = stops().filter(x => x !== 'compact'); snapTo(o[(o.indexOf(S.snap) + 1) % o.length]); };
$('#scrim').onclick = closeSheet;

/* ---------- the companion ---------- */
const wait = t => `<div class="wait" role="status" aria-label="${t || 'Thinking'}">${t ? `<p class="muted">${t}</p>` : ''}<i></i><i></i><i></i></div>`;
const rich = (t, cite) => esc(t.trim()).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|\s)\*(\S[^*]*?)\*/g, '$1<em>$2</em>').replace(/\s*\[(\d+(?:\s*,\s*\d+)*)\]/g, (m, n) => cite ? n.split(',').map(x => cite[+x - 1] ? `<button class="ref" data-a="ref" data-n="${+x - 1}" aria-label="Show where the book says this">${+x}</button>` : '').join('') : '').split(/\n{2,}/).map(p => `<p class="say">${p.replace(/\n/g, '<br>')}</p>`).join('');
const fail = (e, act = 'retry') => `<p class="say">${esc(e.message)}</p>${['limit','reconnect'].includes(e.code) ? '<button class="quiet wide" data-a="pd" data-k="answers">Open Answers</button>' : e.code === 'out' ? '<button class="quiet wide" data-a="me">Sign in</button>' : e.code === 'none' ? '' : e.code === 'key' ? '<button class="quiet wide" data-a="me">Sign in</button>' : e.code === 'owner' ? '' : e.code === 'daily' ? '' : `<button class="quiet wide" data-a="${act}">Try again</button>`}`;
const quote = () => text.slice(...S.sel).replace(/\n/g, ' '), bigq = () => `<p class="bigq serif"><span>${esc(quote())}</span></p>`;
const answerLang = () => LANGS[S.mine ? S.lang : 'en'] || 'English', blk = o => blocks.findLast(b => b.a <= o) || {a: 0, z: 0, t: ''};
const ctx = () => { const b = B(), [a, z] = S.sel || [endOfPage(), endOfPage()], e = blk(Math.max(a, z - 1)).z; return {title: b.t, author: b.a, chapter: chap(b, S.s, a), passage: S.sel ? quote() : '', word: !!S.sel && quote().split(/\s+/).length <= 3, before: text.slice(Math.max(0, a - 5000), a), after: S.sel ? text.slice(z, e) : '', soFar: soFar(b, S.s), answerLang: answerLang()}; };
const endOfPage = () => { const n = WIDE ? S.page - S.page % 2 + 2 : S.page + 1; return n < S.pages ? firstOn(n) : text.length; }, limit = () => { const p = {s: S.s, o: S.sel ? S.sel[1] : endOfPage()}, at = S.ret && B().pos; return at && (at.s < p.s || at.s === p.s && at.o < p.o) ? at : p; }; // A page he only looks at ahead of his place does not count as read.
// How far a book has been read. Nothing after it may be used to answer.
const placeIn = b => b.id === S.book && S.view === 'reader' ? limit() : !b.pos ? null : b.seen?.[b.lens.length - 1] ? {s: b.lens.length - 1, o: b.lens.at(-1)} : b.pos;
const soFar = (b, s) => Object.entries(b.sums || {}).filter(([i]) => +i < s).sort((a, c) => a[0] - c[0]).slice(-10).map(([i, t]) => `${chap(b, +i, b.lens[i]) || 'Part ' + (+i + 1)}: ${t}`).join('\n');
const summing = {}; async function sumFor(b, n) { if (!Who.user?.owner || b.sums?.[n] || b.lens[n] < 1500) return; const k = b.id + n; return summing[k] ??= (async () => { try { const s = await db.sec(b.id, n), t = await call('summary', {title: b.t, author: b.a, chapter: chap(b, n, b.lens[n]), text: s.text}); (b.sums ??= {})[n] = t.trim(); saveBook(b, 'sum', b.id + '/' + n); } finally { delete summing[k]; } })(); }
// A thread is everything asked about one passage. It survives closing the sheet and the app.
const TH = new Map(); async function thread() { const k = `${S.book}/${S.s}/${S.sel ? S.sel.join('-') : 'p' + S.anchor}/${S.mine ? S.lang : ''}`; if (!TH.has(k)) { const v = await db.get('ans', k); if (v?.ex?.lv) v.ex.lv = okLevels(v.ex.lv); if (!TH.has(k)) TH.set(k, {k, ex: null, qa: [], ...v}); } return TH.get(k); }
const keepT = t => putAns(t.k, JSON.parse(JSON.stringify(t, (k, v) => ['ctl', 'err'].includes(k) ? undefined : v)));
async function run(t, item, task, p) { item.err = null; item.txt = ''; item.done = false; draws(t); try { item.txt = (await call(task, p, s => { item.txt = s; draws(t); })).trim(); item.done = true; keepT(t); } catch (e) { item.err = {message: e.message, code: e.code}; } draws(t); return item; }
// The explanation comes in levels. `txt` holds the same words in one piece, for older versions of the app and for questions that follow.
async function runEx(t) {
  const e = t.ex; e.err = null; e.txt = ''; delete e.lv; e.done = false; draws(t); const take = v => { if (v.txt == null) { e.lv = v; e.txt = allText(v) + (v.next ? '\n---\n' + v.next.join('\n') : ''); } else e.txt = v.txt; };
  try { const v = await inLevels('glance', ctx(), {read: r => readLevels(r, null, mine()), on: v => { take(v); draws(t); }, older: 'explain', old: s => s.trim() ? {txt: s.trim()} : null}); if (!v) throw new AiError('odd'); take(v); e.done = true; keepT(t); } catch (x) { e.err = {message: x.message, code: x.code}; } draws(t);
}
const mine = () => S.mine ? S.lang : 'en', levelsOf = e => { if (e.lv) return e.lv; const p = parts(e.txt || ''); return p.a ? {...fromText(p.a, mine()), next: p.q} : null; };
function draws(t) { if (S.t !== t) return; if (S.kind === 'pass' && S.lens === 'explain') explainView(t); if (S.kind === 'ask') askView(t); }

function passage() { const L = [['explain', 'Explain'], ['highlight', 'Highlight'], ['translate', 'Translate'], ['visualize', 'Visualize'], ['connect', 'Connect']], m = MARGIN?.action() || '', w = S.tapw && text.slice(...S.tapw), one = w && S.sel && w.length > 4 && w.length < 24 && toks(w).length && S.sel[1] - S.sel[0] > w.length + 1 && S.tapw[0] >= S.sel[0] && S.tapw[1] <= S.sel[1];
  const row = `<div class="lenses${m ? ' six' : ''}">${L.map(([k, n]) => `<button class="lens${k === 'highlight' ? ' h' : ''}" data-a="lens" data-k="${k}" aria-pressed="${k === 'highlight' ? !!isKept() : S.lens === k}">${I(IC[k])}${n}</button>`).join('')}${m}</div>`, just = one ? `<button data-a="word">Just “${esc(w)}”</button>` : '', far = w && S.sel && w.length > 2 && w.length < 24 && toks(w).length && S.tapw[0] >= S.sel[0] && S.tapw[1] <= S.sel[1] ? `<button data-a="term">“${esc(w)}” so far</button>` : ''; head.innerHTML = `${row}<p class="tip">${just + far || 'Swipe up for an explanation'}</p>`; if (ROOM) act.innerHTML = row + (just + far && `<div class="words">${just + far}</div>`); if (!S.lens) body.innerHTML = ''; }
const linkTo = (k, c) => k && notes.links(k).find(l => l.b === c.b && l.s === c.s && l.a < c.z && l.z > c.a);
const isKept = () => S.sel && keptHere().find(k => k.a <= S.sel[1] - 1 && k.z >= S.sel[0] + 1);
async function keep(extra = {}) { let k = isKept(); if (k) Object.assign(k, extra); else { k = {id: crypto.randomUUID(), b: S.book, t: B().t, au: B().a, ch: chap(B(), S.s, S.sel[0]), s: S.s, a: S.sel[0], z: S.sel[1], text: quote(), when: Date.now(), ...extra}; KEPT.push(k); } await putKept(k); paint(); $$('.lens.h').forEach(e => e.setAttribute('aria-pressed', true)); return k; }
async function unkeep(k) { KEPT = KEPT.filter(x => x.id !== k.id); await db.many([['kept', k.id], ...sync.row('kept', k.id, {del: 1}), ...notes.dropAll(k.id)]); if (S.view === 'reader') paint(); $$('.lens.h').forEach(e => e.setAttribute('aria-pressed', false)); }
async function lens(k, stay) { if (k === 'highlight') { const x = isKept(); if (x && notes.under(x)) return CARD.openCard(x); const n = x ? await unkeep(x) : await keep(), more = n ? CARD.offer(n) : ''; $('.tip').innerHTML = more || 'Highlight removed'; if (S.snap === 'compact') { if (ROOM) { $('.words,.cnew', act)?.remove(); act.insertAdjacentHTML('beforeend', more); } snapTo('compact'); } if (S.snap !== 'compact' || ROOM) toast(x ? 'Highlight removed' : 'Kept'); return; }
  if (!K.on) {
    S.lens = k;
    body.innerHTML = '<div id="out">' + locked() + '</div>';
    if (!stay) snapTo('half');
    return;
  }
  if (!stay) { S.conView = null; reset(); }
  S.lens = sheet.dataset.lens = k; const b = B(), l = (b.asked ??= {})[S.s] ??= []; if (!l.some(r => r[0] === S.sel[0] && r[1] === S.sel[1])) { l.push([...S.sel]); saveBook(b); } $$('.lens:not(.h)').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === k)); body.classList.toggle('scr', big()); body.innerHTML = big() && k !== 'translate' ? bigq() + '<div id="out"></div>' : '<div id="out"></div>'; body.scrollTop = 0; (k === 'connect' && stay && S.conView === 'ai' ? LENS.explainLink : LENS[k])(); if (!stay && !big()) snapTo(S.snap === 'compact' || !S.snap ? ['half', 'full', 'screen'][S.openIn] : S.snap); }
const out = () => $('#out', body), here = (t, k) => S.t === t && S.kind === 'pass' && S.lens === k && out();
const pickRow = (kind, again) => `<div class="chips pick"><button class="chip" data-a="redraw" data-k="${kind === 'scene' ? kind : ''}">${again}</button>${SCENE.offer(kind, LEARN.picker(kind, ''))}</div>`;
// The drawn scene of a passage. `have` is the one kept on this device; without it a new one is asked for.
let sceneFailed = ''; // The passage whose drawing just failed, so that “Try again” asks for the scene again. Tapping Visualize goes back to the picture there was.
async function scene(t, have) {
  let v = have; if (!here(t, 'visualize')) return;
  if (!v) { out().innerHTML = wait('Drawing the scene'); try { v = await SCENE.ask(ctx()); if (!v.none && BOOKS[t.k.split('/')[0]]) await SCENE.keep(t.k, v); } catch (e) { if (here(t, 'visualize')) { if (e.code !== 'task') sceneFailed = t.k; out().innerHTML = fail(e); grow(); } return; } if (!here(t, 'visualize')) return; }
  const nothing = 'There isn’t a scene to see here.';
  if (v.none && (t.pic || t.viz)) { toast(v.caption || nothing); return LENS.visualize(); }
  out().innerHTML = (v.none ? `<p class="say">${esc(v.caption || nothing)}</p>` : `<div class="scn"></div>${v.caption ? `<p class="muted vcap">${esc(v.caption)}</p>` : ''}`) + pickRow('scene', 'Try another picture');
  if (!v.none) SCENE.put($('.scn', out()), v); grow();
}
const LENS = {
  async explain() { out().innerHTML = wait(); const t = S.t = await thread(); if (!t.ex) { t.ex = {}; await runEx(t); } else if (t.ex.err) runEx(t); else draws(t); },
  async translate() { out().innerHTML = wait(); const t = S.t = await thread(), whole = big(), sel = S.sel, ss = sents().filter(s => whole ? s.p === sents()[sentAt(sel[0])].p : s.z > sel[0] && s.a < sel[1]), exact = !whole && ss.length === 1 && (sel[0] > ss[0].a || sel[1] < ss[0].z), src = exact ? [{a: sel[0], z: sel[1]}] : ss, key = (whole ? 'W' : 'S') + S.lang, sel2 = `<label class="lsel">${whole ? 'The whole paragraph, in ' : 'In '}<select data-c="lang" aria-label="Translate into">${Object.entries(LANGS).map(([k, n]) => `<option value="${k}"${k === S.lang ? ' selected' : ''}>${n}</option>`).join('')}</select></label>`; t.tr ??= {};
    const show = (raw, end) => { if (!here(t, 'translate') || big() !== whole) return; const m = {}; for (const l of raw.split('\n')) { const x = l.match(/^\s*(\d+)\s*[|.)]\s*(.+)/); if (x) m[x[1]] = x[2]; else if (src.length === 1 && l.trim() && !/^\s*\d+\s*\|?\s*$/.test(l)) m[1] = l; } out().innerHTML = whole ? `${sel2}${src.map((s, i) => { const on = s.z > sel[0] && s.a < sel[1]; return `<button class="par${on ? ' on' : ''}" data-a="psel" data-n="${s.a}" aria-pressed="${on}"><span class="serif" lang="${S.lang}"><i>${esc(m[i + 1] || '…')}</i></span><small>${esc(text.slice(s.a, s.z))}</small></button>`; }).join('')}` : `<p class="say serif" lang="${S.lang}" style="font-size:19.5px">${src.map((_, i) => esc(m[i + 1] || '')).join(' ')}</p>${sel2}`; if (end) grow(); };
    if (t.tr[key]) return show(t.tr[key], 1); try { const r = await call('translate', {...ctx(), to: LANGS[S.lang], sents: src.map(s => text.slice(s.a, s.z))}, s => { show(s); grow(); }); t.tr[key] = r; keepT(t); show(r, 1); } catch (e) { if (here(t, 'translate')) { out().innerHTML = fail(e); grow(); } } },
  async visualize() { out().innerHTML = wait('Finding the picture in this'); const t = S.t = await thread(), want = S.kindOf || '', drawn = await SCENE.kept(t.k); S.kindOf = sceneFailed = '';
    // A drawn scene stays in front until another kind of picture takes its place.
    if (want === 'scene' || drawn && !want && !S.again) { S.again = ''; S.redrawn = null; return scene(t, want ? null : drawn); }
    let v = want ? null : t.pic || t.viz; const was = S.redrawn || (want && (t.pic || t.viz)); S.redrawn = null; if (!v) try { const book = B(), at = {s: S.s, a: S.sel?.[0], z: S.sel?.[1]}, about = quote(); const p = {...ctx(), again: S.again || '', want}; S.again = '';
      // A server from before these pictures knows only the older request.
      v = await call('draw', p).catch(e => { if (e.code !== 'task') throw e; return call('visualize', p); });
      if (drawn && v?.kind === 'none') { toast(v.caption || 'This passage can’t honestly be drawn that way.'); return scene(t, drawn); }
      if (want && v?.kind === 'none' && (t.pic || t.viz)) { toast(v.caption || 'This passage can’t honestly be drawn that way.'); v = t.pic || t.viz; }
      // Older versions of the app draw what is in `viz` and don't know the new kinds, so those have a place of their own.
      else { if (/^(tree|argument)$/.test(v?.kind)) t.pic = tidy(v); else { t.viz = v; delete t.pic; } keepT(t); SCENE.drop(t.k); if (v?.kind !== 'none') { if (was) await past.keep(t.k, 'pic', was); await past.log({y: 'pic', b: book.id, t: book.t, ...at, about, v}); S.ver = null; } } } catch (e) { if (was && !t.pic && !t.viz) t[/^(tree|argument)$/.test(was.kind) ? 'pic' : 'viz'] = was; if (here(t, 'visualize')) { out().innerHTML = fail(e); grow(); } return; } if (!here(t, 'visualize')) return; const vers = shownOf(t.k, 'pic', v); v = vers.v; const none = v.kind === 'none'; out().innerHTML = (none ? draw(v) : levels('v', {glance: v.caption || v.title, points: []}, {pic: sketch(v), full: draw(v)})) + vers.bar + pickRow(none ?  '' : v.kind, none ? 'Draw it anyway' : 'Try another picture'); bind(out(), v);
    const task = S.sel && S.sel[0] >= 0 && S.sel[0] < S.sel[1] && S.sel[1] <= endOfPage() && labelTask(v,quote());
    if (task) {
      const button = document.createElement('button');
      button.className = 'next';
      button.textContent = 'Practice a label';
      const source = quote();
      button.onclick = () => drill(dev,task.html,'<h3>' + esc(task.answer) + '</h3><blockquote class="serif">' + esc(source) + '</blockquote>');
      ($('.whole', out()) || out()).append(button);
    }
    grow(); },
  async connect() {
    S.conView = null;
    const t = S.t = await thread();
    if (!here(t,'connect')) return;
    out().innerHTML = wait('Finding nearby ideas');
    const me = B(), [a,z] = S.sel, section = S.s, phrase = quote();
    const query = toks(phrase);
    const saved = [], other = [], mine = [];
    for (const book of Object.values(BOOKS)) {
      if (book.away || (book !== me && !book.pos)) continue;
      const edge = book === me ? {s:section,o:a} : book.pos;
      const before = x => x.b === book.id && (x.s < edge.s || x.s === edge.s && x.z <= edge.o);
      for (const k of KEPT.filter(before)) {
        const q = toks(notes.words(k));
        saved.push({...k,q,set:new Set(q)});
      }
      const list = await paras(book,edge);
      const target = book === me ? mine : other;
      target.push(...rank(list,query,3));
    }
    if (!here(t,'connect')) return;
    const link = t.con?.b ? t.con : isKept() && notes.links(isKept())[0];
    const nearby = [link,...rank(saved,query,1),...rank(mine,query,1),...rank(other,query,1),...rank(mine,query,3)]
      .filter(x => x && BOOKS[x.b]).filter((x,i,l) => l.findIndex(y=>y.b===x.b && y.s===x.s && Math.abs(y.a-x.a)<55)===i).slice(0,4);
    S.nearby = nearby;
    out().innerHTML = '<div class="branches"><b class="serif">' + esc(phrase.length > 95 ? phrase.slice(0,95).replace(/\s+\S*$/, '') + '…' : phrase) + '</b>' +
      nearby.map((x,i) => {
        const shared = x.text.split(/\s+/).filter(w=>toks(w).some(k=>query.includes(k))).slice(0,2).map(w=>w.replace(/[,.:;!?]+$/, '')).join(' · ');
        return '<button data-a="nearby" data-n="'+i+'"><small>'+esc(x === link ? 'Connected' : x.id ? 'Kept' : x.b===me.id ? shared || 'Earlier' : BOOKS[x.b].t)+'</small><span class="serif">'+esc(x.id && notes.thoughts(x)[0]?.txt || x.text)+'</span></button>';
      }).join('') + '</div><button class="next" data-a="explainLink">' + (t.con?.b ? 'Show saved connection' : 'Find a connection with AI') + chev + '</button>';
    grow();
  },
  async explainLink() { S.conView = 'ai'; out().innerHTML = wait('Looking through what you’ve read'); const t = S.t = await thread(); if (!t.con) try { const c = ctx(), lim = limit(), me = B(), mine = (await paras(me, lim)).filter(p => p.s < S.s || p.z < S.sel[0] - 1200), other = []; for (const b of Object.values(BOOKS)) if (b.id !== me.id && b.pos && !b.away) other.push(...await paras(b, {s: b.pos.s, o: b.pos.o + 1500})); const saved = KEPT.filter(k => k.text.length > 30 && !(k.b === S.book && k.s === S.s && Math.abs(k.a - S.sel[0]) < 1200)).map(k => { const q = toks(k.text); return {b: k.b, s: k.s, a: k.a, z: k.z, text: k.text, q, set: new Set(q), kept: 1}; });
      if (!mine.length && !other.length && !saved.length) t.con = {none: 1, first: 1}; else { const {terms} = await call('terms', c), q = [...toks(c.passage), ...toks(terms.join(' '))], f = [...rank(saved, q, 4), ...rank(other, q, 7, 2), ...rank(mine, q, 6, 2)].filter((x, i, l) => l.findIndex(y => y.b === x.b && y.s === x.s && Math.abs(y.a - x.a) < 40) === i); if (!f.length) t.con = {none: 1}; else { const r = await call('connect', {...c, found: f.map(p => `${p.kept ? '(the reader highlighted this) ' : ''}From "${BOOKS[p.b]?.t || 'a kept note'}"${p.b === me.id ? ', earlier in this same book' : ''}: ${p.text}`)}), p = f[r.pick - 1]; t.con = p ? {b: p.b, s: p.s, a: p.a, z: p.z, text: p.text, why: r.why, differ: r.differ, kept: p.kept} : {none: 1}; } } if (!t.con.none) keepT(t); } catch (e) { if (here(t, 'connect')) { out().innerHTML = fail(e); grow(); } return; }
    if (!here(t, 'connect')) return; const c = t.con, k = isKept(); if (c.none) { const f = c.first; delete t.con; out().innerHTML = `<p class="say">${f ? 'Connect links this to things you’ve already read here. Read a little more, or open a second book, and it has something to work with.' : 'Nothing you’ve read here is close enough to this to be worth interrupting you.'}</p>`; grow(); return; }
    const b = BOOKS[c.b], ch = b ? chap(b, c.s, c.a) : ''; out().innerHTML = `<p class="say">${esc(c.why)}</p><button class="cite" data-a="source">${b ? cover(b) : ''}<span><span class="quote serif"><span>${esc(c.text)}</span></span><span class="src">${c.b === S.book ? 'Earlier in this book' : esc(b?.t || '')}${ch ? ', ' + esc(ch) : ''}</span></span></button><p class="muted">${esc(c.differ)}</p><div class="row-a">${b ? '<button class="quiet" data-a="source">Open that page</button>' : ''}<button class="quiet" data-a="keeplink">${linkTo(k, c) ? 'Link kept' : 'Keep the link'}</button></div>`; grow(); }
};
const parts = s => { const [a, q = ''] = s.split(/\n\s*-{3,}\s*(?:\n|$)/); return {a: a.replace(/\n-{1,3}$/, '').trim(), q: q.split('\n').map(x => x.replace(/^[\s\-•*\d.)]+/, '').trim()).filter(x => x.length > 5).slice(0, 2)}; };
const askForm = ph => `<form class="askf" data-f="ask"><input type="text" name="q" enterkeyhint="send" autocomplete="off" aria-label="${ph}" placeholder="${ph}"><button type="button" class="mic" data-a="mic" aria-label="Ask by voice">${I(IC.mic)}</button>${Who.user?.owner ? `<button type="button" class="mic" data-a="live" aria-label="Talk about it live">${I(IC.live)}</button>` : ''}<button class="send" aria-label="Send">${I(IC.up)}</button></form>`;
function shell(id, html) { const o = out(); let e = $('#' + id, o); if (!e) { o.insertAdjacentHTML('beforeend', `<div id="${id}"></div>`); e = $('#' + id, o); } if (e.h !== html) { e.h = html; e.innerHTML = html; } }
const qaHtml = (t, x, i) => `<div class="qa">${x.k ? '' : `<b>${esc(x.q)}</b>`}${x.err ? fail(x.err, 'reqa" data-n="' + i) : x.txt ? levels('q' + i, fromText(x.txt, mine()), {rich: s => rich(s, x.found), busy: !x.done, deeper: x === t.qa.at(-1)}) : wait()}</div>`;
function explainView(t) { const o = out(); if (!o) return; if ($('.wait', o) && !$('#x1', o)) o.innerHTML = ''; const e = t.ex, vers = e.done ? shownOf(t.k, 'ex', e) : {v: e, bar: ''}, v = levelsOf(vers.v), used = t.qa.map(x => x.q), k = isKept(), has = n => t.qa.some(x => x.k === n);
  shell('x1', e.err ? fail(e.err) : v ? levels('x', v, {rich: e.lv ? null : rich, busy: !e.done, deeper: !vers.old && !used.includes('Go deeper'), beside: e.done ? `<button class="chip" data-a="keepans" aria-pressed="${CARD.same(k, answer(t))}">${CARD.same(k, answer(t)) ? 'Kept' : 'Keep this answer'}</button>` : ''}) + vers.bar : wait());
  shell('x2', t.qa.map((x, i) => qaHtml(t, x, i)).join('')); const busy = t.qa.some(x => !x.done && !x.err);
  shell('x3', e.done && !busy ? `<ul class="pts">${fold('x.more', 'Other ways to look at this', `<div class="chips">${has('simpler') ? '' : '<button class="chip" data-a="more" data-k="simpler">Simpler</button>'}${has('example') ? '' : '<button class="chip" data-a="more" data-k="example">Give me an example</button>'}<button class="chip" data-a="ask4p" aria-expanded="${!!S.asking}">Saved prompts</button><button class="chip" data-a="exagain">Explain it again</button></div>${S.asking ? LEARN.promptChips('own4p') : ''}${S.sel && quote().split(/\s+/).length <= 3 && toks(quote()).length ? `<button class="next" data-a="termsel">“${esc(quote())}” in the book so far${chev}</button>` : ''}${(v?.next || []).filter(q => !used.includes(q)).map(q => `<button class="next" data-a="qq">${esc(q)}${chev}</button>`).join('')}`)}</ul>` : ''); if (e.done || e.err) { if (!$('#x4', o)) shell('x4', e.err ? '' : askForm('Ask anything about this')); } grow(); }
const answer = t => parts(t.ex?.txt || '').a;
const said = t => [t.ex?.txt && 'You: ' + parts(t.ex.txt).a, ...t.qa.filter(x => x.done).map(x => (x.k ? '' : 'Reader: ' + x.q + '\n') + 'You: ' + x.txt)].filter(Boolean).join('\n');
// The last step, after every point was opened: one answer more, about what was not said yet.
const DEEPER = 'Go one level deeper than what you said so far: what lies underneath it, and why. Say only what is new.';
async function askQ(q, t = S.t) { q = q.trim(); if (!q || !t) return; const x = {q}, under = S.sel && isKept(), book = B(), where = S.sel ? {from: 'pass', s: S.s, a: S.sel[0], z: S.sel[1], about: quote()} : {from: 'book', s: S.s, a: S.anchor}, before = said(t), c = ctx(), lim = limit(); t.qa.push(x); draws(t); scrollEnd(); const names = q.match(/\p{Lu}[\p{L}’'-]+/gu) || []; const list = await paras(B(), lim), found = rank(list, [...toks(q === 'Go deeper' ? before.slice(-800) : q), ...toks(names.join(' ')), ...(S.sel ? toks(c.passage).slice(0, 6) : [])], 8); x.found = found.sort((a, b) => a.s - b.s || a.a - b.a).map(({s, a, z}) => ({s, a, z})); await run(t, x, 'ask', {...c, q: q === 'Go deeper' ? DEEPER : q, said: before, found: found.map(p => p.text)}); if (x.done) past.log({y: 'q', b: book.id, t: book.t, ...where, q, txt: x.txt, found: x.found}); if (x.done && under && KEPT.includes(under)) { await notes.add(under.id, 'ask', {q, txt: x.txt, found: x.found}); if (S.view === 'reader') paint(); } return x; }
const scrollEnd = () => setTimeout(() => { const q = $$('.qa', body).at(-1); if (q) body.scrollTo({top: q.offsetTop - 12, behavior: calm ? 'auto' : 'smooth'}); }, 180);

/* ---------- other sheets ---------- */
const themes = () => { const on = COMFORT.auto ? 'auto' : S.theme, b = ([k, n], style = '') => `<button data-a="theme" data-k="${k}" aria-pressed="${on === k}"${style}>${n}</button>`, auto = ['auto', 'Auto']; return S.look === 'harbour' ? `<div class="sw">${L_().t.map(t => b(t, ` style="background:${t[2]};color:${t[3]}"`)).join('')}${b(auto, ' style="background:var(--now)"')}</div>` : `<div class="seg">${[...L_().t, auto].map(t => b(t)).join('')}</div>`; };
const voices = () => (LISTEN?.voices() || window.speechSynthesis?.getVoices?.() || []).filter(v => v.lang.slice(0, 2).toLowerCase() === (B()?.lang || 'en').slice(0, 2));
// A recap, or the words before a book: made in levels, saved, and opened again as it was. `old` is the row an earlier version of the app kept it in, as plain text.
async function levelsInto(el, kind, key, old, task, older, p, prove) {
  const id = S.book, ok = () => el.isConnected, show = (v, busy) => { if (!ok()) return; LEARN.fresh(); el.v = v; el.innerHTML = levels('r', v, {busy, link: x => LEARN.link(x, id), beside: (synth || window.AudioContext || window.webkitAudioContext) && !busy ? '<button class="quiet sm" data-a="hear">Listen</button>' : ''}); grow(); };
  const had = saved(kind, await db.get('ans', key))?.lv, was = had ? '' : await db.get('ans', old); if (had) had.points = await LEARN.real(id, had.points);
  if (had || typeof was === 'string' && was.trim()) return show(had || fromText(was, mine()));
  try { const text = s => s.trim() ? fromText(s, mine()) : null, v = await inLevels(task, await p(), {read: r => readLevels(r, prove, mine()), on: v => show(v, 1), older, old: text}); if (!v) throw new AiError('odd'); if (BOOKS[id]) putAns(key, {qa: [], lv: v}); show(v); }
  catch (e) { if (ok()) { el.innerHTML = fail(e, 'redo'); S.redo = () => { el.innerHTML = wait(); levelsInto(el, kind, key, old, task, older, p, prove); }; grow(); } }
}
async function streamInto(el, key, task, p, fmt = rich) { const complete = value => { el.innerHTML = fmt(value); grow(); };
  const c = await db.get('ans', key); const ok = () => el.isConnected; if (c) { if (ok()) { complete(c); } return c; } try { const r = await call(task, typeof p === 'function' ? await p() : p, s => { if (ok()) { el.innerHTML = fmt(s); grow(); } }); putAns(key, r); if (ok()) { complete(r); } return r; } catch (e) { if (ok()) { el.innerHTML = fail(e, 'redo'); S.redo = () => { el.innerHTML = wait(); streamInto(el, key, task, p, fmt); }; grow(); } } }
const lines = s => levels('k', fromLines(s));
const readText = async () => { const o = endOfPage(), t = text.slice(0, o); if (t.length > 2500 || !S.s) return t; const p = await db.sec(S.book, S.s - 1); return (p?.text.slice(-12000) || '') + t; };
async function compareSources(k) {
  if (!k?.link || !k.link.why || k.text === k.link.text) return;
  const sources = [];
  for (const x of [k,k.link]) {
    const b = BOOKS[x.b];
    if (!b || b.away || ![x.s,x.a,x.z].every(Number.isSafeInteger) || x.s < 0 || x.a < 0 || x.a >= x.z) return;
    const edge = x.b === k.b ? {s:k.s,o:k.a} : b.pos;
    if (x !== k && !b.seen?.[x.s] && !(edge && (x.s < edge.s || x.s === edge.s && x.z <= edge.o)) &&
        !KEPT.some(note => note.b === x.b && note.s === x.s && note.a === x.a && note.z === x.z)) return;
    const section = (await db.sec(x.b,x.s))?.text;
    if (!section || x.z > section.length || section.slice(x.a,x.z).replace(/\n/g,' ') !== x.text) return;
    sources.push(sourceHtml(b,section,x.a,x.z,sources.length ? 'Second passage' : 'First passage'));
  }
  return sources.join('');
}
const KINDS = {
  review: reviewCard,
  study() {
    put('', ['This chapter','So far'].map((label,i)=>'<h3>'+label+'</h3><div class="row-a"><button class="quiet" data-a="practice" data-whole="'+(i || '')+'">Quiz</button><button class="quiet" data-a="practice" data-cards="1" data-whole="'+(i || '')+'">Flashcards</button></div>').join(''));
  },
  makeCard(k) {
    put('', '<div class="practice"><h3>Review tomorrow</h3><p class="serif say">' + esc(k.text) +
      '</p><label class="grow-fld">Write a question or enter a phrase to hide<textarea rows="2" maxlength="500" id="prompt"></textarea></label>' +
      '<div class="actions"><button class="btn" data-a="saveCard">Save question</button><button class="quiet" data-a="saveCard" data-hide="1">Hide phrase</button></div></div>');
  },
  pass: passage,
  resume(a) { const n = a === 'intro'; put(`<div style="padding:2px 22px 4px"><p class="say" style="font-size:17px">${n ? 'New book. Want a one-minute way in?' : a.days > 1 ? `It’s been ${a.days} days. Want a quick recap?` : 'Want a quick recap before you go on?'}</p><div class="row-a" style="margin-top:12px"><button class="quiet" data-a="close">Just read</button><button class="btn" style="min-height:48px;font-size:16px" data-a="recap">${n ? 'Show me' : 'Catch me up'}</button></div></div>`, ''); },
  recap(a) { const b = B(), n = a === 'intro'; put('', `<h3>${n ? 'Before you start' : 'So far'}</h3><div id="rc">${wait()}</div><div class="actions"><p class="muted">${n ? 'No spoilers.' : `From what you’ve read, up to ${Math.round(frac(b) * 100)}%. Nothing ahead of you.`}</p><button class="btn" data-a="close">${n ? 'Start reading' : 'Keep reading'}</button></div>`); const el = $('#rc'), id = b.id, s = S.s, before = text.slice(0, endOfPage()), l = S.mine ? S.lang : '', at = n ? 0 : a.at ??= S.anchor;
    n ? levelsInto(el, 'before', `${id}/before/${mine()}`, `${id}/intro/${l}`, 'before', 'intro', async () => { let o = ''; for (const x of await db.secsOf(id, Math.min(5, b.lens.length))) if ((o += x.text).length > 9000) break; return {title: b.t, author: b.a, desc: b.d, opening: o, answerLang: answerLang()}; }) : levelsInto(el, 'sofar', `${id}/sofar/${s}/${at}/${mine()}`, `${id}/recap/${s}/${at}/${l}`, 'sofar', 'recap', async () => { const miss = []; for (let i = s - 1; i >= 0 && miss.length < 8; i--) if (b.lens[i] > 1500 && !b.sums?.[i]) miss.push(i); await Promise.allSettled(miss.map(i => sumFor(b, i))); return {title: b.t, author: b.a, chapter: chap(b, s, 0), soFar: soFar(b, s), before, answerLang: answerLang()}; }, x => proven(x.quote, [{s, a: 0, text: before}])); },
  end() { const b = B(), last = S.s === b.lens.length - 1, c = chap(b, S.s, S.anchor), n = !last && chap(b, S.s + 1, 0), ok = b.lens[S.s] > 1500; put('', `<h3>${last ? `You finished ${esc(b.t)}` : `End of ${c ? '“' + esc(c) + '”' : 'this chapter'}`}</h3>${ok && Who.user?.owner ? `<p class="lbl2">Worth carrying with you</p><div id="tk">${wait()}</div>` : ''}${ALONG?.ending() || ''}<div class="actions"><button class="btn" data-a="${last ? 'leave' : 'nextsec'}">${last ? 'Back to the library' : n && n !== c && n.length < 26 ? 'Next: ' + esc(n) : 'Next chapter'}</button>${last ? '' : LEARN.nextGuide(b, S.s)}${ok && K.on ? `<button class="next" style="border:0" data-a="study">Quiz or flashcards${chev}</button><button class="next" data-a="own">Say it in my own words${chev}</button>` : ''}</div>`); const el = $('#tk'); if (el) streamInto(el, `${b.id}/tk/${S.s}/${S.mine ? S.lang : ''}`, 'takeaways', {title: b.t, author: b.a, chapter: c, text, answerLang: answerLang()}, lines); },
  async quiz({cards=false, whole=false}={}) {
    const b = B(), section = S.s, end = endOfPage();
    put('', '<p class="lbl2" id="qzh">' + (cards ? 'Flashcards' : 'Check yourself') + '</p><div id="qz">' + wait('Finding passages') + '</div>');
    const el = $('#qz');
    try {
      const parts = [{s:section, text:text.slice(0,end).slice(-40000), start: Math.max(0,end-40000)}];
      if (whole && section) {
        const picks = [...new Set([0,Math.floor(section/2),section-1])];
        parts[0].start = Math.max(0,end-14000);
        parts[0].text = text.slice(parts[0].start,end);
        for (const i of picks) {
          const t = (await db.sec(b.id,i))?.text || '';
          parts.push({s:i, text:t.slice(-8400), start:Math.max(0,t.length-8400)});
        }
      }
      const key = b.id + '/quiz/' + section + '/' + (end === text.length ? 'end' : end) + '/' + (S.mine ? S.lang : '') + (whole ? '/all' : '');
      const source = x => {
        for (const part of parts) {
          const r = proofOf(x.quote,part.text);
          if (r) return {...x, quote:part.text.slice(...r), source:part.s, a:part.start+r[0], z:part.start+r[1]};
        }
      };
      let q = (await db.get('ans',key))?.map(source).filter(Boolean);
      if (!q?.length) {
        if (!el.isConnected) return;
        const result = await call('quiz',{title:b.t,author:b.a,chapter:whole ? 'So far' : chap(b,section,S.anchor),
          text:parts.reverse().map(p=>p.text).join('\n\n'),answerLang:answerLang()});
        q = result.questions.filter(x => x.options?.length > 1 && x.options[x.answer]).map(source).filter(Boolean).slice(0,3);
        if (!q.length) {
          if (el.isConnected) el.textContent = 'No matching passage yet. Try again after a few more pages.';
          return;
        }
        await putAns(key,q);
      }
      if (el.isConnected) { S.quiz = {q,i:0,right:0,cards,misses:[],book:b.id}; quizAt(); }
    } catch (e) { if (el.isConnected) { el.innerHTML = fail(e,'quiz'); grow(); } }
  },
  own() { put('', `<h3>In your own words</h3><p class="muted" style="margin-bottom:12px">Explain what you just read as if to a friend. You’ll hear what you got and what’s missing.</p><form data-f="own"><textarea name="q" rows="5" aria-label="Your explanation" placeholder="It’s about…"></textarea><div class="row-a"><button type="button" class="quiet" data-a="mic">${I(IC.mic, ' class="sm"')}Say it</button><button class="btn">Check it</button></div></form><div id="ow"></div>`); },
  ask(a) { S.sel || S.play || dark(); put('', `<div id="out">${wait()}</div>`); thread().then(t => { S.t = t; if (S.kind === 'ask') { askView(t); if (a?.voice) startRec(); } }); },
  type() { const o = (k, l, v) => `<div class="seg">${l.map((n, i) => `<button data-a="set" data-k="${k}" data-n="${i}" aria-pressed="${v === i}"${k === 'face' ? ` style="font-family:${FACES[L_().f[i]][1].replace(/'/g, '&#39;')}"` : ''}>${n[0]}</button>`).join('')}</div>`; put('', `<button class="li go" style="border:0;margin:-6px 0 8px" data-a="look"><span><b>Look</b></span><i>${L_().n}${chev}</i></button>${themes()}<div class="rng"><button data-a="size" data-n="-1" style="font-size:16px" aria-label="Smaller text">A</button><input type="range" min="15" max="29" value="${S.fs}" aria-label="Text size"><button data-a="size" data-n="1" style="font-size:26px" aria-label="Larger text">A</button></div>${o('face', L_().f.map(i => FACES[i]), S.face)}<p class="lbl">Line spacing</p>${o('lh', LHS, S.lh)}${PICS.setting()}<button class="li go" data-a="pd" data-k="reading"><span><b>More settings</b></span><i>${chev}</i></button>`); $('input', body).oninput = e => { S.fs = +e.target.value; layout(); saveSet(); }; },
  look() { put('', ME.back() + `<div class="lks">${Object.entries(LOOKS).map(([k, l]) => { const want = COMFORT.theme(k, S.theme), t = l.t.find(x => x[0] === want) || l.t[isDark(want) ? l.t.length - 1 : 0], f = FACES[l.f[0]][1].replace(/'/g, '&#39;'); return `<button data-a="setlook" data-k="${k}" aria-pressed="${S.look === k}"><span class="lk" style="background:${t[2]};color:${t[3]};font-family:${f}">Read it, then <i style="background:${k === 'ink' ? t[3] : l.mk};color:${k === 'ink' ? t[2] : '#1d1d1f'}">understand</i> it<u style="background:${k === 'ink' ? '#0a0a0a' : t[0] === 'night' ? '#24272b' : l.sh[0]}"></u></span><b>${l.n}</b><small>${l.d}</small></button>`; }).join('')}</div>${themes()}`); },
  note(a) { put('', `<h3>Note</h3><p class="say serif">${esc(a.t)}</p><div class="actions"><button class="quiet wide" data-a="tonote">Go to it in the book</button></div>`); },
  add() { const have = new Set(Object.values(BOOKS).map(b => b.art)); put('', `<h3>Add a book</h3><p class="muted" style="margin-bottom:14px">Any ebook file (EPUB) or PDF with real text. ${Who.user ? 'It goes to your other devices too.' : 'It stays on this device.'}</p><button class="btn" data-a="pick">Choose a file</button>${SAMPLES.some(s => !have.has(s.art)) ? `<h2 style="margin:26px 0 4px">Or a classic</h2><div class="rows">${SAMPLES.map((s, i) => have.has(s.art) ? '' : samp(s, i)).join('')}</div>` : ''}<p class="muted" style="margin-top:18px">Free ones: <a href="https://standardebooks.org" target="_blank" rel="noopener">Standard Ebooks</a> and <a href="https://www.gutenberg.org" target="_blank" rel="noopener">Project Gutenberg</a>.</p>`); },
  
  locked() { put('', locked()); }
};
function askView(t) { const o = out(); if (!o) return; if ($('.wait', o) && !$('#x2', o)) o.innerHTML = ''; const q = t.qa, busy = q.some(x => !x.done && !x.err); shell('x1', q.length ? '' : `<h3>${S.sel ? 'Ask about this sentence' : 'Ask about the book so far'}</h3>`); shell('x2', q.map((x, i) => qaHtml(t, x, i)).join('')); shell('x3', S.rec ? '' : q.length ? (S.play && !busy ? `<button class="btn" style="margin-top:18px" data-a="onward">${I(IC.play, ' width="18" height="18" fill="currentColor"')}Keep listening</button>` : '') : ['What just happened here?', 'Who’s who so far?', 'Why does this part matter?'].map(x => `<button class="next" data-a="qq">${x}${chev}</button>`).join('')); if (!$('#x4', o)) shell('x4', askForm(S.sel ? 'Ask about this' : 'Ask anything so far')); grow(); }
function quizAt() { const {q, i, right, cards} = S.quiz, el = $('#qz'), h = $('#qzh'), x = q[i]; if (!el) return; if (h) h.textContent = (cards ? 'Flashcards' : 'Check yourself') + (x ? ` · ${i + 1} of ${q.length}` : ''); if (!x && !S.quiz.done) { S.quiz.done = 1; const b = BOOKS[S.quiz.book]; past.log({y: 'review', b: b?.id, t: b?.t, n: q.length, right, l: q.map(x => ({q: x.q, ok: S.quiz.misses.some(m => m.q === x.q) ? 0 : 1}))}); } if (!x) { el.innerHTML = `<div class="practice"><p class="say">${right === q.length ? 'All of them. You’ve got this chapter.' : right ? `${right} of ${q.length}. The ones you missed are worth another look.` : 'None this time. Try the recap, then read the chapter’s last pages again.'}</p><div class="actions">${S.quiz.misses.length ? '<button class="btn" data-a="saveMisses">Review tomorrow (' + S.quiz.misses.length + ')</button>' : ''}<button class="next" data-a="own">Say it in my own words${chev}</button><button class="btn" data-a="close">Back to the book</button></div></div>`; grow(); return; }
  if (cards) {
    el.innerHTML = '<div class="practice"><h3 class="serif">' + esc(x.q) + '</h3><p class="muted">Try saying it aloud first.</p><div class="actions"><button class="btn" data-a="flip">Show answer</button></div></div>';
    body.scrollTop=0; grow(); return;
  }
  el.innerHTML = `<div class="practice"><h3 class="serif">${esc(x.q)}</h3><div class="opts">${x.options.map((o, n) => `<button data-a="ans" data-n="${n}">${esc(o)}</button>`).join('')}</div><div id="fb" aria-live="polite"></div></div>`; body.scrollTop = 0; grow(); }

/* ---------- listening ---------- */
const LISTEN = __APP__ && N?.listen ? listening(N.listen, {S, book: () => B(), books: () => BOOKS, sec: (id, n) => db.sec(id, n), text: () => text, chapIx, cover: b => cover(b), cloud: () => Who.user?.owner === true, toast: t => toast(t),
  sentence: () => sents()[S.play?.i], at: listenAt, word: (s, a, n) => { if (S.s === s) mark('say', [[a, a + n]]); }, on: on => { if (S.play && S.play.on !== on) { S.play.on = on; btnPlay(); } }, timer: () => SLEEP.choice, told: t => SLEEP.told(t), moved: listenMoved, reopen: listenAgain}) : null;
const synth = window.speechSynthesis; let lock, tok = 0; synth?.getVoices(); if (synth) synth.onvoiceschanged = () => {};
const voice = () => { const v = voices(); return v.find(x => x.voiceURI === S.voice) || v.find(x => /premium|enhanced|natural|neural/i.test(x.name)) || v.find(x => /google|siri|samantha|daniel/i.test(x.name)) || v.find(x => x.default) || v[0]; };
function listen() { COMFORT.spoil(); hush(); if (!synth && !window.AudioContext && !window.webkitAudioContext) return toast('This browser can’t read aloud.'); if (!sents().length) return; if (S.play) stop(); chrome(false); const i = sentAt(S.anchor), s = sents(); S.play = {i: s[i].a < S.anchor - 2 && s[i + 1] ? i + 1 : i, on: true}; $('#hint').hidden = true; $('#player').classList.remove('off'); resume(); const play = S.play; navigator.wakeLock?.request('screen').then(l => S.play === play ? lock = l : l.release()).catch(() => {}); }
function follow2() { const s = sents()[S.play.i]; mark('now', [[s.a, s.z]]); const pg = pageOf(s.a); if (!seen(pg)) go(pg); if (!S.kind) { const D = dev.getBoundingClientRect(), cur = new DOMMatrix(getComputedStyle(lift).transform).m42, bs = rects(s.a, s.z).filter(r => r.left >= D.left && r.left < D.right).map(r => r.bottom - D.top - cur), y = Math.max(0, Math.max(0, ...bs) + 26 - (H - $('#player').offsetHeight)); lift.style.transform = `translateY(${-y}px)`; pager.classList.toggle('up', y > 1); } }
function narrationChunk(first, list) {
  const start = list[first];
  if (!start || start.z - start.a > 500) return null;
  let last = first; const chapter = B().toc.find(c => c.s === S.s && c.o > start.a + 2)?.o ?? Infinity;
  while (list[last + 1] && list[last + 1].z - start.a <= 500 && list[last + 1].a + 2 < chapter) last++;
  return {first, last, text: text.slice(start.a, list[last].z)};
}

function prepareNarration(play, chunk) {
  const start = sents()[chunk.first].a;
  return narrationBuffer(play.audio, {
    book: S.book, mode: S.voice === 'kokoro' ? 'kokoro' : 'auto',
    cloud: Who.user?.owner === true,
    text: chunk.text, lang: B().lang || 'en', title: B().t.slice(0, 160),
    before: text.slice(Math.max(0, start - 320), start)
  }, play.abort.signal);
}

// The phone reads on: the page goes to where it is.
async function listenAt(s, a) { const p = S.play; if (!p || S.view !== 'reader') return; if (S.s !== s) { p.turning = true; try { if (!await renderSec(s)) return; layout(0); } finally { p.turning = false; } } if (S.play !== p) return; p.i = sentAt(a); mark('say', []); follow2(); }
// The place it reached after the page was gone. It is dated when it was read, so a later move on another device still wins.
async function listenMoved(b, p, at) { if (S.view === 'reader' && S.book === b.id) { if (S.play || S.ret) return; await renderSec(p.s); layout(p.o); return; } b.pos = p; b.opened = at; saveBook(b, 'pos', b.id, {t: at}); if (S.view === 'lib') lib(); }
async function listenAgain(id, s, a) { await openBook(id, null, {at: {s, o: a}, f() {}}); if (S.book !== id || S.view !== 'reader') return false; chrome(false); S.play = {i: sentAt(a), on: true}; $('#player').classList.remove('off'); btnPlay(); follow2(); return true; }

async function speakS() {
  const play = S.play, current = ++tok;
  if (!play?.on) return;
  const list = sents();
  if (!list[play.i]) return nextSecPlay();
  mark('say', []);
  follow2();
  if (SLEEP.ends(list[play.i].a)) return pause();
  if (!play.audio || !play.abort) return speakDevice(current);
  const saved = play.saved;
  play.saved = null;
  const reuse = saved && saved.section === S.s && saved.voice === S.voice && saved.i === play.i;
  const chunk = reuse ? saved.chunk : narrationChunk(play.i, list);
  if (!chunk) return speakDevice(current);
  const section = S.s, book = S.book;
  const active = () => current === tok && play.on && S.s === section && S.book === book;
  const waiting = play.prefetch;
  play.prefetch = null;
  const loading = setTimeout(() => {
    if (active()) toast('Preparing narration…');
  }, 1400);
  const buffer = reuse ? saved.buffer : await (waiting?.first === chunk.first ? waiting.result : prepareNarration(play, chunk));
  clearTimeout(loading);
  if (!active()) return;
  if (!buffer || play.audio.state !== 'running') return speakDevice(current);

  const source = play.audio.createBufferSource();
  const rate = S.rate, offsetSeconds = reuse ? saved.offset : 0;
  const started = play.audio.currentTime - offsetSeconds / rate;
  play.clip = {chunk, buffer, section, voice:S.voice, rate, started};
  source.buffer = buffer;
  source.playbackRate.value = rate;
  if (!play.gain) (play.gain = play.audio.createGain()).connect(play.audio.destination);
  source.connect(play.gain);
  play.source = source;
  source.onended = () => {
    cancelAnimationFrame(play.frame);
    source.disconnect();
    if (!active()) return;
    play.source = null;
    play.clip = null;
    play.i = chunk.last + 1;
    speakS();
  };
  try { source.start(0, offsetSeconds); } catch {
    play.clip = null;
    source.onended = null;
    source.disconnect();
    play.source = null;
    return speakDevice(current);
  }
  if (!S.voice && Who.user?.owner) prepareOfflineVoice();
  const next = narrationChunk(chunk.last + 1, list);
  if (next) play.prefetch = {first: next.first, result: prepareNarration(play, next)};

  // Gemini returns audio without word timings. Use sentence lengths to follow along.
  const start = list[chunk.first].a;
  const update = () => {
    if (!active()) return;
    const progress = (play.audio.currentTime - started) * rate / buffer.duration;
    const offset = start + Math.min(1, progress) * chunk.text.length;
    let i = play.i;
    while (i < chunk.last && list[i + 1].a <= offset) i++;
    if (i !== play.i) { play.i = i; follow2(); }
    play.frame = requestAnimationFrame(update);
  };
  play.frame = requestAnimationFrame(update);
}

function speakDevice(my) { const p = S.play, s = sents()[p.i]; if (!synth) { pause(); return toast('No reading voice is available.'); } const u = new SpeechSynthesisUtterance(text.slice(s.a, s.z)); const v = voice(); if (v) u.voice = v; u.lang = v?.lang || B().lang; u.rate = S.rate; u.onboundary = e => { if (my !== tok || e.name === 'sentence') return; const o = s.a + e.charIndex, w = word(o); mark('say', [w]); const pg = pageOf(o); if (!seen(pg)) go(pg); }; const t0 = Date.now(); u.onend = () => { if (my !== tok || !S.play?.on) return; if (Date.now() - t0 < 60 && s.z - s.a > 12) { if ((p.fast = (p.fast || 0) + 1) > 3) { pause(); toast('This device has no voice for this book’s language.'); return; } } else p.fast = 0; p.i++; speakS(); }; u.onerror = e => { if (my !== tok || /cancel|interrupt/.test(e.error)) return; pause(); toast('Reading aloud stopped. Tap play to go on.'); }; S.u = u; synth.speak(u); }
async function nextSecPlay() { const p = S.play; for (let n = S.s + 1; n < B().lens.length; n++) { if (B().lens[n] < 3) continue; p.turning = true; try { await goSec(n); } finally { p.turning = false; } if (S.play !== p) return; p.i = 0; if (sents().length) return speakS(); } pause(); }
function btnPlay() { const b = $('#pp'), on = S.play?.on; b.innerHTML = I(on ? IC.pause : IC.play); b.setAttribute('aria-label', on ? 'Pause' : 'Play'); SLEEP.playing(!!on); }
function cancelNarration(play) {
  play.abort?.abort();
  play.prefetch = null;
  cancelAnimationFrame(play.frame);
  if (play.source) {
    const clip = play.clip;
    const offset = (play.audio.currentTime - clip.started) * clip.rate;
    if (offset < clip.buffer.duration) play.saved = {...clip, offset, i:play.i};
    play.clip = null;
    play.source.onended = null;
    play.source.stop();
    play.source.disconnect();
    play.source = null;
  }
  synth?.cancel();
}
function pause() { tok++; if (S.play) { S.play.on = false; LISTEN ? LISTEN.pause() : cancelNarration(S.play); } btnPlay(); }
function resume() {
  const play = S.play;
  if (!play) return;
  hush();
  if (LISTEN) { play.on = true; btnPlay(); return LISTEN.play(); }
  ++tok;
  cancelNarration(play);
  play.audio = !S.voice || S.voice === 'kokoro' ? unlockNarration() : null;
  play.abort = play.audio ? new AbortController() : null;
  play.on = true;
  btnPlay();
  speakS();
}
function stop() { pause(); LISTEN?.stop(); lock?.release?.().catch?.(() => {}); lock = null; if (S.play && !S.kind) { lift.style.transform = ''; pager.classList.remove('up'); } S.play = null; SLEEP.off(); mark('now', []); mark('say', []); $('#player').classList.add('off'); }
let saying;
function hush() {
  saying?.abort();
  OVER.hush();
}
async function say(value, reset = () => {}) {
  hush();
  const owner = saying = new AbortController(), signal = owner.signal;
  const lang = S.mine ? S.lang : 'en', book = S.book, title = B()?.t || '';
  const audio = !S.voice || S.voice === 'kokoro' ? unlockNarration() : null;
  const words = value.replace(/\[[\d, ]+\]/g, '');
  try {
    let offset = 0;
    while (offset < words.length) {
      const rest = words.slice(offset);
      const cut = rest.length <= 500 ? rest.length : rest.lastIndexOf(' ', 500);
      const text = rest.slice(0, cut > 0 ? cut : 500);
      const buffer = audio && await narrationBuffer(audio, {
        book, mode:S.voice === 'kokoro' ? 'kokoro' : 'auto', cloud:!!Who.user?.owner,
        text, lang, title, before:words.slice(Math.max(0, offset - 320), offset)
      }, signal);
      if (signal.aborted) return;
      if (!buffer || audio.state !== 'running') {
        if (!synth) throw Error('No voice');
        const u = new SpeechSynthesisUtterance(rest);
        const voices = synth.getVoices().filter(v => v.lang.startsWith(lang));
        const selected = voices.find(v => v.voiceURI === S.voice) || voices.find(v => /premium|enhanced|natural/i.test(v.name)) || voices[0];
        if (selected) u.voice = selected;
        u.lang = lang;
        await new Promise((resolve, reject) => {
          u.onend = resolve;
          u.onerror = reject;
          signal.addEventListener('abort', () => { synth.cancel(); resolve(); }, {once:true});
          synth.speak(u);
        });
        return;
      }
      const source = audio.createBufferSource();
      source.buffer = buffer;
      source.connect(audio.destination);
      await new Promise(resolve => {
        const stop = () => { source.stop(); resolve(); };
        signal.addEventListener('abort', stop, {once:true});
        source.onended = () => {
          signal.removeEventListener('abort', stop);
          source.disconnect();
          resolve();
        };
        source.start();
      });
      if (signal.aborted) return;
      offset += text.length;
    }
  } catch {
    if (!signal.aborted) toast('Couldn’t play this voice');
  } finally {
    if (saying === owner) saying = null;
    reset();
  }
}
function dropRec() { S.rec?.cancel?.(); S.rec = null; }
async function startRec(target) { if (!Who.user?.owner && K.on) return toast("Type your question to use ChatGPT."); hush(); if (S.rec) return stopRec(); if (!navigator.mediaDevices || !window.MediaRecorder) return toast('This browser can’t record. You can type instead.'); if (!K.on) return open('locked', 'half'); const box = target || $('.askf', body);
  const [a, z] = S.sel || [firstOn(S.page), endOfPage()];
  const context = {
    title: B().t.slice(0, 160), lang: B().lang || 'en',
    before: text.slice(Math.max(0, a - 500), a),
    passage: text.slice(a, Math.min(z, a + 800))
  };
  const book = S.book, section = S.s, thread = S.t, kind = S.kind;
  const recording = S.rec = {target}; const vals = Array(24).fill(.05), w = document.createElement('div'); w.className = 'wave live'; w.innerHTML = '<span>' + '<i></i>'.repeat(24) + '</span><button type="button" class="chip" data-a="mic">Done</button>';
  try { let k = 0; const r = await recorder(l => { if (k++ % 4) return; vals.push(Math.min(1, l * 1.8 + .05)); vals.shift(); $$('i', w).forEach((e, i) => e.style.transform = `scaleY(${vals[i]})`); }); if (S.rec !== recording || !box?.isConnected) { r.cancel(); if (S.rec === recording) S.rec = null; return; } S.rec = Object.assign(r, {target, w, box, context, book, section, thread, kind}); box.before(w); box.hidden = true; r.onSilence(() => target || stopRec()); if (S.t && S.kind === 'ask') draws(S.t); grow(); } catch (e) { if (S.rec !== recording) return; S.rec = null; toast(/NotAllowed|Security/.test(e.name) ? 'The microphone is off for Gloss. Turn it on in your settings, or type instead.' : 'No microphone found. You can type instead.'); } }
async function stopRec() {
  const recording = S.rec;
  if (!recording?.stop) return;
  S.rec = null;
  recording.w.innerHTML = '<p class="muted">Writing down what you said…</p>';
  recording.w.classList.remove('live');
  const active = () => S.book === recording.book && S.s === recording.section &&
    S.kind === recording.kind && recording.box.isConnected &&
    (recording.target || S.t === recording.thread);
  try {
    const audio = await recording.stop();
    if (!active()) return;
    const {text: transcript} = await call('transcribe', {audio, ...recording.context});
    if (!active()) return;
    recording.w.remove();
    recording.box.hidden = false;
    if (!transcript) {
      toast('I didn’t catch that. Try again, or type it.');
      if (S.t) draws(S.t);
    } else if (recording.target) {
      const input = $('textarea', recording.target);
      if (input) input.value = (input.value ? input.value + ' ' : '') + transcript;
    } else {
      const answer = await askQ(transcript, recording.thread);
      if (S.play && answer?.done && active()) say(answer.txt);
    }
  } catch (error) {
    if (active()) toast(error.message || 'That didn’t work.');
  } finally {
    recording.w.remove();
    recording.box.hidden = false;
  }
}

/* ---------- adding and removing books ---------- */
async function addFiles(fs, extra) { let last; for (const f of fs) { toast(`Opening ${extra?.t || f.name.replace(/\.(epub|pdf)$/i, '')}…`); await new Promise(r => setTimeout(r, 30)); try { const buf = await f.arrayBuffer(), id = await hashOf(buf); const b = BOOKS[id]; if (b && !b.away) { last = id; continue; } const p = isPdf(buf) ? await parsePdf(buf, f.name, at => toast(`Opening ${f.name.replace(/\.pdf$/i, '')}, ${at}…`)) : await parseEpub(buf); if (b) { await sync.fill(b, {start: p.book.start, toc: p.book.toc, idx: p.book.idx, lens: p.book.lens}, p); last = id; continue; } Object.assign(p.book, {id, added: Date.now(), cover: p.cover}, p.cover ? await measure(p.cover) : {}, extra || {}); BOOKS[id] = p.book; try { await db.addBook(id, p, [...meta.forget(id), ...sync.row('book', id, {add: 1})]); } catch (e) { delete BOOKS[id]; throw e; } sync.added(id); last = id; } catch (e) { toast(e.name === 'QuotaExceededError' ? 'This device is out of space for books.' : e.message || 'That file didn’t open.'); console.warn(e); return; } } if (last) { navigator.storage?.persist?.(); $('#toast').hidden = true; closeSheet(); if (S.view !== 'reader') { BOOKS[last].opened ??= Date.now(); saveBook(BOOKS[last]); view('lib'); openBook(last, $('.hero .cover')); } } }
// A book that a friend shared, as it came from the server (unpacked by pack.js). It is then a book like any other.
async function addShared(c, p) {
  const b = BOOKS[c.book];
  if (b) { if (b.away) await sync.fill(b, p.book, p); return BOOKS[c.book]; }
  const book = {id: c.book, t: c.t, a: c.a, d: c.d || '', lang: c.lang || 'en', added: Date.now(), ...p.book, ...(p.cover ? {cover: p.cover, ...await measure(p.cover)} : {})};
  BOOKS[book.id] = book;
  try { await db.addBook(book.id, {...p, book}, [...meta.forget(book.id), ...sync.row('book', book.id, {add: 1})]); } catch (e) { delete BOOKS[book.id]; throw e; }
  sync.added(book.id); X.lib();
  return book;
}
$('#file').onchange = e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) addFiles(f); };
dev.addEventListener('dragover', e => e.preventDefault()); dev.addEventListener('drop', e => { e.preventDefault(); const f = [...e.dataTransfer.files].filter(f => /\.(epub|pdf)$/i.test(f.name)); if (f.length) addFiles(f); });
window.launchQueue?.setConsumer(async p => { if (p.files.length) addFiles(await Promise.all(p.files.map(f => f.getFile()))); });

/* ---------- actions ---------- */
// What was made before this one stays, one step back.
const shownOf = (of, part, cur) => { const l = past.versions(of, part), n = l.length + 1, at = S.ver?.k === of + part ? clamp(S.ver.at, 0, n - 1) : n - 1; return {v: at < n - 1 ? l[at].v : cur, old: at < n - 1, bar: past.verBar(n, at).replace('<div', `<div data-k="${esc(of + part)}" data-at="${at}"`)}; };
const reask = t => { t.ex = null; LENS.explain(); };
const A = {
  ver(b) { const e = b.closest('.ver'); S.ver = {k: e.dataset.k, at: +e.dataset.at + +b.dataset.n}; const y = body.scrollTop; S.kind === 'guide' ? LEARN.repaint() : LENS[S.lens](); body.scrollTop = y; $(`.ver [data-n="${b.dataset.n}"]:not(:disabled),.ver button:not(:disabled)`, body)?.focus({preventScroll: true}); },
  async exagain() { const t = S.t; await past.keep(t.k, 'ex', {txt: t.ex.txt, ...(t.ex.lv ? {lv: t.ex.lv} : {})}); S.ver = null; reask(t); },
  graphShow() { showMap(); }, graphMap() { showMap({key:graphState?.key?.startsWith('p-') ? graphState.key : '',go:true,from:graphState?.from}); },
  graphWords() { const k = graphState.key; showGraph(k.startsWith('tag-') ? undefined : k); },
  graphAt(b) { const k = KEPT.find(k => k.id === b.dataset.id), from = S.view === 'reader' ? S.book : ''; if (!k) return; graphState = {key:keyOf(k),start:0,map:true,go:true,from}; S.item = ''; const was = S.view; closeSheet(); if (was === 'reader') { if (S.play) stop(); view('kept'); } },
  mapBack() { const id = graphState.from; graphState = graph = null; if (BOOKS[id]) openBook(id); else kept(); },
  graphList() {
    graphState = graph = null;
    kept();
    $('[data-a=graphShow]').focus();
  },
  graphJump(b) { showGraph(b.dataset.key); },
  graphNext() { showGraph(graphState.key,graphState.start+4); },
  graphPrev() { showGraph(graphState.key,graphState.start-4); },
  async graphSource() {
    // The graph may be drawn again while the book comes down, so the place is held, not the object.
    const key = graphState.key, x = graph.nodes.get(key)?.source;
    if (!x || !BOOKS[x.b] || (BOOKS[x.b].away && !await bring(x.b))) return;
    const section = (await db.sec(x.b,x.s))?.text;
    if (graphState?.key !== key || S.kind || S.view !== 'kept' || !BOOKS[x.b]) return;
    if (!section || x.a < 0 || x.a >= x.z || x.z > section.length ||
        section.slice(x.a,x.z).replace(/\n/g,' ') !== x.text) return toast('Couldn’t locate this passage in the book');
    S.ret = null;
    openBook(x.b,null,{at:{s:x.s,o:x.a},f() { light(x.a,x.z); S.lens = null; open('pass','compact'); }});
  },
  hear(b) {
    const reset = () => { b.textContent = 'Listen'; };
    if (saying) { hush(); reset(); return; }
    if (S.play?.on) pause();
    b.textContent = 'Stop';
    say(allText($('#rc').v), reset);
  },
  explainLink() { LENS.explainLink(); }, deeper: () => askQ('Go deeper'), point(b) { if (toggle(b, body)) LEARN.opened(b.dataset.id); grow(); setTimeout(() => reveal(b, body), 190); }, box(b) { openBox(b); grow(); },
  nearby(b) { const x = S.nearby[+b.dataset.n]; if (BOOKS[x.b]) jump({b:x.b,s:x.s,o:x.a,z:x.z}); },
  async contrast(button) {
    const own = KEPT.find(x => x.id === button.dataset.id), k = {...own, link: notes.links(own).find(x => x.id === button.dataset.n) || own.link};
    const sources = await compareSources(k);
    if (!button.isConnected) return;
    if (!sources) return toast('Couldn’t verify both passages in what you’ve read');
    const quotes = [k,k.link].map(x => '<blockquote class="serif">' + esc(x.text) + '</blockquote>').join('');
    drill(dev,'<h3>How do these two passages differ?</h3>' + quotes,
      '<h3>Saved connection</h3><p>' + esc(k.link.why) + '</p>' + sources);
  },
  makeCard(b) { open('makeCard','full',KEPT.find(k => k.id === b.dataset.id)); },
  async saveCard(b) {
    const k = S.arg, input = $('#prompt'), phrase = input.value.trim(), hide = b.dataset.hide;
    if (!phrase || (hide && (!k.text.includes(phrase) || phrase === k.text))) {
      input.focus(); return toast(hide ? 'Copy a few words from this passage' : 'Enter a question');
    }
    const card = {q:hide ? k.text.split(phrase).join('______') : phrase, kept:k.id, s:k.s,
      options:[hide ? phrase : k.text], answer:0, quote:k.text, why:''};
    try {
      await putAns(k.b + '/review/kept-' + k.id, schedule(card,false));
      closeSheet(); toast('Saved for tomorrow');
    } catch { toast('Couldn’t save. Try again.'); }
  },
  nextPractice,
  review() { practice = null; queue = [...$('#reviewSlot').cards]; if (queue.length) open('review','full'); },
  choices() { reviewCard('choices'); },
  reveal(b) {
    reviewCard('answer');
    if (b.dataset.n != null) $('.practice .muted').textContent = (+b.dataset.n === queue[0][1].answer ? 'That’s right' : 'Take another look');
  },
  async saveMisses(b) {
    const {book,misses} = S.quiz;
    b.disabled = true;
    try {
      await Promise.all(misses.map(x => saveMiss(book,x)));
      b.textContent = 'Saved for tomorrow';
      if (S.view === 'lib') refreshReview();
    } catch { b.disabled = false; toast('Couldn’t save. Try again.'); }
  },
  async grade(b) {
    const current = queue, [id,v] = current[0];
    $$('.practice button').forEach(el => el.disabled = true);
    try {
      await putAns(id, {...schedule(v, !!b.dataset.got), seen:true, retired:!!b.dataset.retire});
      refreshReview();
      if (current !== queue || S.kind !== 'review') return;
      if (!b.dataset.retire) marks.push({b: id.slice(0,16), q: v.q, ok: b.dataset.got ? 1 : 0});
      current.shift();
      if (current.length) reviewCard(); else closeSheet();
    } catch { toast('Couldn’t save. Try again.'); $$('.practice button').forEach(el => el.disabled = false); }
  },
  v: b => { pastOn = false; view(b.dataset.v); }, open: b => openBook(b.dataset.id, b), book: b => open('book', 'half', b.dataset.id), add: () => open('add', 'half'), pick: () => $('#file').click(),
  async sample(b) { const s = SAMPLES[+b.dataset.n], have = Object.values(BOOKS).find(x => x.art === s.art); if (have) return openBook(have.id); toast(`Opening ${s.t}…`); try { const r = await fetch(`/samples/${s.f}.epub`); if (!r.ok) throw 0; const buf = await r.arrayBuffer(); await addFiles([{name: s.f + '.epub', arrayBuffer: async () => buf}], {art: s.art, t: s.t, a: s.a, d: s.d}); } catch (e) { console.warn(e); toast('You need a connection to get this one.'); } },
  async rm(b) { if (!b.sure) { b.sure = 1; b.textContent = b.dataset.all ? 'Tap again to remove it everywhere. Your notes stay.' : Who.user ? 'Tap again. You can download it later.' : 'Tap again to remove. Your notes stay.'; return; } const id = b.dataset.id; clearTimeout(pend[id]); delete pend[id]; delete moved[id]; await sync.remove(id, b.dataset.all || !BOOKS[id].file); freeCover(id); forget(id); closeSheet(); view('lib'); },
  async install() { installer.prompt(); await installer.userChoice; installer = null; lib(); },
  close: closeSheet, leave, recap: () => snapTo('half'), recapnow: () => open('recap', 'half', {}), lens: b => lens(b.dataset.k), retry: () => S.kind === 'pass' ? (S.lens === 'visualize' && sceneFailed === S.t?.k && (S.kindOf = 'scene'), S.lens === 'explain' ? reask(S.t) : LENS[S.lens]()) : 0, redo: () => S.redo?.(),
  word() { light(...S.tapw); S.lens = null; passage(); lens('explain'); }, more(b) { const t = S.t, x = {k: b.dataset.k, q: b.textContent}, p = {...ctx(), said: parts(t.ex.txt).a}; t.qa.push(x); run(t, x, b.dataset.k, p); scrollEnd(); }, qq: b => askQ(b.textContent), reqa(b) { const t = S.t, x = t.qa.splice(+b.dataset.n, 1)[0]; x.k ? (t.qa.push(x), run(t, x, x.k, {...ctx(), said: parts(t.ex.txt).a})) : x.p ? (t.qa.push(x), run(t, x, 'custom', {...ctx(), name: x.q, instruction: x.p})) : askQ(x.q, t); },
  ref(b) { const t = S.t, i = $$('.qa', out()).indexOf(b.closest('.qa')), f = t.qa[i]?.found?.[+b.dataset.n]; if (f) { stop(); jump({b: S.book, s: f.s, o: f.a, z: f.z}); } },
  async keepans() { const t = S.t; await CARD.keepAnswer(isKept() || await keep(), {q: 'Explain this', txt: answer(t), lv: t.ex.lv || null}); paint(); draws(t); },
  redraw(b) { const t = S.t; S.redrawn = t.pic || t.viz; S.again = b?.dataset.k || (t.pic || t.viz)?.kind || ''; delete t.pic; t.viz = undefined; LENS.visualize(); }, source() { const c = S.t.con; if (BOOKS[c.b]) { stop(); jump({b: c.b, s: c.s, o: c.a, z: c.z}); } },
  async keeplink(b) { const c = S.t.con, k = isKept() || await keep(), l = linkTo(k, c); if (!l) await notes.add(k.id, 'link', {why: c.why, b: c.b, s: c.s, a: c.a, z: c.z, text: c.text, t: BOOKS[c.b]?.t || ''}); else if (l.id === 'link') { delete k.link; await putKept(k); } else await notes.drop(l.id); paint(); b.textContent = l ? 'Keep the link' : 'Link kept'; },
  askKept() {
    selected(dev,()=>KEPT,()=>BOOKS,answerLang(),async(k,restore)=>{
      const scroll = $('#kept').scrollTop;
      S.ret = {restore:()=>{view('kept'); $('#kept').scrollTop=scroll; restore()}};
      await openBook(k.b,null,{at:{s:k.s,o:k.a},f(){
        light(k.a,k.z);
        $('#pill').textContent = 'Back to answer';
      }});
    }, (q,rows) => past.log({y:'q', from:'kept', q, lv:{glance:rows[0].claim, points:rows.map(({claim,quote,k}) => ({t:claim, d:'', q:quote, b:k.b, s:k.s, a:k.a+k.text.indexOf(quote), z:k.a+k.text.indexOf(quote)+quote.length}))}}));
  },
  async back() {
    if (S.ret?.restore) {
      const {restore} = S.ret;
      stop(); closeSheet(); dark(); S.ret = null; $('#pill').hidden = true;
      $('#reader').classList.remove('away');
      return restore();
    }
    const r = S.ret; $('#pill').hidden = true; if (S.play) stop(); closeSheet(); dark(); hold(r.open); await fade(async () => { S.book = r.book; S.ret = null; $('#reader').classList.remove('away'); $('#tt').textContent = B().t; await renderSec(r.s); layout(r.o); }); if (r.sel) { light(...r.sel); if (!onPage().length) go(pageOf(r.sel[0]), false); S.lens = null; if (r.kind === 'pass') { open('pass', 'compact'); lens(r.lens || 'explain', true); S.tall = r.tall; snapTo(r.snap || 'half'); } } else if (r.kind === 'ask') open('ask', 'half'); if (/^(guide|map|term|recap|item)$/.test(r.kind)) { open(r.kind, r.snap || 'half', r.arg); if (r.snap === 'full') { S.tall = r.tall; snapTo('full'); } return; } hold(null); if (!r.sel && r.kind !== 'ask') dark(); },
  tonote() { const a = S.arg; jump({b: S.book, s: a.s, o: a.o}); }, nextsec() { closeSheet(); goSec(S.s + 1); }, quiz: () => open('quiz', 'full'), study: () => open('study','half'),
  practice(b) { open('quiz','full',{cards:!!b.dataset.cards,whole:!!b.dataset.whole}); },
  flip() {
    const x = S.quiz.q[S.quiz.i];
    $('#qz').innerHTML = '<div class="practice"><h3 class="serif">' + esc(x.q) + '</h3><p class="say">' + esc(x.options[x.answer]) + '</p>' + (x.why ? '<p class="card-why">' + esc(x.why) + '</p>' : '') +
      '<button class="qsrc serif" data-a="proof">“' + esc(x.quote) + '”<small class="go">Open in the book ›</small></button><div class="actions"><div class="row-a"><button class="quiet" data-a="rateCard">Again</button><button class="btn" data-got="1" data-a="rateCard">Got it</button></div></div></div>';
    grow();
  },
  rateCard(b) { if (b.dataset.got) S.quiz.right++; else missed(S.quiz.q[S.quiz.i]); A.nextq(); }, own: () => open('own', 'full'),
  ans(b) { const z = S.quiz, x = z.q[z.i], n = +b.dataset.n, ok = n === x.answer; if (!z.tried) { z.tried = 1; if (ok) z.right++; else missed(x); } b.classList.add(ok ? 'y' : 'n'); if (!ok) { b.disabled = true; $('#fb').innerHTML = '<p class="say">Not that one. Have another go.</p>'; grow(); return; } $$('.opts button', body).forEach(o => o.disabled = true); $('#fb').innerHTML = `<p class="card-why">${esc(x.why)}</p><button class="qsrc serif" data-a="proof">“${esc(x.quote)}”<small class="go">Open in the book ›</small></button><div class="actions"><button class="btn" data-a="nextq">${z.i < z.q.length - 1 ? 'Next question' : 'Finish'}</button></div>`; grow(); setTimeout(() => $('#fb')?.scrollIntoView({behavior: calm ? 'auto' : 'smooth', block: 'nearest'}), 300); },
  nextq() { S.quiz.i++; S.quiz.tried = 0; quizAt(); }, proof() { const x = S.quiz.q[S.quiz.i]; jump({b:S.book,s:x.source,o:x.a,z:x.z}); },
  theme: b => { const k = b.dataset.k; if (k === 'auto') { COMFORT.follow(S.look, dev.dataset.theme); look(S.look); } else look(S.look, k); KINDS[S.kind](); saveSet(); }, setlook: b => { look(b.dataset.k); saveSet(); }, expand: () => snapTo(big() ? S.prev || 'half' : 'screen'),
  psel(b) { const s = sents()[sentAt(+b.dataset.n)]; light(s.a, s.z); if (!onPage().length) go(pageOf(s.a), false); const y = body.scrollTop; $$('.par', body).forEach(p => { p.classList.toggle('on', p === b); p.setAttribute('aria-pressed', p === b); }); body.scrollTop = y; },
  size: b => { S.fs = clamp(S.fs + +b.dataset.n, 15, 29); $('input', body).value = S.fs; layout(); saveSet(); }, set: b => { S[b.dataset.k] = +b.dataset.n; if (b.dataset.k === 'pics') PICS.changed(); repaint(); layout(); saveSet(); },
  type: () => open('type', 'half'), toc: () => open('toc', 'half'), ask: () => open('ask', 'half'), listen, voice() { pause(); const s = sents()[S.play.i]; if (s) light(s.a, s.z); open('ask', 'half', {voice: 1}); }, mic: b => { const f = b.closest('[data-f=own]') || S.rec?.target; startRec(f || undefined); }, onward() { closeSheet(); setTimeout(() => { if (S.play) resume(); }, 320); },
  pp: () => S.play.on ? pause() : resume(), rew() { if (LISTEN) return LISTEN.back(); const p = S.play; cancelNarration(p); p.saved = null; p.i = Math.max(0, p.i - 1); p.on ? resume() : follow2(); }, rate: b => { const r = [1, 1.2, 1.5, 1.8, .8]; S.rate = r[(r.indexOf(S.rate) + 1) % 5]; b.textContent = S.rate + '×'; saveSet(); if (S.play.on) resume(); }, stop,
  mark() { const b = B(), l = b.marks ??= [], i = l.findIndex(k => k.s === S.s && seen(pageOf(k.o))), k = i >= 0 ? l.splice(i, 1)[0] : {s: S.s, o: S.anchor, t: text.slice(S.anchor, S.anchor + 60).replace(/\s+\S*$/, '').replace(/\n/g, ' ')}; if (i < 0) l.push(k); saveBook(b, 'mark', `${b.id}/${k.s}.${k.o}`, i < 0 ? {} : {del: 1}); foot(); },
  item(b) { if (!WIDE) return open('item', 'half', b.dataset.id); S.item = S.item === b.dataset.id ? '' : b.dataset.id; const y = $('#kept').scrollTop; kept(); $('#kept').scrollTop = y; }, toitem(b) { const k = KEPT.find(x => x.id === b.dataset.id); S.ret = null; openBook(k.b, null, {at: {s: k.s, o: k.a}, f() { light(k.a, k.z); S.lens = null; open('pass', 'compact'); }}); }, async rmitem(b) { const k = KEPT.find(x => x.id === b.dataset.id), n = CARD.sure(k); if (n !== true) { b.textContent = `Tap again. ${n === 1 ? 'What you added to it goes' : `The ${n} things you added go`} too.`; return; } await unkeep(k); closeSheet(); if (S.view === 'kept') kept(); },
};
const ME = setup({S, $, N, I, IC, chev, prefs: () => ({LANGS, look: L_().n, voices: voices(), lang: B()?.lang || 'en', wide: WIDE, books: Object.values(BOOKS), margins: COMFORT.marginRow()}), open, toast, body, put, grow, closeSheet, view, flush, books: () => Object.values(BOOKS)}); Object.assign(KINDS, ME.KINDS); Object.assign(A, ME.A, {far() { const f = S.far; S.far = null; $('#toast').hidden = true; if (f && S.view === 'reader') jump({b: S.book, s: f.s, o: f.o}, false); }});
const CARD = cards({together: k => MARGIN?.row(k) || '', made: (k, y, o) => { const at = {b: k.b, t: k.t, s: k.s, a: k.a, z: k.z, about: k.text}; if (y === 'ask') past.log({y: 'q', from: 'pass', ...at, ...o}); if (y === 'pic') past.log({y: 'pic', ...at, v: o.v}); }, S, $, IC, I, body, chev, put, open, grow, toast, jump, openBook, light, view, wait, fail, rich, locked: () => locked(), books: () => BOOKS, kept: () => KEPT, keptAgain: () => again(kept, $('#kept')), unkeep, putKept, place: placeIn, soFar, chap, cover, answerLang, lang: () => mine(), calm});
Object.assign(KINDS, CARD.KINDS); Object.assign(A, CARD.A);
const MAP = graphs({$, IC, I, calm, account: () => Who.user?.acct || '', toast, kept: () => KEPT, books: () => BOOKS, state: () => graphState, openItem: id => open('item', 'half', id), openSource: x => { graph = network(KEPT,BOOKS); A.graphSource(); }, onlyTag: t => { onlyTag(t); A.graphList(); }}); Object.assign(A, MAP.A);
// From the history the way back leads to it, and to the entry that was open.
const pastBack = () => { const id = S.kind === 'past' ? S.arg : '', y = $('#kept').scrollTop; S.ret = {restore() { pastOn = true; view('kept'); $('#kept').scrollTop = y; if (id) open('past', 'half', id); }}; };
const PAST = past.setup({S, $, IC, I, body, put, grow, open, toast, books: () => BOOKS, rich, lang: () => mine(), again: () => again(kept, $('#kept')), showAll(on) { pastOn = on; graphState = graph = null; closeSheet(); kept(); $('#kept').scrollTop = 0; $(on ? '#kept .pdone' : '#kept [data-a=past]')?.focus({preventScroll: true}); },
  openGuide(x) { pastBack(); openBook(x.b, null, {f() { $('#pill').textContent = 'Back to History'; open('guide', 'half', {k: x.k}); }}); },
  openAt(x) { if (!BOOKS[x.b]) return toast('This book isn’t on this device any more.'); pastBack(); openBook(x.b, null, {at: {s: x.s, o: x.a}, f() { if (x.z > x.a) light(x.a, x.z); $('#pill').textContent = 'Back to History'; }}); }}); Object.assign(A, PAST.A); Object.assign(KINDS, PAST.KINDS);
const LEARN = learn({past, shownOf, S, $, $$, IC, I, chev, open, put, grow, closeSheet, snapTo, toast, jump, stop, wait, fail, rich, B, books: () => BOOKS, kept: () => KEPT, place: placeIn, ctx, quote, pageOf, seen, answerLang, putAns, run, scrollEnd, openBook, view, light, calm, locked: () => locked(), saveSettings: k => db.many([...setRows(), ...sync.row('set', k)])});
const PICK = picker({S, $, $$, books: () => BOOKS, frac, open, put, grow, redraw: () => again(lib, $('#lib'))}); Object.assign(KINDS, PICK.KINDS); Object.assign(A, PICK.A);
const SHELF = shelf({S, $, $$, I, IC, chev, dev, books: () => BOOKS, frac, open, put, grow, toast, find: PICK, together: b => SHARED_?.row(b) || ''}); Object.assign(KINDS, SHELF.KINDS); Object.assign(A, SHELF.A);
Object.assign(KINDS, LEARN.KINDS); Object.assign(A, LEARN.A, {
  term() { const [a] = S.tapw, w = text.slice(...S.tapw); open('term', 'half', {w, exact: name(a, w)}); }, termsel() { const w = quote(); open('term', 'half', {w, exact: name(S.sel[0], w)}); },
  ask4p() { S.asking = !S.asking; draws(S.t); }, own4p(b) { const p = LEARN.byKey(b.dataset.k), t = S.t, x = {q: p?.n, p: p?.t}; if (!p) return; S.asking = 0; t.qa.push(x); run(t, x, 'custom', {...ctx(), name: p.n, instruction: p.t}); scrollEnd(); }
});
const SLEEP = sleeper({S, $, put, open, closeSheet, toc: () => B().toc, sentence: () => sents()[S.play?.i], pause: () => pause(), resumed: () => S.play && follow2(), engine: LISTEN});
Object.assign(KINDS, SLEEP.KINDS); Object.assign(A, SLEEP.A);
A.units = () => { COMFORT.units(); foot(); }; Object.assign(A, COMFORT.A);
// Contents, search in the book, and the way back after a jump.
const PICS = pictures({S, $, dev, flow, db, B, books: () => BOOKS, K, Who, call, putAns, answerLang, chapName: (b, s, o) => chap(b, s, o), open, put, grow, closeSheet, jump, toast, chev, saveSet, calm, relayout: () => layout(), page: {P: () => P, end: () => lastOn() >= S.pages - 1 ? text.length : Math.max(0, firstOn(lastOn() + 1) - 1)}, offsets: {
  lineEnd(z) { const e = text.indexOf('\n', z); return e < 0 ? text.length : e; },
  rectBefore(at) { let o = Math.min(at, text.length) - 1; while (o > 0 && /\s/.test(text[o])) o--; return rects(o, o + 1).at(-1); },
  // The gaps between paragraphs from here on, as far as a picture may drift from what it shows.
  after(at) { const out = []; for (let i = 0; i < blocks.length; i++) { if (i && blocks[i].a <= at) continue; const top = o => { let e = loc(solid(o))[0]; while (e && e.parentNode !== flow) e = e.parentNode; return e; }, e = top(blocks[i].a), before = i ? top(blocks[i - 1].a) : null; if (!i || !e || !before || e === before) continue; out.push({el: e, before, at: blocks[i].a}); if (/^H\d$|^HEADER$/.test(e.tagName) || blocks[i].a - at > 2200) break; } const last = blocks.at(-1); if (last && (!out.length || last.a <= at)) { let e = loc(solid(last.a))[0]; while (e && e.parentNode !== flow) e = e.parentNode; if (e && last.a <= at) out.push({el: e.nextSibling, before: e, at: text.length}); } return out; }}}); Object.assign(KINDS, PICS.KINDS); Object.assign(A, PICS.A); EXP.push('plate'); NAMES.plate = 'Picture'; NAMES.pictures = 'Pictures';
const FIND = finder({S, $, chev, esc, db, open, put, grow, closeSheet, toast, jump, stop, light, dark, B, books: () => BOOKS, kept: () => KEPT, place: placeIn, frac, chapIx, bulb: LEARN.bulb, seen, pageOf, guide: LEARN.contents, mates: i => ALONG?.chapter(i) || ''});
Object.assign(KINDS, FIND.KINDS); Object.assign(A, FIND.A);
// A capital in the middle of a sentence makes it a name, so "Will" is not looked for as "will".
const name = (a, w) => /^\p{Lu}/u.test(w) && /[\p{L}\p{N},;]\s+$/u.test(text.slice(Math.max(0, a - 4), a));
function leaveCall() {
  LIVE.drop();
  dev.classList.remove('calling');
  layout();
}
const LIVE = calls({S, $, I, toast, calm, thread: () => S.sel || S.play ? thread() : (dark(), thread()), ask: () => S.turned ? closeSheet() : open('ask', 'half'), start: () => call('talk', ctx()), save: t => keepT(t),
  look: async q => rank(await paras(B(), limit()), toks(q), 6).map(p => p.text.slice(0, 900)),
  hint: () => `(The reader has just called. Greet them in one short sentence that shows you know ${S.sel ? 'which sentence they marked' : 'where they are in the book'}, and ask what is on their mind.)`}); Object.assign(A, LIVE.A, {live() { if (S.play) pause(); open('live', 'half'); }}); addEventListener('pagehide', () => { if (S.kind === 'live') closeSheet(); });
const locked = () => N ? '<p class="say">Sign in to ChatGPT to get answers.</p><button class="quiet wide" data-a="pd" data-k="answers">Sign in to ChatGPT</button>' : '<p class="say">Sign in to ChatGPT in the Gloss app on your iPhone or iPad.</p>';
const FORMS = {ask(f) { const i = f.elements.q, q = i.value; i.value = ''; i.blur(); askQ(q); }, async own(f) { const q = f.elements.q.value.trim(); if (!q) return; document.activeElement?.blur(); const el = $('#ow'), b = B(); el.innerHTML = '<div class="gap"></div>' + wait(); grow(); try { const t = await readText(); await call('check', {title: b.t, author: b.a, chapter: chap(b, S.s, S.anchor), text: t, q, answerLang: answerLang()}, s => { if (el.isConnected) { el.innerHTML = '<div class="gap"></div>' + rich(s); grow(); } }); } catch (e) { el.innerHTML = '<div class="gap"></div>' + fail(e, 'x'); } setTimeout(() => el.scrollIntoView?.({behavior: 'smooth', block: 'nearest'}), 200); },
};
Object.assign(FORMS, ME.FORMS, LEARN.FORMS, SHELF.FORMS, FIND.FORMS, CARD.FORMS); dev.addEventListener('submit', e => { e.preventDefault(); FORMS[e.target.dataset.f]?.(e.target); });
const CH = {pic(v) { if (!v) return; if (S.kind === 'guide') return LEARN.pic(v); S.kindOf = v; LENS.visualize(); }, lang(v) { S.lang = v; if (v === 'en') S.mine = 0; saveSet(); if (S.kind === 'pass') LENS.translate(); else repaint(); }, voice(v) { S.voiceChosen = true; S.voice = v; saveSet(); if (S.play?.on) resume(); }, scope(v) { OUT.pick(v); }, note: (v, e) => CARD.type(v, e)};
Object.assign(CH, SHELF.CH);
dev.addEventListener('change', e => CH[e.target.dataset.c]?.(e.target.value, e.target)); dev.addEventListener('input', e => { if (e.target.dataset.c === 'note') CH.note(e.target.value, e.target); if (e.target.closest('.askf')) e.target.closest('.askf').classList.toggle('has', !!e.target.value.trim()); });
async function fade(f) { const r = $('#reader'); if (!calm) await r.animate([{opacity: 1}, {opacity: 0}], {duration: 130, fill: 'forwards'}).finished; await f(); r.getAnimations().forEach(a => a.cancel()); if (!calm) r.animate([{opacity: 0}, {opacity: 1}], {duration: 210}); }
dev.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && A[b.dataset.a]) A[b.dataset.a](b, e); }); dev.addEventListener('contextmenu', e => { if (!e.target.closest('input,textarea,pre')) e.preventDefault(); });
/* ---------- reading together (docs/TOGETHER.md) ---------- */
const X = {S, $, $$, I, IC, chev, esc, dev, sheet, head, body, pager, calm, put, open, grow, toast, closeSheet, snapTo, view, jump, openBook, light, dark, quote, go, seen, pageOf, firstOn, rects, drift, at, mark, clamp, cover, frac, chap, chapIx, flush, addFiles, corner: () => ME.corner(), words,
  B, books: () => BOOKS, text: () => text, anchor: () => S.anchor, room: () => ROOM, wide: () => WIDE, P: () => P, W: () => W, H: () => H, side, lastOn, reading, chrome, signIn: () => open('me', 'half'), lib: () => S.view === 'lib' && again(lib, $('#lib')), paint: () => S.view === 'reader' && !S.sel && paint(), native: N, people: () => PEOPLE, kept: () => keptHere()};
TOG.start({toast, books: () => BOOKS, native: N, add: addShared}); PEOPLE = people(X); SHARED_ = sharing(X); MARGIN = margins(X); ALONG = along(X);
for (const m of [PEOPLE, SHARED_, MARGIN, ALONG]) { Object.assign(KINDS, m.KINDS); Object.assign(A, m.A); Object.assign(FORMS, m.FORMS); Object.assign(CH, m.CH); Object.assign(NAMES, m.NAMES); EXP.push(...(m.EXP || [])); }
import {setup as takeOut} from './export.js';
const OUT = takeOut({S, $, open, put, grow, toast, body, kept: () => KEPT, books: () => BOOKS}); Object.assign(KINDS, OUT.KINDS); Object.assign(A, OUT.A);
drag($('#scrub'), {start(p) { COMFORT.aim(p.clientX); }, move(a, b, p) { COMFORT.aim(p.clientX); return true; }, end(dx, dy, vx, vy, p, e) { COMFORT.release(e.type === 'touchcancel'); }});
addEventListener('keydown', e => { if (e.key === 'Escape') { if (S.kb) document.activeElement?.blur(); else if (big()) snapTo(S.prev || 'half'); else if (S.kind) closeSheet(); else if (S.play) stop(); else if (S.view === 'reader') leave(); return; } if (S.view !== 'reader' || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; const d = {ArrowRight: 1, ArrowLeft: -1, PageDown: 1, PageUp: -1}[e.key], u = {ArrowDown: 1, ArrowUp: -1}[e.key]; if (d && reading()) next(d); if (e.key === 'Enter' && !S.kind && e.target === pager) pickSent(S.anchor); if (u && S.kind === 'pass' && S.snap === 'compact') { e.preventDefault(); const s = sents(), n = s[clamp(sentAt(S.sel[u > 0 ? 1 : 0] - (u > 0 ? 1 : 0)) + u, 0, s.length - 1)]; pickSent(n.a); if (!seen(pageOf(n.a))) { go(pageOf(n.a)); bar(); } } });
import {setup as overview} from './overview.js';
const OVER = overview({S, $, $$, B, books: () => BOOKS, chev, body, open, put, grow, toast, wait, fail, locked: () => locked(), place: placeIn, passed: LEARN.passed, pageOf, answerLang, putAns, quiet: () => { if (S.play?.on) pause(); saying?.abort(); }, room: () => ROOM, calm});
Object.assign(KINDS, OVER.KINDS); Object.assign(A, OVER.A); EXP.push('overview'); NAMES.overview = 'Overview';
// A trackpad turns pages with two fingers. One push is one turn.
let wx = 0, wt = 0; pager.addEventListener('wheel', e => { if (!ROOM || !reading()) return; const n = Date.now(); if (n - wt > 260) wx = 0; wt = n; if (wx === null) return; wx += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : 0; if (Math.abs(wx) > 50) { next(Math.sign(wx)); wx = null; } }, {passive: true});

import {setup as importer} from './import.js';
const IMPORT = importer({S, $, dev, open, put, grow, closeSheet, toast, wait, books: () => BOOKS, kept: () => KEPT, chapter: chap, shown() { graphState = graph = null; S.item = ''; clearFilters(); }});
Object.assign(KINDS, IMPORT.KINDS); Object.assign(A, IMPORT.A); EXP.push('import'); NAMES.import = 'Bring in highlights';
/* ---------- what the other devices did ---------- */
// Opens a book that is only on the shelf here. It comes from the account, and he can go on with something else meanwhile.
async function bring(id) { const b = BOOKS[id]; S.want = id; const say = () => S.want === id && toast(`Getting ${b.t}${sync.st.down[id] > .02 ? `, ${Math.round(sync.st.down[id] * 100)}%` : '…'}`); say(); const t = setInterval(say, 700); try { await sync.fetchBook(id); } catch (e) { if (S.want === id) toast(e.name === 'QuotaExceededError' ? 'This device is out of space for books.' : e.code === 'none' ? 'This book is still on its way from your other device. Open Gloss there for a moment.' : e.code === 'net' ? 'You need a connection to get this book.' : e.message.length > 20 ? e.message : 'This book didn’t arrive. Try again in a moment.'); return false; } finally { clearInterval(t); } if (S.want !== id) return false; S.want = ''; $('#toast').hidden = true; return !BOOKS[id]?.away; }
const again = (f, el) => { const y = el.scrollTop, x = $('.shelf', el)?.scrollLeft; f(); el.scrollTop = y; if (x) $('.shelf', el).scrollLeft = x; };
let libraryAccount = Who.user?.acct;
const LIB = {books: () => BOOKS, kept: () => KEPT, native: N?.account, flush, who() { TOG.who();
    if (libraryAccount !== Who.user?.acct) {
      libraryAccount = Who.user?.acct;
      if (S.play && LISTEN) stop();
      MAP.stop(); graphState = graph = null; pastOn = false;
      clearFilters();
      for (const dialog of $$('dialog.drill[open]')) dialog.close();
      if (practice) closeSheet();
      LEARN.forget();
      FIND.forget();
      DAILY.forget();
      if (S.ret?.restore) { S.ret = null; $('#pill').hidden = true; }
      S.item = '';
      plan.bound = null;
      plan.occupied = false;
      if (S.view === 'kept') kept();
      else $('#kept').replaceChildren();
    }
    if (N) plan.run('status').then(() => ME.show()).catch(() => {}); if (S.view === 'lib') again(lib, $('#lib')); ME.show(); }, answer(id) { PICS.took(id); if (id.includes('/review/') && S.view === 'lib') setTimeout(refreshReview, 0); if (S.t?.k !== id) TH.delete(id); }, filled(id) { forget(id); },
  changed(x) { if ((x.lib || x.gone?.length) && S.view === 'lib' && !PICK.wait()) again(lib, $('#lib')); if ((x.kept || graphState && (x.lib || x.gone?.length)) && S.view === 'kept' && !S.kind) {
      const field = $('.gSearch input');
      if (field && field === document.activeElement) {
        const {value,selectionStart,selectionEnd} = field;
        again(kept,$('#kept'));
        const next = $('.gSearch input');
        if (next) {
          next.value = value;
          next.oninput();
          next.focus({preventScroll:true});
          next.setSelectionRange(selectionStart,selectionEnd);
        }
      } else if (!typing()) again(kept, $('#kept'));
    } if (x.page && S.view === 'reader') { if (!S.sel) paint(); foot(); } if (x.meta) SHELF.refresh(); if (x.kept && S.kind === 'item' && !typing()) CARD.again(); ME.show(); },
  // A newer place for the book that is open. The page stays where it is, and he can go there with one tap.
  place(b, p) { if (S.view !== 'reader' || S.book !== b.id || S.at?.s === p.s && S.at.o === p.o) return; const d = frac(b, p); S.far = p; if (S.ret || Math.abs(d - frac(b, {s: S.s, o: S.anchor})) < .002) return; toast(`Your other device is at ${Math.round(d * 100)}%`, '<button data-a="far">Go there</button>'); },
  gone(id) { clearTimeout(pend[id]); delete pend[id]; delete moved[id]; forget(id); if (S.ret?.book === id) { S.ret = null; $('#pill').hidden = true; } if (S.view === 'reader' && S.book === id) { stop(); closeSheet(); S.ret = null; S.book = null; view('lib'); toast('This book was removed on another device. Your notes stay.'); } else if (S.kind === 'book' && (S.arg?.id || S.arg) === id) closeSheet(); },
  set: {get: k => S[k], own: () => [...(S.fresh ? [] : SHARED.filter(k => S[k] !== {look: 'clear', theme: 'paper', face: 0, lh: 1, rate: 1, pauseEnd: 1, mine: 0, pics: -1}[k])), ...promptKeys()],
    ok: (k, v) => isPrompt(k) ? okPrompt(v) : ({look: () => Object.hasOwn(LOOKS, v), theme: () => /^(paper|white|dusk|night)$/.test(v), lang: () => Object.hasOwn(LANGS, v), rate: () => [.8, 1, 1.2, 1.5, 1.8].includes(v), face: () => [0, 1, 2].includes(v), lh: () => [0, 1, 2].includes(v), pauseEnd: () => v === 0 || v === 1, mine: () => v === 0 || v === 1, pics: () => [0, 1, 2].includes(v)})[k]?.() === true,
    put(o) { const {look: l, theme: t, ...r} = o; if (l || t) look(l || S.look, t, true); Object.assign(S, r); noted(); $('[data-a=rate]').textContent = S.rate + '×'; layout(); if (['type', 'look', 'me'].includes(S.kind)) repaint(); if (S.kind === 'prompts' && S.arg?.edit === undefined && Object.keys(r).some(isPrompt)) KINDS.prompts(S.arg); return setRows(); }}};

import {setup as daily} from './themes.js';
const DAILY = daily({S, $, open, put, grow, closeSheet, toast, chev, books: () => BOOKS, kept: () => KEPT, putAns}); Object.assign(KINDS, DAILY.KINDS); Object.assign(A, DAILY.A); EXP.push('today'); NAMES.today = 'Today’s review';
/* ---------- size, start ---------- */
// In the app iOS takes the keyboard off innerHeight too. A turn while typing needs the whole height.
const tall = () => { const h = document.documentElement.clientHeight; return innerWidth >= 700 && h >= 600 && typing() ? Math.max(innerHeight, h) : innerHeight; };
function size() { const p = document.createElement('div'); p.style.cssText = 'position:fixed;padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom)'; document.body.append(p); const c = getComputedStyle(p), t = parseFloat(c.paddingTop) || 0, bt = parseFloat(c.paddingBottom) || 0; p.remove(); const was = [W, ROOM, WIDE].join(); W = innerWidth; H = tall(); ROOM = W >= 700 && H >= 600; WIDE = ROOM && W >= 1000 && W > H * 1.05; P = WIDE ? W / 2 : W; Z = !ROOM ? 1 : WIDE ? clamp(P / 590, 1, 1.12) : clamp(W / 760, 1.04, 1.22); const same = was === [W, ROOM, WIDE].join();
  // A page is about 30 letters m wide, which is 60 to 68 characters.
  const m = !ROOM ? W > 700 ? Math.round((W - 620) / 2) : W < 380 ? 24 : W > 420 ? 32 : 27 : Math.round(Math.max(WIDE ? P * .072 : 56, (P - 31 * Math.max(19, S.fs) * Z) / 2)), pad = ROOM ? Math.round(Math.max(W * .05, (W - 1200) / 2)) : W > 760 ? Math.round((W - 700) / 2) : 24;
  const v = {'--W': W, '--H': H, '--P': P, '--mn': m, '--hero': ROOM ? clamp(H * (WIDE ? .35 : .33), 240, 400) : clamp(H * .37, 208, 330), '--m': COMFORT.margin(m, P), '--pad': pad, '--st': Math.max(12, t), '--t': t, '--sb': Math.max(10, bt - 8)}; for (const k in v) dev.style.setProperty(k, v[k] + 'px'); dev.classList.toggle('room', ROOM); dev.classList.toggle('duo', WIDE);
  if (!same) { dev.classList.add('still'); requestAnimationFrame(() => requestAnimationFrame(() => dev.classList.remove('still'))); if (S.view === 'lib') lib(); if (S.view === 'pals') SHARED_.view(); if (S.view === 'kept') { if (S.kind === 'item' && WIDE) { S.item = S.arg; closeSheet(); } else { kept(); if (!graphState && !WIDE && S.item && !S.kind) open('item', 'half', S.item); } } }
  if (!same && S.kind === 'pass') passage(); if (!same && ['type', 'me'].includes(S.kind)) repaint(); layout(); if (S.kind) snapTo(S.snap); }
let rz; const typing = () => S.kb || /INPUT|TEXTAREA/.test(document.activeElement?.tagName); 
// The keyboard changes the height and must not move the text. Turning the iPad changes the width and always counts.
const resized = () => { if (!typing() || innerWidth !== W) size(); }; let rn = 0; addEventListener('resize', () => { clearTimeout(rz); if (innerWidth !== W && Date.now() - rn > 200) { rn = Date.now(); resized(); } rz = setTimeout(() => { if (innerWidth !== W || innerHeight !== H) resized(); }, 120); });
addEventListener('focusout', () => setTimeout(() => { if (!typing() && (innerWidth !== W || innerHeight !== H)) size(); }, 350));
let told = false; const keys = k => { if (Math.abs(k - S.kb) < 20) return; S.kb = k > 80 ? k : 0; scrollTo(0, 0); if (S.kind) { snapTo(S.snap); if (S.kb) setTimeout(() => document.activeElement?.scrollIntoView?.({block: 'nearest'}), 60); } };
visualViewport?.addEventListener('resize', () => { if (!told) keys(Math.max(0, (ROOM && typing() && innerWidth === W ? H : innerHeight) - visualViewport.height)); }); visualViewport?.addEventListener('scroll', () => S.kb && scrollTo(0, 0));
document.addEventListener('visibilitychange', () => { if (document.hidden) { past.stopped(false); if (S.play?.on && !LISTEN) pause(); } });
$('#cl').innerHTML = I(IC.x); $('#tabs .corner').outerHTML = ME.corner();
$('#bar .row').innerHTML = [['toc', 'list', 'Contents'], ['type', 'type', 'Text'], ['listen', 'listen', 'Listen'], ['ask', 'ask', 'Ask']].map(b => `<button class="ic" data-a="${b[0]}">${I(IC[b[1]])}${b[2]}</button>`).join('');
$('#top').innerHTML = `<button class="ic" data-a="leave" aria-label="Library">${I(IC.back)}</button><span id="tt"></span><button class="ic" id="bm" data-a="mark" aria-label="Bookmark this page">${I(IC.mark)}</button>`;
$('#player').innerHTML = `<button class="pb" data-a="rew" aria-label="Back one sentence">${I(IC.rew)}</button><button class="pb" id="pp" data-a="pp"></button><button class="pb" data-a="rate" aria-label="Speed">1×</button><button class="pb" data-a="sleep"></button><button class="pb" data-a="stop">Done</button><button class="pb ask" data-a="voice">${I(IC.mic)}Ask</button>`;
SLEEP.paint();
(async () => {
  const q = new URLSearchParams(location.search), si = q.get('signin'); if (q.has('signedin')) sync.stay(); if (q.has('join')) SHARED_.arrive(q.get('join')); if (location.search) history.replaceState(null, '', '/');
  try { const [set, own, bs, ks, h, facts] = await Promise.all([db.get('kv', 'set'), db.get('kv', 'prompts'), db.all('books'), db.all('kept'), db.get('kv', 'hinted'), db.under('kv', 'meta:'), notes.load()]); Object.assign(S, set, own);
    // The old picker could only choose system voices. Keep the old setting on
    // disk until the reader chooses a voice or saves new preferences.
    if (!set?.voiceChosen && !['device','kokoro'].includes(S.voice)) S.voice = '';
    S.fresh = !set; BOOKS = Object.fromEntries(bs.map(b => [b.id, b])); KEPT = ks; S.hinted = h || 0; COMFORT.start(set); const stale = meta.load(facts, BOOKS); if (stale.length) db.many(stale.map(id => ['kv', 'meta:' + id, undefined])).catch(() => {}); } catch { toast('This browser is blocking storage, so books can’t be saved. Private windows do this.'); }
  if (!S.lang) { const l = (navigator.languages || ['en']).map(x => x.slice(0, 2)).find(x => x !== 'en' && LANGS[x]); S.lang = l || 'es'; } $('[data-a=rate]').textContent = S.rate + '×'; look(LOOKS[S.look] ? S.look : 'clear', S.theme, true); noted(); view('lib'); size();
  // A signed-in reader can have the resume prompt open when the book font arrives.
  // Refresh the count without moving a selection behind an action sheet.
  document.fonts?.addEventListener('loadingdone', () => {
    if (S.view === 'reader' && (!S.kind || S.kind === 'resume')) layout();
  });
  if (q.has('shared')) { const c = await caches.open('shared'), r = await c.match('/shared-book'); if (r) { await c.delete('/shared-book'); addFiles([new File([await r.blob()], decodeURIComponent(r.headers.get('x-name') || 'book.epub'))]); } }
  if (si && words(si)) { S.meSay = words(si); open('me', 'half'); } else if (sync.moved()) toast('This account has its own library here. Your other books are safe in the first one.');
  sync.start(LIB).catch(e => {
    console.warn(e);
    if (!sync.st.info && !sync.st.ready) { sync.st.storageBlocked = true; LIB.who(); }
  }).finally(() => LISTEN?.boot());
  if (!__APP__ && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  if (N) { N.keyboard(k => { told = true; keys(k); for (const t of [60, 250, 500]) setTimeout(() => S.kb && scrollTo(0, 0), t); }); await Promise.race([Promise.all([document.fonts.ready, N.edges(resized)]), new Promise(r => setTimeout(r, 900))]); requestAnimationFrame(() => requestAnimationFrame(N.ready)); N.arrivals(async f => { if (!f) return toast('That file didn’t open.'); if (S.view === 'reader') { stop(); closeSheet(); S.ret = null; view('lib'); } await addFiles([f]); }); }
})();
if (__MAC__) {
  // The menu bar does what a click in the page would do.
  const size = n => { S.fs = clamp(n, 15, 29); layout(); saveSet(); if (S.kind === 'type') repaint(); };
  macWindow({$, flush, menu: {
    add: () => $('#file').click(),
    find: () => { if (S.view !== 'reader') return toast('Open a book to search in it.'); open('toc', 'half'); const b = $('[data-a=gsearch]', head); if (b && b.getAttribute('aria-expanded') !== 'true') b.click(); $('input[name=q]', head)?.focus(); },
    larger: () => size(S.fs + 1), smaller: () => size(S.fs - 1), actual: () => size(19),
    help: async () => (server() || location.origin) + '/support', privacy: async () => (server() || location.origin) + '/privacy'
  }});
}
if (__DRIVE__ || !__APP__ && location.hostname === 'localhost') Object.assign(window, {S, A, proofOf, BOOKS: () => BOOKS, go, at, rects, sents, sentAt, pageOf, light, open, snapTo, closeSheet, goSec, next, shown, lastOn, side, rng, text: () => text, COMFORT, look, pickSent, view, layout, addFiles, dbx: db, sync, Who, onPage, st, H: () => H, kept: () => KEPT, TH, meta, MAP, past, notes, TOG, MARGIN, ALONG, PEOPLE, PICS});
// The checks of the Mac app make the on-device voice read once, to see that it does.
if (__DRIVE__) window.narrationBuffer = narrationBuffer;
