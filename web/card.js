// One highlight and everything under it. The same card opens from the page and from Kept: the passage, then what was added to it, in the order it was added.
// One line for each thing, and a tap opens it in place. The row at the bottom adds something; while it does, the form takes its place.
import * as db from './store.js'; import * as notes from './notes.js'; import {esc} from './covers.js';
import {call, inLevels, K, AiError, paras, rank, toks} from './ai.js'; import {draw, sketch, tidy, bind} from './viz.js';
import {levels, fold, readLevels, fromText, allText, openTo, isOpen, state, shut, reset} from './levels.js'; import {lead} from './text.js';

const ADD = [['say', 'Thought'], ['tag', 'Tag'], ['ask', 'Ask'], ['pic', 'Picture'], ['link', 'Connect']], ASKS = ['Explain this', 'Why does it matter?', 'Give me an example'];
const short = (s, n) => s.length > n ? s.slice(0, n).replace(/\s+\S*$/, '') + '…' : s;

export function setup({made, S, $, IC, I, body, chev, put, open, grow, toast, jump, openBook, light, view, wait, fail, rich, locked, books, kept, keptAgain, unkeep, putKept, place, soFar, chap, cover, answerLang, lang, calm}) {
  Object.assign(IC, {say: 'M4 20h4.500L19 9.500l-4.500-4.500L4 15.500z|M12.500 7l4.500 4.500', tag: 'M4 4h8l8.500 8.500-8 8L4 12z|M8.300 8.200v.1', pic: IC.visualize, link: IC.connect});
  // `mode` is the form that is open, `edit` the thought it changes, and `trail` the highlights he came through.
  let id = '', mode = '', edit = '', near = [], trail = [], sure = 0; const busy = new Map();
  const find = i => kept().find(k => k.id === i), now = () => find(id), sheet = () => S.kind === 'item', root = () => sheet() ? $('.card', body) : $('#kept .card'), inside = q => { const e = root(); return e && $(q, e); }, book = k => books()[k.b], title = x => books()[x.b]?.t || x.t || 'Another book';
  const at = (x, k) => x.b === k.b && x.s === k.s && x.a < k.z && x.z > k.a, icon = n => `<i class="ci">${I(IC[n])}</i>`, b = (a, x, t) => `<button class="chip" data-a="${a}" data-n="${esc(x.id)}">${t}</button>`, del = (x, t = 'Delete') => `<button class="chip cdel" data-a="cdrop" data-n="${esc(x.id)}">${t}</button>`, chips = (...l) => `<div class="chips">${l.filter(Boolean).join('')}</div>`;

  // ---------- one line of the thread ----------
  const LINE = {
    say: x => fold('c.' + x.id, icon('say') + `<span class="ct long">${esc(x.txt)}</span>`, chips(b('cedit', x, 'Edit'), del(x))),
    ask(x) { const v = x.lv || fromText(x.txt, lang()), cite = s => rich(s, x.found).replaceAll('data-a="ref"', `data-a="cref" data-x="${esc(x.id)}"`); return fold('c.' + x.id, icon('ask') + `<span class="ct">${esc(x.q)}</span>`, levels('a.' + x.id, v, {rich: x.lv ? null : cite, beside: del(x)}), esc(v.glance.replace(/\s*\[[\d, ]+\]|\*\*/g, ''))); },
    pic(x) { const t = x.v.caption || x.v.title || 'Picture'; return fold('c.' + x.id, icon('pic') + `<span class="ct">${esc(x.v.title || 'Picture')}</span>`, `<div class="cpic" data-n="${esc(x.id)}">${levels('p.' + x.id, {glance: t, points: []}, {pic: sketch(x.v), full: draw(x.v), beside: del(x)})}</div>`, x.v.caption && x.v.title ? esc(x.v.caption) : ''); },
    link(x, k) { const other = kept().find(y => y.id !== k.id && at(x, y)); return fold('c.' + x.id, icon('link') + `<span class="ct serif">${esc(short(x.text, 160))}</span>`, (x.why ? `<p class="say">${esc(x.why)}</p>` : '') + chips(other ? `<button class="chip" data-a="cgo" data-id="${other.id}">Open highlight</button>` : books()[x.b] ? b('csource', x, 'Open in the book') : '', x.why && !x.from && `<button class="chip" data-a="contrast" data-id="${k.id}" data-n="${esc(x.id)}">Compare</button>`, !x.from && del(x, 'Remove')), (x.from ? 'Linked from ' : '') + esc(title(x))); }
  };
  // A connection shows at both ends.
  const back = k => kept().flatMap(y => y.id === k.id ? [] : notes.links(y).filter(x => at(x, k)).map(x => ({id: `${y.id}.${x.id}`, y: 'link', from: 1, when: x.when, why: x.why, b: y.b, s: y.s, a: y.a, z: y.z, text: y.text, t: y.t})));
  const lines = k => { const own = notes.thread(k); return [...own, ...back(k).filter(x => !own.some(y => y.y === 'link' && y.b === x.b && y.s === x.s && y.a < x.z && y.z > x.a))].sort((a, b) => a.when - b.when); };

  // ---------- adding ----------
  const free = k => { const typed = notes.tagOf(inside('.ctag')?.value || ''), have = notes.tags(k); return notes.allTags(kept()).map(x => x[0]).filter(t => !have.includes(t) && t.startsWith(typed)).slice(0, 4); };
  const sugg = k => free(k).map(t => `<button type="button" class="chip" data-a="ctag" data-t="${esc(t)}">#${esc(t)}</button>`).join('');
  const linkRows = k => near.map((x, i) => `<button class="cnear" data-a="clink" data-n="${i}"><span><q>${esc(short(x.text, 90))}</q><small>${esc(title(x))}</small></span><b>${linked(k, x) ? 'Connected' : 'Connect'}</b></button>`).join('');
  const linked = (k, x) => notes.links(k).some(l => at(l, x));
  const FORM = {
    say: k => { const x = notes.thoughts(k).find(x => x.id === edit); return `<form data-f="cdone"><textarea data-c="note" data-id="${k.id}" data-n="${esc(edit)}" rows="3" aria-label="Your thought" placeholder="What do you think?">${esc(x?.txt || '')}</textarea><div class="row-a"><button class="btn">Done</button></div></form>`; },
    tag: k => `<form data-f="ctag"><div class="chips csug">${sugg(k)}</div><div class="cin"><input class="fld ctag" name="q" aria-label="Add a tag" placeholder="Add a tag" autocapitalize="none" autocomplete="off" maxlength="40" enterkeyhint="done"><button class="quiet">Add</button></div><button type="button" class="next" data-a="cclose">Done</button></form>`,
    ask: () => K.on ? `<div class="chips">${ASKS.map(q => `<button class="chip" data-a="casks">${q}</button>`).join('')}</div><form class="askf" data-f="cask"><input type="text" name="q" enterkeyhint="send" autocomplete="off" aria-label="Ask about this passage" placeholder="Ask about this passage"><button class="send" aria-label="Send">${I(IC.up)}</button></form><button type="button" class="next" data-a="cclose">Cancel</button>` : locked(),
    link: k => `${near.length ? linkRows(k) : '<p class="muted">No other kept passage is close to this one yet.</p>'}${K.on && book(k) && !book(k).away ? `<button class="next" data-a="cfind">Look for one with AI${chev}</button>` : ''}<button type="button" class="next" data-a="cclose">Done</button>`
  };
  const bar = () => `<div class="lenses cbar" role="group" aria-label="Add to this highlight">${ADD.map(([y, n]) => `<button class="lens" data-a="cadd" data-k="${y}">${I(IC[y])}${n}</button>`).join('')}</div>`;
  const doing = k => { const x = busy.get(k.id); return !x ? '' : `<div class="cbusy">${x.err ? `${fail(x.err, 'credo')}<button class="next" data-a="cundo">Cancel</button>` : `<b>${icon(x.y)}${esc(x.q)}</b>${x.lv ? levels('new', x.lv, {rich: x.rich ? rich : null, busy: 1}) : wait()}`}</div>`; };
  function html(k) {
    id = k.id; const l = lines(k), tags = notes.tagRows(k).map(x => x.tag), said = notes.tags(k).filter(t => !tags.includes(t)), here = S.view === 'reader';
    return `<div class="card" data-id="${k.id}">${trail.length ? `<button class="crumb" data-a="cback">${I(IC.back)}Back</button>` : ''}<button class="say serif cq" data-a="cwhole" aria-expanded="${isOpen('c.whole')}"><span>${esc(k.text)}</span></button><p class="muted csrc">${esc(title(k))}${k.ch ? ', ' + esc(k.ch) : ''}</p>`
      + (tags.length || said.length ? `<div class="ctags">${tags.map(t => mode === 'tag' ? `<button data-a="cuntag" data-t="${esc(t)}" aria-label="Remove the tag ${esc(t)}">#${esc(t)}${I(IC.x)}</button>` : `<button data-a="cadd" data-k="tag">#${esc(t)}</button>`).join('')}${said.map(t => `<span>#${esc(t)}</span>`).join('')}</div>` : '')
      + `<ul class="pts cth">${l.map(x => LINE[x.y](x, k)).join('')}</ul>${doing(k)}`
      + (mode ? `<div class="cform" data-k="${mode}">${FORM[mode](k)}</div>` : `<ul class="pts">${fold('c.more', 'More', (here ? `<button class="next" data-a="cclose2">Explain or translate it${chev}</button>` : book(k) && k.z > k.a ? `<button class="next" data-a="toitem" data-id="${k.id}">Open in the book${chev}</button>` : '') + `<button class="next" data-a="graphAt" data-id="${k.id}">See it in the graph${chev}</button>` + (book(k) && k.z > k.a ? `<button class="next" data-a="makeCard" data-id="${k.id}">Review it tomorrow${chev}</button>` : '') + `<button class="next" data-a="rmitem" data-id="${k.id}">Remove the highlight</button>`)}</ul>${busy.has(k.id) ? '' : bar()}`) + '</div>';
  }
  // Draws the card again where it is, without moving what he looks at.
  function again(show) {
    const k = now(), e = root(); if (!k || !e || e.dataset.id !== k.id) return; const box = sheet() ? body : $('#kept'), y = box.scrollTop; e.outerHTML = html(k); after(); box.scrollTop = y; if (sheet()) grow();
    if (show) setTimeout(() => inside(show)?.scrollIntoView({block: 'nearest', behavior: calm ? 'auto' : 'smooth'}), 190);
  }
  function after() { const k = now(), e = root(); if (!k || !e) return; for (const p of e.querySelectorAll('.cpic')) { const x = notes.thread(k).find(x => x.id === p.dataset.n); if (x && $('.vw', p)) bind(p, x.v); } }
  function set(m, e = '') { mode = m; edit = e; sure = 0; if (m === 'link') near = close(now()); again(m ? '.cform' : '.card>:last-child'); inside('.cform :is(textarea,input)')?.focus({preventScroll: true}); }
  function added(i) { for (const o of state()) if (o.startsWith('c.t-') || /^c\.(note|link|more)$/.test(o)) shut(o); openTo('c.' + i); mode = edit = ''; again(`[data-id="${CSS.escape('c.' + i)}"]`); paintKept(); }
  const paintKept = () => { if (!sheet() && S.view === 'kept') keptAgain(); };
  const show = (k, stay) => { if (!stay) trail = []; if (id !== k.id) { mode = edit = ''; } sure = 0; put('', html(k)); after(); };

  // ---------- what the AI may see ----------
  // The passage with what is around it. From the book only what he has read, whether the book is open or not.
  async function about(k) {
    const bk = book(k), base = {title: title(k), author: k.au || bk?.a || '', chapter: k.ch || '', passage: k.text, word: false, before: '', after: '', soFar: '', answerLang: answerLang()}; if (!bk || bk.away) return base;
    const t = (await db.sec(k.b, k.s))?.text; if (!t || t.slice(k.a, k.z).replace(/\n/g, ' ') !== k.text) return base;
    const end = t.indexOf('\n', k.z); return {...base, chapter: chap(bk, k.s, k.a) || base.chapter, before: t.slice(Math.max(0, k.a - 5000), k.a), after: t.slice(k.z, end < 0 ? t.length : end), soFar: soFar(bk, k.s)};
  }
  const read = k => { const p = place(book(k)) || {s: 0, o: 0}; return p.s > k.s || p.s === k.s && p.o >= k.z ? p : {s: k.s, o: k.z}; };
  const said = k => notes.thread(k).map(x => x.y === 'ask' ? `Reader: ${x.q}\nYou: ${x.txt}` : x.y === 'say' ? `The reader noted: ${x.txt}` : '').filter(Boolean).join('\n');
  // One thing at a time for each highlight. It is saved when it is ready, also when the card is closed by then.
  async function work(k, y, q, f) {
    if (busy.get(k.id) && !busy.get(k.id).err) return; if (!K.on) return set('ask'); const x = {y, q, redo: () => { busy.delete(k.id); work(k, y, q, f); }}; busy.set(k.id, x); mode = ''; const see = () => { if (busy.get(k.id) === x && id === k.id) again('.cbusy'); }; see();
    try { const o = await f(x, see); if (busy.get(k.id) !== x) return; busy.delete(k.id); if (!find(k.id)) return; const i = o && await notes.add(k.id, y, o); if (o) made(k, y, o); if (id === k.id) i ? added(i) : again(); }
    catch (e) { if (busy.get(k.id) !== x) return; x.err = {message: e.message, code: e.code}; x.lv = null; see(); }
  }
  const ask = (k, q) => work(k, 'ask', q, async (x, see) => {
    const c = await about(k), on = v => { x.lv = v; see(); };
    if (q === ASKS[0]) { const v = await inLevels('glance', c, {read: r => readLevels(r, null, lang()), on, older: 'explain', old: s => s.trim() ? fromText(s.split(/\n\s*-{3,}/)[0], lang()) : null}); if (!v) throw new AiError('odd'); delete v.next; return {q, txt: allText(v), lv: v}; }
    const bk = book(k), found = bk && !bk.away ? rank(await paras(bk, read(k)), [...toks(q), ...toks((q.match(/\p{Lu}[\p{L}’'-]+/gu) || []).join(' ')), ...toks(k.text).slice(0, 6)], 8).sort((a, b) => a.s - b.s || a.a - b.a) : [];
    x.rich = 1; const txt = (await call('ask', {...c, q, said: said(k), found: found.map(p => p.text)}, s => s.trim() && on(fromText(s, lang())))).trim(); if (!txt) throw new AiError('odd'); return {q, txt, found: found.map(({s, a, z}) => ({s, a, z}))};
  });
  const picture = k => work(k, 'pic', 'A picture of this', async () => { const c = {...await about(k), again: notes.thread(k).findLast(x => x.y === 'pic')?.v.kind || '', want: ''}, v = tidy(await call('draw', c).catch(e => { if (e.code !== 'task') throw e; return call('visualize', c); })); if (!v || v.kind === 'none') { toast(v?.caption || 'This passage can’t honestly be drawn.'); return null; } return {v}; });
  const connect = k => work(k, 'link', 'Looking through what you’ve read', async () => {
    const c = await about(k), all = kept().filter(y => y.text.length > 30 && !(y.b === k.b && y.s === k.s && Math.abs(y.a - k.a) < 1200)).map(tok), other = [], mine = (await paras(book(k), read(k))).filter(p => p.s < k.s || p.z < k.a - 1200);
    for (const o of Object.values(books())) if (o.id !== k.b && o.pos && !o.away) other.push(...await paras(o, {s: o.pos.s, o: o.pos.o}));
    const {terms} = await call('terms', c), q = [...toks(k.text), ...toks(terms.join(' '))], list = [...rank(all, q, 4), ...rank(other, q, 7, 2), ...rank(mine, q, 6, 2)].filter((x, i, l) => !linked(k, x) && l.findIndex(y => y.b === x.b && y.s === x.s && Math.abs(y.a - x.a) < 40) === i);
    const r = list.length ? await call('connect', {...c, found: list.map(p => `From "${title(p)}"${p.b === k.b ? ', earlier in this same book' : ''}: ${p.text}`)}) : {}, p = list[r.pick - 1]; if (!p) { toast('Nothing you’ve read here is close enough to connect.'); return null; } return {...spot(p), why: r.why || ''};
  });
  const spot = p => ({b: p.b, s: p.s, a: p.a, z: p.z, text: p.text, t: title(p)}), tok = k => { const q = toks(notes.words(k)); return {...k, q, set: new Set(q)}; };
  // The kept passages that share the most telling words with this one. Made here, without AI.
  function close(k, n = 3) { const mine = notes.tags(k), l = kept().filter(x => x.id !== k.id && !(x.b === k.b && x.s === k.s && x.a < k.z && x.z > k.a)).map(tok); const best = rank(l, toks(notes.words(k)), n, 2), same = mine.length ? l.filter(x => !best.includes(x) && notes.tags(x).some(t => mine.includes(t))) : []; return [...best, ...same].slice(0, n); }

  // ---------- right after highlighting ----------
  function offer(k) { id = k.id; near = close(k); return `<div class="cnew"><button data-a="copen" data-id="${k.id}">Add a thought or a tag</button>${near.length ? `<small>Close to</small>${near.map((x, i) => `<button class="cnear" data-a="clink" data-n="${i}"><span><q>${esc(x.text)}</q></span><b>Connect</b></button>`).join('')}` : ''}</div>`; }

  const A = {
    cwhole(e) { const on = !isOpen('c.whole'); on ? openTo('c.whole') : shut('c.whole'); e.setAttribute('aria-expanded', on); grow(); },
    cadd(e) { const k = now(), y = e.dataset.k; y === 'pic' ? picture(k) : set(y); }, cclose: () => set(''), cedit: e => set('say', e.dataset.n), casks: e => ask(now(), e.textContent), cfind: () => connect(now()), credo: () => busy.get(id)?.redo(), cundo() { busy.delete(id); again(); },
    async cdrop(e) { const k = now(), n = e.dataset.n; shut('c.' + n); if (n === 'note') delete k.note; else if (n === 'link') delete k.link; await (n === 'note' || n === 'link' ? putKept(k) : notes.drop(n)); again(); paintKept(); },
    async ctag(e) { await tag(e.dataset.t); }, async cuntag(e) { await notes.drop(notes.newId('tag', id, e.dataset.t)); again(); paintKept(); },
    async clink(e) { const k = now(), x = near[+e.dataset.n]; if (!k || !x) return; const l = notes.links(k).find(l => at(l, x)); if (!l) await notes.add(k.id, 'link', {...spot(x), why: ''}); else if (l.id === 'link') { delete k.link; await putKept(k); } else await notes.drop(l.id); $('b', e).textContent = l ? 'Connect' : 'Connected'; },
    cgo(e) { const k = find(e.dataset.id); if (!k) return; if (sheet()) { trail.push(id); reset(); show(k, 1); grow(); } else { S.item = k.id; reset(); keptAgain(); } }, cback() { const k = find(trail.pop()); if (k) { reset(); show(k, 1); grow(); } },
    copen: e => openCard(find(e.dataset.id)), csource(e) { go(notes.links(now()).find(x => x.id === e.dataset.n)); }, cref(e) { const f = notes.thread(now()).find(x => x.id === e.dataset.x)?.found[+e.dataset.n]; if (f) go({b: now().b, ...f}); },
    cclose2() { S.lens = null; open('pass', 'half'); }
  };
  async function tag(t) { t = notes.tagOf(t); const k = now(); if (!t || !k) return; if (!notes.tags(k).includes(t)) await notes.add(k.id, 'tag', {tag: t}); again(); paintKept(); inside('.ctag')?.focus({preventScroll: true}); }
  // From the page the way back is there already. From Kept it leads to this card again.
  async function go(x) {
    if (!x || !books()[x.b]) return; if (S.view === 'reader') return jump({b: x.b, s: x.s, o: x.a, z: x.z});
    const i = id, y = $('#kept').scrollTop, was = sheet(); S.ret = {restore() { view('kept'); $('#kept').scrollTop = y; if (was) open('item', 'half', i); }}; await openBook(x.b, null, {at: {s: x.s, o: x.a}, f() { light(x.a, x.z); $('#pill').textContent = 'Back to your highlight'; }});
  }
  const openCard = k => { if (k) { light(k.a, k.z); S.lens = null; open('item', 'half', k.id); } };
  const FORMS = {cdone() { set(''); paintKept(); }, ctag(f) { const q = f.elements.q.value; f.elements.q.value = ''; q.trim() ? tag(q) : set(''); }, cask(f) { const q = f.elements.q.value.trim(); if (q) ask(now(), q); }};
  // A thought is saved with every letter, so nothing is lost when the sheet closes. An empty one is taken away.
  async function type(v, e) {
    const k = find(e.dataset.id); if (!k) return; v = v.trim(); if (e.dataset.n === 'note') { if (v) k.note = v; else delete k.note; await putKept(k); return; }
    if (!v) { if (e.dataset.n) await notes.drop(e.dataset.n); return; } edit = e.dataset.n ||= notes.newId('say'); await notes.add(k.id, 'say', {txt: v}, edit);
  }
  body.addEventListener('input', typed); $('#kept').addEventListener('input', typed); function typed(e) { if (e.target.classList.contains('ctag')) inside('.csug').innerHTML = sugg(now()); }

  // Keeps an answer from the page under the highlight, or takes it out again.
  const same = (k, txt) => k && (k.note === txt || notes.thread(k).some(x => x.y === 'ask' && x.txt === txt));
  async function keepAnswer(k, x) { const had = notes.thread(k).find(y => y.y === 'ask' && y.txt === x.txt); if (had) await notes.drop(had.id); else if (k.note === x.txt) { delete k.note; await putKept(k); } else await notes.add(k.id, 'ask', x); }
  return {A, FORMS, KINDS: {item(i) { const k = find(i); if (k) show(k); else put('', '<p class="say">This highlight was removed.</p>'); }}, html: k => { if (id !== k.id) { mode = edit = ''; trail = []; sure = 0; } return html(k); }, after, again: () => { if (!mode) again(); }, offer, openCard, type, same, keepAnswer, close,
    // The first tap says what goes with it.
    sure(k) { const n = lines(k).filter(x => !x.from).length + notes.tagRows(k).length; if (!n || sure) return true; sure = 1; return n; }};
}
