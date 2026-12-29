// The knowledge graph's screen: the map, a field to find something in it, and one card at the bottom for what is chosen. The list view is in graph.js.
import {esc} from './covers.js';
import {plan, mount} from './atlas.js';
import {fold} from './thread.js';

const some = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const short = (s, n) => s.length > n ? s.slice(0, n).replace(/\s+\S*$/, '') + '…' : s;

export function setup({$, IC, I, calm, kept, books, state, openItem, openSource, onlyTag}) {
  Object.assign(IC, {plus: 'M12 5v14|M5 12h14', minus: 'M5 12h14', fit: 'M4 9V4h5|M20 9V4h-5|M4 15v5h5|M20 15v5h-5'});
  let map = null, m = null, drawn = '', late;
  const mark = (m, s, tall) => JSON.stringify([!!tall, !!s.from, m.books.map(b => [b.key, b.label]), m.passages.map(p => [p.key, p.id, p.label, p.notes, p.tags.map(t => t.key), p.links.map(l => [l.to.key, l.why, l.out])])]);
  const LEAD = {
    passage: n => [`<q class="serif">${esc(short(n.label, 150))}</q><small>${esc([n.book.label, n.notes.length && some(n.notes.length, 'thought'), n.links.length && some(n.links.length, 'connection')].filter(Boolean).join(' · '))}</small>`, n.id ? ['mapOpen', 'Open'] : books()[n.source.b] && ['mapSource', 'Open in the book']],
    book: n => { const t = new Set(n.list.flatMap(p => p.tags)).size; return [`<b>${esc(n.label)}</b><small>${some(n.list.length, 'passage')}${t ? ' · ' + some(t, 'tag') : ''}</small>`, ['mapNear', 'Look closer']]; },
    tag: n => { const b = new Set(n.list.map(p => p.book)).size; return [`<b>${esc(n.label)}</b><small>${some(n.list.length, 'passage')} in ${some(b, 'book')}</small>`, ['mapTag', 'Show the passages']]; }
  };
  function card(n) { const e = $('#kept .gCard'); if (!e) return; e.hidden = !n; if (!n) { e.innerHTML = ''; return; } const [lead, act] = LEAD[n.kind](n); e.innerHTML = `<div class="gLead">${lead}</div>${act ? `<button class="btn" data-a="${act[0]}">${act[1]}</button>` : ''}<button class="gShut" data-a="mapShut" aria-label="Close">${I(IC.x)}</button>`; }
  // The first tap moves what is hidden behind the card into view.
  function pick(n) { const s = state(); s.key = n?.key || ''; card(n); if (!n || n.kind === 'book') return; const p = map.where(n.key), box = $('#kept .mapBox').getBoundingClientRect(), c = $('#kept .gCard').getBoundingClientRect(); if (p && (p[1] > c.top - box.top - 30 && p[0] > c.left - box.left - 20 && p[0] < c.right - box.left + 20 || p[1] < 70)) map.fly(n); }

  const html = s => `<div class="mapTop"><h1>Knowledge graph</h1><div class="gTools">${s.from ? '<button class="quiet" data-a="mapBack">Back to the book</button>' : ''}<button class="quiet" data-a="graphWords">${I(IC.list)}As a list</button><button class="quiet" data-a="graphList">Done</button></div></div>
    <div class="mapBox"><canvas tabindex="0" role="application" aria-label="Map of ${some(m.books.length, 'book')}, ${some(m.tags.length, 'tag')} and ${some(m.passages.length, 'passage')}. Arrow keys move, plus and minus zoom, zero shows all of it, Enter chooses what is in the middle. The same is there as a list."></canvas>
    <div class="mapFind"><input type="search" aria-label="Search graph" placeholder="Find a book, tag or thought" autocomplete="off"><div role="status"></div></div>
    <div class="mapKeys"><button data-a="mapZoom" data-n="1.8" aria-label="Zoom in">${I(IC.plus)}</button><button data-a="mapZoom" data-n=".55" aria-label="Zoom out">${I(IC.minus)}</button><button data-a="mapFit" aria-label="Show all of it">${I(IC.fit)}</button></div>
    <div class="gCard" aria-live="polite" hidden></div></div>`;
  function show(el, tall) {
    // This runs after every sync. A map that would look the same stays as it is, and one that is being moved is not taken from under the fingers.
    const s = state(), next = plan(kept(), books(), tall), looks = mark(next, s, tall); if (map && !s.go && $('canvas', el) && (map.sel?.key || '') === (s.key || '')) { if (looks === drawn) return; if (map.held) { clearTimeout(late); late = setTimeout(() => map && show(el, tall), 300); return; } }
    stop(); m = next; drawn = looks; el.innerHTML = html(s); if (s.key && !m.nodes.has(s.key)) s.key = '';
    map = mount($('canvas', el), m, {cam: s.cam, key: s.key, calm, pick, moved: c => { s.cam = c; }}); card(m.nodes.get(s.key)); if (s.go) { map.fly(s.key, true); s.go = false; }
    const f = $('.mapFind input', el); f.oninput = () => { f.nextElementSibling.innerHTML = find(f.value); };
  }
  function find(q) { q = fold(q).trim(); if (!q) return ''; const l = [...m.tags, ...m.books, ...m.passages].filter(n => fold([n.label, ...(n.notes || [])].join(' ')).includes(q)).slice(0, 5); return l.map(n => `<button data-a="mapTo" data-key="${esc(n.key)}"><span class="${n.kind === 'passage' ? 'serif' : ''}">${esc(short(n.notes?.find(t => fold(t).includes(q)) || n.label, 90))}</span></button>`).join('') || '<p>Nothing found.</p>'; }
  function stop() { clearTimeout(late); map?.stop(); map = null; }
  const now = () => m?.nodes.get(state().key);
  return {show, stop, get map() { return map; }, get plan() { return m; }, A: {
    mapZoom: b => map.zoom(+b.dataset.n), mapFit: () => map.fit(), mapShut() { map.select(null); $('#kept canvas').focus({preventScroll: true}); }, mapNear: () => map.fly(now(), true),
    mapTo(b) { const f = $('.mapFind input'); f.value = ''; f.blur(); f.nextElementSibling.innerHTML = ''; map.select(b.dataset.key); map.fly(b.dataset.key, true); },
    mapOpen() { const n = now(); if (n?.id) openItem(n.id); }, mapSource() { const n = now(); if (n) openSource(n.source); }, mapTag() { const n = now(); if (n) onlyTag(n.tag); }
  }};
}
export const keyOf = k => 'p-' + [k.b, k.s, k.a, k.z].join('-');
