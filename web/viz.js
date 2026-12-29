// Pictures drawn from a small, checked description. The model picks a kind and fills in words; it never sends markup.
import {esc} from './covers.js';
const wrap = (s, n) => { const o = ['']; for (const w of String(s).split(' ')) { const l = o.at(-1); if (l && (l + ' ' + w).length > n) o.push(w); else o[o.length - 1] = l ? l + ' ' + w : w; } return o.slice(0, 3); };
const arrow = '<marker id="ar" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M1 1l5 3-5 3" fill="none" stroke="var(--soft)" stroke-width="1.4"/></marker>';
// The kinds a reader can ask for, by the name on screen.
export const PICTURES = {steps: 'Steps', timeline: 'Timeline', tree: 'Mind map', argument: 'Argument', web: 'Connections', compare: 'Two sides', cycle: 'Cycle', bars: 'Amounts'};
const MANY = {tree: 16, argument: 9}, t = (v, n) => typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '';
// A picture built again from the few fields it may have. Nothing else of the description is kept.
export function tidy(v) {
  if (!v || typeof v !== 'object' || !(v.kind === 'none' || Object.hasOwn(PICTURES, v.kind))) return null;
  const items = (Array.isArray(v.items) ? v.items : []).filter(i => i && t(i.label, 1)).slice(0, MANY[v.kind] || 6).map(i => ({label: t(i.label, 80), detail: t(i.detail, 240), group: t(i.group, v.kind === 'tree' ? 80 : 240), ...(Number.isFinite(i.value) ? {value: i.value} : {})}));
  const links = (Array.isArray(v.links) ? v.links : []).filter(l => l && t(l.from, 1) && t(l.to, 1)).slice(0, 12).map(l => ({from: t(l.from, 80), to: t(l.to, 80), label: t(l.label, 40)}));
  return {kind: v.kind, title: t(v.title, 120), caption: t(v.caption, 300), left: t(v.left, 80), right: t(v.right, 80), items: v.kind === 'none' ? [] : items, links};
}
const same = (a, b) => a.toLowerCase() === b.toLowerCase(), card = i => `<b>${esc(i.label)}</b>${i.detail ? `<small>${esc(i.detail)}</small>` : ''}`;
// One subject in the middle, its branches on both sides. With little width the same thing is a list that steps in.
function tree(v, it) {
  let tops = it.filter(i => !i.group); if (!tops.length) tops = [...new Set(it.map(i => i.group))].map(label => ({label})); tops = tops.slice(0, 6);
  const branch = b => { const sub = it.filter(i => i.group && same(i.group, b.label)); return `<li>${card(b)}${sub.length ? `<ul>${sub.map(i => `<li>${card(i)}</li>`).join('')}</ul>` : ''}</li>`; };
  const half = Math.ceil(tops.length / 2), one = tops.length < 2; return `<div class="vm"><div class="tree${one ? ' one' : ''}"><b class="hub">${esc(v.left || v.title)}</b><ul class="ta">${tops.slice(0, half).map(branch).join('')}</ul>${one ? '' : `<ul class="tb">${tops.slice(half).map(branch).join('')}</ul>`}</div></div>`;
}
// The claim, what holds it up, and what speaks against it. Evidence stands under the reason it supports.
function argument(v, it) {
  const is = (i, g) => i.group.toLowerCase().startsWith(g), claim = it.find(i => is(i, 'claim')) || it[0], rest = it.filter(i => i !== claim), against = rest.filter(i => is(i, 'objection')), proof = rest.filter(i => is(i, 'evidence')), why = rest.filter(i => !against.includes(i) && !proof.includes(i));
  const under = new Map(why.map(r => [r, []])), loose = []; for (const e of proof) { const r = why.find(r => v.links.some(l => same(l.from, e.label) && same(l.to, r.label) || same(l.to, e.label) && same(l.from, r.label))); r ? under.get(r).push(e) : loose.push(e); }
  const block = (name, l, c = '') => l.length ? `<div class="ab ${c}"><i>${name}</i>${l.map(i => `<div class="ac">${card(i)}${(under.get(i) || []).map(e => `<div class="ae"><i>Evidence</i>${card(e)}</div>`).join('')}</div>`).join('')}</div>` : '';
  return `<div class="vm"><div class="arg"><div class="ab at"><i>Claim</i><div class="ac">${card(claim)}</div></div>${block('Because', why, 'ar')}${block('Evidence', loose, 'ar')}${block('Against it', against, 'ax')}</div></div>`;
}
export function draw(raw) {
  const v = tidy(raw) || {kind: 'none', caption: '', items: []}, it = v.items, k = v.kind; if (k === 'none' || !it.length) return `<p class="say">${esc(v.caption || 'There isn’t much to draw here. The words are doing the work.')}</p>`;
  const head = `<h3>${esc(v.title)}</h3>`, cap = `<p class="muted vcap">${esc(v.caption)}</p>`, d = i => `<small>${esc(i.detail)}</small>`; let x = '';
  if (k === 'steps') x = `<ol class="vs">${it.map((i, n) => `<li><u>${n + 1}</u><span><b>${esc(i.label)}</b>${d(i)}</span></li>`).join('')}</ol>`;
  else if (k === 'timeline') x = `<ol class="vs vt">${it.map(i => `<li><u></u><span>${i.group ? `<em>${esc(i.group)}</em>` : ''}<b>${esc(i.label)}</b>${d(i)}</span></li>`).join('')}</ol>`;
  else if (k === 'compare') x = `<div class="vc"><div class="vh"><b>${esc(v.left || 'One side')}</b><b>${esc(v.right || 'The other')}</b></div>${it.map(i => `<div class="vr"><i>${esc(i.label)}</i><p>${esc(i.detail)}</p><p>${esc(i.group || '')}</p></div>`).join('')}</div>`;
  else if (k === 'tree') x = tree(v, it);
  else if (k === 'argument') x = argument(v, it);
  else if (k === 'bars') { const m = Math.max(...it.map(i => Math.abs(+i.value) || 0), 1e-9); x = `<div class="vb">${it.map(i => `<div><p><b>${esc(i.label)}</b><i>${esc((+i.value || 0).toLocaleString())} ${esc(i.group || '')}</i></p><u style="--w:${Math.max(1.5, Math.abs(+i.value || 0) / m * 100)}%"></u>${d(i)}</div>`).join('')}</div>`; }
  else {
    const n = it.length, web = k === 'web', W = 345, H = n > 4 ? 330 : 290, cx = W / 2, cy = H / 2, rx = 117, ry = H / 2 - 40, P = it.map((_, i) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });
    const ix = s => it.findIndex(i => i.label.toLowerCase() === String(s).toLowerCase()), ls = web ? (v.links || []).map(l => [ix(l.from), ix(l.to), l.label]).filter(l => l[0] >= 0 && l[1] >= 0 && l[0] !== l[1]).slice(0, 8) : it.map((_, i) => [i, (i + 1) % n, '']);
    const boxes = it.map(i => { const l = wrap(i.label, 13); return {l, w: Math.min(112, Math.max(...l.map(s => s.length)) * 7.6 + 24), h: l.length * 17 + 18}; });
    const cut = (a, b) => { const [x1, y1] = P[a], [x2, y2] = P[b], dx = x2 - x1, dy = y2 - y1, B = boxes[a], t = Math.min(dx ? (B.w / 2 + 5) / Math.abs(dx) : 9, dy ? (B.h / 2 + 5) / Math.abs(dy) : 9, .48); return [x1 + dx * t, y1 + dy * t]; };
    x = `<svg class="vw" viewBox="0 0 ${W} ${H}" role="group" aria-label="${esc(v.title)}"><defs>${arrow}</defs>${ls.map(([a, b, t]) => { const p = cut(a, b), q = cut(b, a), m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; return `<g class="ln" data-l="${a} ${b}"><path d="M${p.map(z => z.toFixed(1))}L${q.map(z => z.toFixed(1))}" marker-end="url(#ar)"/>${t ? `<text x="${m[0].toFixed(1)}" y="${(m[1] + 4).toFixed(1)}">${esc(t.slice(0, 22))}</text>` : ''}</g>`; }).join('')}${it.map((i, j) => { const b = boxes[j], [px, py] = P[j]; return `<g class="nd" data-n="${j}" role="button" tabindex="0" aria-label="${esc(i.label)}. ${esc(i.detail)}"><rect x="${(px - b.w / 2).toFixed(1)}" y="${(py - b.h / 2).toFixed(1)}" width="${b.w.toFixed(1)}" height="${b.h}" rx="13"/>${b.l.map((s, r) => `<text x="${px.toFixed(1)}" y="${(py - b.h / 2 + 22 + r * 17).toFixed(1)}">${esc(s)}</text>`).join('')}</g>`; }).join('')}</svg><p class="msg" aria-live="polite">${esc(it[0].detail)}</p>`;
  }
  return head + x + cap;
}
export function bind(box, v) { const it = tidy(v)?.items || [], pick = j => { box.querySelectorAll('.nd').forEach((g, i) => g.classList.toggle('on', i === j)); box.querySelectorAll('.ln').forEach(g => g.classList.toggle('on', g.dataset.l.split(' ').includes(String(j)))); const m = box.querySelector('.msg'); if (m) m.textContent = it[j].detail; }; box.querySelectorAll('.nd').forEach((g, j) => { g.onclick = () => pick(j); g.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(j); } }; }); if (box.querySelector('.nd')) pick(0); }
