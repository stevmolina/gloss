// The knowledge graph as a map. From far away it is a few large shapes: books, and tags between them. Closer by there are passages, and closer still their words, thoughts and connections.
// `plan` decides where everything is, without a screen. `mount` draws it on one canvas, and only when something changes, so a thousand highlights stay smooth.
import {network} from './graph.js';
import {tags, tagsIn} from './thread.js';

import {bounds, separate, CW, CH} from './placement.js';

export function bookColor(id) {
  let hash = 0;
  for (const c of String(id)) hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
  return ['#3869b5','#307961','#a65632','#8056a3','#21728a','#98516e','#387060','#745e36'][hash % 8];
}
const TURN = 2.39996, C = 140;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), hyp = Math.hypot;
export const LEVEL = {dots: .16, lines: .48, words: .96}; // How close he is when passages can be tapped, show their first words, and show everything.

// ---------- where everything is ----------
export function plan(items, books, tall = true) {
  // Storage and sync can deliver the same rows in a different order.
  items = [...items].sort((a,b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const g = network(items, books), T = new Map(), nodes = new Map(), pull = new Map();
  const range = x => 'p-' + [x.b, x.s, x.a, x.z].join('-'), both = (a, b, n = 1) => { if (a === b) return; const k = a.key < b.key ? a.key + '|' + b.key : b.key + '|' + a.key, e = pull.get(k); e ? e.n += n : pull.set(k, {a, b, n}); };
  const B = [...g.volumes.values()].map(v => ({key: v.key, kind: 'book', label: v.label, id: v.key.slice(5), list: []})), P = []; for (const b of B) nodes.set(b.key, b);
  for (const p of g.passages.values()) { const n = {key: p.key, kind: 'passage', label: p.label.replace(/\s+/g, ' '), source: p.source, id: p.source.id || '', book: nodes.get(p.book.key), notes: p.edges.filter(e => e.to.type === 'Note').map(e => e.to.label.replace(/\s+/g, ' ')), tags: [], links: []}; nodes.set(n.key, n); n.book.list.push(n); P.push(n); }
  for (const p of g.passages.values()) for (const e of p.edges) if (e.relation === 'Links to') { const a = nodes.get(p.key), b = nodes.get(e.to.key); if (a.links.some(l => l.to === b)) continue; a.links.push({to: b, why: e.owner.link.why || '', out: 1}); b.links.push({to: a, why: e.owner.link.why || ''}); both(a.book, b.book, 2); }
  for (const k of items) { const p = nodes.get(range(k)); for (const t of tags(k)) { let n = T.get(t); if (!n) { n = {key: 'tag-' + t, kind: 'tag', label: '#' + t, tag: t, list: []}; T.set(t, n); nodes.set(n.key, n); } if (!n.list.includes(p)) { n.list.push(p); p.tags.push(n); both(n, p.book); } } }
  B.sort((a, b) => b.list.length - a.list.length || (a.id < b.id ? -1 : 1)); const L = [...T.values()].sort((a, b) => b.list.length - a.list.length || (a.tag < b.tag ? -1 : 1)), most = L[0]?.list.length || 1;
  for (const b of B) {
    const cols = Math.ceil(Math.sqrt(b.list.length)), rows = Math.ceil(b.list.length/cols);
    // Enclose card corners as well as their centers in the wide layout.
    b.r = hyp((cols-1)*134+CW/2, (rows-1)*105+(rows%2 ? 124 : 20)+CH/2) + 24;
  }
  const R = B[0]?.r || C; for (const t of L) t.r = clamp(R * (.12 + .17 * Math.sqrt(t.list.length / most)), 90, 180);
  // Books start around the largest one, tags next to the books they are in. Then everything moves apart until nothing overlaps.
  const all = [...B, ...L], gap = R * .14 + 24, near = new Map(all.map(n => [n, []])); for (const e of pull.values()) { near.get(e.a).push([e.b, e.n]); near.get(e.b).push([e.a, e.n]); }
  let far = 0; B.forEach((b, i) => { const d = i ? far + b.r * .6 : 0; far = Math.max(far, d + b.r * .35, b.r); b.x = d * Math.cos(i * TURN); b.y = d * Math.sin(i * TURN); });
  L.forEach((t, i) => { const l = near.get(t), x = l.reduce((s, [b]) => s + b.x, 0) / l.length, y = l.reduce((s, [b]) => s + b.y, 0) / l.length, d = l.length > 1 ? 1 : l[0][0].r + t.r + gap; t.x = x + d * Math.cos(i * TURN + 1.2); t.y = y + d * Math.sin(i * TURN + 1.2); });
  const steps = all.length > 220 ? 40 : 160; for (let s = 0; s < steps; s++) {
    const cool = Math.max(0, 1 - s / (steps - 12)); for (const e of pull.values()) { const dx = e.b.x - e.a.x, dy = e.b.y - e.a.y, d = hyp(dx, dy) || 1, over = d - e.a.r - e.b.r - gap; if (over <= 0) continue; const f = over / d * .06 * Math.min(3, e.n) * cool, wa = e.b.r / (e.a.r + e.b.r); e.a.x += dx * f * wa; e.a.y += dy * f * wa; e.b.x -= dx * f * (1 - wa); e.b.y -= dy * f * (1 - wa); }
    for (const n of all) { n.x *= 1 - .012 * cool; n.y *= 1 - .012 * cool; }
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const a = all[i], b = all[j], want = a.r + b.r + gap; let dx = b.x - a.x, dy = b.y - a.y; if (Math.abs(dx) > want || Math.abs(dy) > want) continue; let d = hyp(dx, dy); if (d >= want) continue; if (d < 1) { dx = Math.cos(j); dy = Math.sin(j); d = 1; } const f = (want - d) / d * .55, wa = b.r / (a.r + b.r); a.x -= dx * f * wa; a.y -= dy * f * wa; b.x += dx * f * (1 - wa); b.y += dy * f * (1 - wa); }
  }
  const box = () => all.reduce((o, n) => [Math.min(o[0], n.x - n.r), Math.min(o[1], n.y - n.r), Math.max(o[2], n.x + n.r), Math.max(o[3], n.y + n.r)], [1e9, 1e9, -1e9, -1e9]); let bx = box(); if (bx[2] - bx[0] > bx[3] - bx[1] === tall) { for (const n of all) [n.x, n.y] = [n.y, n.x]; bx = box(); }
  // Read across each row in book order. The book has its own hit target
  // between the rows, even if it has just one passage.
  for (const b of B) {
    b.list.sort((x,y) => x.source.s-y.source.s || x.source.a-y.source.a || x.source.z-y.source.z);
    const cols = Math.ceil(Math.sqrt(b.list.length)), rows = Math.ceil(b.list.length/cols);
    b.list.forEach((p,i) => {
      const row = Math.floor(i/cols), count = Math.min(cols,b.list.length-row*cols);
      p.x = b.x + (i%cols - (count-1)/2)*268;
      p.y = b.y + (row - (rows-1)/2)*210;
      p.y += (row < (rows-1)/2 ? -1 : 1) * (rows%2 ? 124 : 20);
      p.r = CW/2;
    });
  }
  // Pack whole circles before placing their contents. Alternate sides on
  // narrow screens so the gaps can hold tags and connecting paths.
  const stacked = tall && P.length <= 16 && L.length <= 8 && B.every(b=>b.list.length<=5);
  if (stacked) {
    const pending = new Set(L);
    let cy=0, previous=0;
    // Keep strongly linked books next to each other, with the busiest
    // book near the middle to avoid long lines across intervening groups.
    const order=[...B].sort((a,b)=>near.get(b).length-near.get(a).length);
    const groups=[];
    order.forEach((b,i)=>i%2 ? groups.unshift(b) : groups.push(b));
    groups.forEach((b,index)=>{
      const side=index%2 ? 1 : -1;
      b.r=110+88*b.list.length;
      b.offset=b.r-96;
      if (index) cy+=Math.max(b.r+64,previous+64,Math.sqrt((previous+b.r+64)**2-360**2));
      b.x=side*180; b.y=cy-b.offset;
      b.list.forEach((p,i)=>{ p.x=b.x; p.y=b.y+144+i*176; });
      const topic=[...pending].reverse().find(t=>t.list.some(p=>p.book===b));
      if (topic) { topic.x=-side*(b.r+40); topic.y=cy; pending.delete(topic); }
      previous=b.r;
    });
    let i=0;
    for (const t of pending) { t.x=i%2 ? 190 : -190; t.y=cy+previous+160+Math.floor(i++/2)*260; }
  }
  const ordered = [...all,...B.flatMap(b => b.list)];
  separate(ordered);
  for (const n of ordered) { n.homeX = n.x; n.homeY = n.y; }
  bx = graphBounds(ordered,B);
  return {nodes, stacked, ordered, books: B, tags: L, passages: P, roads: [...pull.values()].filter(e => e.a.kind === 'book' && e.b.kind === 'book').map(e => ({...e, n: e.n / 2})), box: all.length ? bx : [0, 0, 1, 1]};
}
function graphBounds(nodes,books) {
  const box=bounds(nodes);
  for (const b of books) {
    const y=b.y+(b.offset || 0);
    box[0]=Math.min(box[0],b.x-b.r); box[1]=Math.min(box[1],y-b.r);
    box[2]=Math.max(box[2],b.x+b.r); box[3]=Math.max(box[3],y+b.r);
  }
  return box;
}
// What belongs to one thing: it stays lit while the rest steps back.
export function around(n) {
  if (!n) return null; const l = new Set([n]); if (n.kind === 'passage') { l.add(n.book); for (const x of n.links) l.add(x.to); for (const t of n.tags) l.add(t); }
  else for (const p of n.list) { l.add(p); if (n.kind === 'book') for (const link of p.links) l.add(link.to.book); if (n.kind === 'tag') l.add(p.book); else for (const t of p.tags) l.add(t); } return l;
}

// ---------- on the screen ----------
export function mount(canvas, m, {cam, key = '', calm = false, pick = () => {}, save = () => {}, moved = () => {}} = {}) {
  const x = canvas.getContext('2d'), wraps = new Map(); let W = 0, H = 0, D = 1, k = 1, cx = 0, cy = 0, sel = m.nodes.get(key), lit = around(sel), frame = 0, run = null, gone = false, low = 0, last = 0;
  const fitK = (b, pad = 18) => Math.min((W - pad * 2) / (b[2] - b[0]), (H - pad * 2) / (b[3] - b[1])), LOW = () => Math.min(fitK(m.box) * .8, .12), HIGH = 1.9, sx = v => (v - cx) * k + W / 2, sy = v => (v - cy) * k + H / 2, wx = v => (v - W / 2) / k + cx, wy = v => (v - H / 2) / k + cy;
  let drag = null, shift = null, touched = false;
  function arrange(fixed, animate, old) {
    separate(m.ordered, fixed, fixed && [wx(0),wy(0),wx(W),wy(H)], fixed && m.stacked ? 67/k : 0);
    m.box = graphBounds(m.ordered,m.books);
    low = LOW();
    shift = null;
    if (!calm && animate) {
      const changes = [];
      m.ordered.forEach((n,i) => {
        const [x,y] = old[i];
        if (n !== fixed && (n.x !== x || n.y !== y)) changes.push({n,x,y,tx:n.x,ty:n.y});
      });
      if (changes.length) shift = {changes, start:performance.now()};
    }
  }
  function settle(time) {
    if (!shift) return;
    const progress = clamp((time-shift.start)/190,0,1), left = (1-progress)**3;
    for (const {n,x,y,tx,ty} of shift.changes) {
      n.x=tx+(x-tx)*left; n.y=ty+(y-ty)*left;
    }
    if (progress === 1) shift = null;
    else draw();
  }
  function restore(rows) {
    if (touched || gone || !Array.isArray(rows)) return;
    for (const row of rows) {
      if (!Array.isArray(row)) continue;
      const [key,x,y] = row, n = m.nodes.get(key);
      if (n && [x,y].every(v => Number.isFinite(v) && Math.abs(v)<1e7)) { n.x=x; n.y=y; }
    }
    arrange(null,false);
    if (!cam && sel) fly(sel,true);
    else if (!cam) fit(false);
    draw();
  }
  function reset() {
    touched=true; shift=null;
    for (const n of m.ordered) { n.x=n.homeX; n.y=n.homeY; }
    arrange(null,false); save([]); fit(true);
  }
  const draw = () => { if (!frame && !gone) frame = requestAnimationFrame(t => { frame = 0; settle(t); run?.(t); if (!gone) paint(); }); };
  function size() { const r = canvas.getBoundingClientRect(); if (!r.width || !r.height || r.width === W && r.height === H) return; const first = !W; W = r.width; H = r.height; D = Math.min(2, devicePixelRatio || 1); canvas.width = W * D; canvas.height = H * D; low = LOW(); if (first) cam ? ({k, x: cx, y: cy} = cam) : fit(false); k = clamp(k, low, HIGH); draw(); }
  // A move takes a quarter of a second. Whoever asked for less motion gets it at once.
  function go(tx, ty, tk, smooth = true) { tk = clamp(tk, low, HIGH); if (calm || !smooth) { cx = tx; cy = ty; k = tk; run = null; moved(state()); return draw(); } const a = [cx, cy, Math.log(k)], b = [tx, ty, Math.log(tk)]; let t0 = 0; run = t => { t0 ||= t; const p = Math.min(1, (t - t0) / 280), e = 1 - (1 - p) ** 3; k = Math.exp(a[2] + (b[2] - a[2]) * e); cx = a[0] + (b[0] - a[0]) * e; cy = a[1] + (b[1] - a[1]) * e; if (p < 1) draw(); else { run = null; moved(state()); } }; draw(); }
  const fit = (smooth, b = m.box) => go((b[0] + b[2]) / 2, (b[1] + b[3]) / 2, Math.min(fitK(b), b === m.box ? .88 : 1.4), smooth), state = () => ({k, x: cx, y: cy});
  function zoom(f, px = W / 2, py = H / 2, smooth = true) { const nk = clamp(k * f, low, HIGH), ax = wx(px), ay = wy(py); go(ax - (px - W / 2) / nk, ay - (py - H / 2) / nk, nk, smooth); }
  // Puts one thing in view, a little above the middle, because its card is at the bottom.
  function fly(n, closer) { n = typeof n === 'string' ? m.nodes.get(n) : n; if (!n) return false; let tk = k; if (n.kind === 'passage') tk = closer ? 1.08 : Math.max(k, LEVEL.dots * 1.5); else if (closer) { tk = Math.min(1.1, Math.min(W, H) / (n.r * 2.3)); if (k > tk * .95) tk = LEVEL.words; } go(n.x, n.y + H * .14 / tk, tk); return true; }
  function select(n, tell = true) { sel = typeof n === 'string' ? m.nodes.get(n) : n; lit = around(sel); draw(); if (tell) pick(sel || null); }

  // ---------- drawing ----------
  let col = {}, ui = '', rd = ''; const skin = () => { const c = getComputedStyle(canvas), v = n => c.getPropertyValue('--' + n).trim(); for (const n of ['bg', 'slip', 'ink', 'soft', 'faint', 'line', 'acc', 'mark', 'markink', 'now', 'pen']) col[n] = v(n); ui = v('ui') || 'system-ui'; rd = v('rd') || 'serif'; };
  function wrap(t, font, w, max) { const id = font + w + '|' + max + '|' + t; let l = wraps.get(id); if (l) return l; if (wraps.size > 4000) wraps.clear(); x.font = font; l = []; let line = '', over = false; for (const word of t.split(' ')) { const next = line ? line + ' ' + word : word; if (x.measureText(next).width <= w) { line = next; continue; } if (l.length === max - 1) { over = true; break; } if (line) l.push(line); line = word; while (x.measureText(line).width > w && line.length > 1) line = line.slice(0, -1); } if (over) { while (line && x.measureText(line + '…').width > w) line = line.slice(0, -1); line = line.trimEnd() + '…'; } if (line) l.push(line); wraps.set(id, l); return l; }
  const text = (l, font, color, px, py, lh) => { x.font = font; x.fillStyle = color; for (const s of l) { x.fillText(s, px, py); py += lh; } return py; };
  const disc = (px, py, r) => { x.beginPath(); x.arc(px, py, r, 0, 7); }, slab = (px, py, w, h, r) => { x.beginPath(); x.roundRect(px, py, w, h, r); }, dim = n => lit && !lit.has(n) ? .22 : 1, inView = (n, r) => { const px = sx(n.x), py = sy(n.y), q = r * k; return px + q > 0 && px - q < W && py + q > 0 && py - q < H; };
  let hits = [];
  function paint() {
    if (!W) return; const t0 = performance.now(); skin(); x.setTransform(D, 0, 0, D, 0, 0); x.globalAlpha = 1; x.clearRect(0, 0, W, H); x.textBaseline = 'alphabetic'; x.lineCap = 'round';
    const cards = k >= (m.stacked ? .29 : m.passages.length<=16 ? .39 : LEVEL.lines), full = k >= LEVEL.words, afar = k < LEVEL.dots;
    const dark = !!canvas.closest('[data-theme=night],[data-theme=dusk]');
    const color = b => dark ? col.acc : bookColor(b.id);
    hits = [];
    const taken = [], said = [];
    function reserve(px,py,w,h) {
      if (taken.some(r => Math.abs(r.px-px)*2 < r.w+w+8 && Math.abs(r.py-py)*2 < r.h+h+6)) return false;
      taken.push({px,py,w,h});
      return true;
    }
    // Try nearby curves before drawing through an unrelated card. Only
    // consider visible obstacles and limit routing work on very dense maps.
    const obstacles=cards ? m.ordered.filter(n=>inView(n,CW)) : [];
    function route(a,b,ax,ay,bx,by) {
      const dx=bx-ax, dy=by-ay;
      if (!obstacles.length || obstacles.length>80 || !inView(a,CW) || !inView(b,CW)) return .12;
      let best=.12, score=Infinity;
      for (const bend of [.12,-.12,.34,-.34,.62,-.62,.92,-.92]) {
        let cost=0;
        for (let i=1;i<16 && cost<score;i++) {
          const t=i/16, off=2*t*(1-t)*bend;
          const px=ax+dx*t-dy*off, py=ay+dy*t+dx*off;
          if (px<4 || px>W-4 || py<4 || py>H-4) cost+=2;
          for (const n of obstacles) {
            if (n===a || n===b) continue;
            const card=n.kind==='passage';
            if (Math.abs(sx(n.x)-px)<(card ? Math.max(69,CW*k/2) : 76)+4 &&
                Math.abs(sy(n.y)-py)<(card ? CH*k/2 : 27)+4) cost++;
          }
        }
        if (cost<score) { score=cost; best=bend; }
        if (!score) break;
      }
      return best;
    }
    function edge(a,b,count,why,dashed=false) {
      const ax=sx(a.x), ay=sy(a.y), bx=sx(b.x), by=sy(b.y);
      const on = sel === a || sel === b;
      x.globalAlpha = on ? .9 : sel ? .1 : dashed ? .35 : .55;
      x.lineWidth = on ? 2.6 : Math.min(6, .75+Math.sqrt(count)*.8);
      x.strokeStyle = dashed && !on ? col.soft : col.acc;
      if (dashed) x.setLineDash([3,5]);
      x.beginPath(); x.moveTo(ax,ay);
      const bend=route(a,b,ax,ay,bx,by);
      const mx=(ax+bx)/2-(by-ay)*bend, my=(ay+by)/2+(bx-ax)*bend;
      x.quadraticCurveTo(mx,my,bx,by); x.stroke();
      if (dashed) x.setLineDash([]);
      if (full && why && (on || !sel)) said.push([(ax+2*mx+bx)/4,(ay+2*my+by)/4,why]);
    }
    // Keep circles stable when a passage is dragged out of its group.
    for (const b of m.books) {
      disc(sx(b.x),sy(b.y+(b.offset || 0)),b.r*k);
      x.globalAlpha=dim(b); x.fillStyle=col.now; x.fill();
      x.strokeStyle=b===sel ? col.acc : col.bg;
      x.lineWidth=b===sel ? 2 : 5; x.stroke();
    }
    if (afar) {
      for (const {a,b,n} of m.roads) edge(a,b,n);
    } else {
      for (const p of m.passages) for (const link of p.links) if (link.out) edge(p,link.to,1,link.why);
    }
    for (const t of m.tags) {
      if (!afar && (sel === t || t.list.includes(sel) || (!sel && cards && t.list.length<=5))) {
        for (const p of t.list) if (!sel || sel === t || sel === p) edge(t,p,1,'',true);
      } else if (!cards || sel?.kind === 'book') {
        const counts = new Map();
        for (const p of t.list) counts.set(p.book,(counts.get(p.book)||0)+1);
        for (const [book,n] of counts) edge(t,book,n,'',true);
      }
    }
    if (sel?.kind === 'book' && !afar) for (const p of sel.list) edge(sel,p,1,'',true);

    function panel(px,py,w,h,n) {
      const active = n === sel || n === drag?.node;
      slab(px-w/2,py-h/2,w,h,Math.min(12,h/2));
      x.globalAlpha=1; x.fillStyle=col.bg;
      if (active) { x.shadowColor='rgba(20,40,70,.15)'; x.shadowBlur=14; x.shadowOffsetY=4; }
      x.fill(); x.shadowBlur=x.shadowOffsetY=0;
      x.globalAlpha=dim(n); x.lineWidth=active ? 2 : 1.2;
      x.strokeStyle=active ? col.acc : col.line; x.stroke();
    }
    function passage(n,px,py) {
      const compact=!full && (m.stacked || k<.6);
      const w=compact ? (m.stacked ? Math.max(126,CW*k) : Math.min(138,268*k-12)) : Math.max(138,CW*k);
      const h=(full ? CH : compact && !m.stacked ? 108 : 124)*k;
      if (!cards || !reserve(px,py,w,h)) return false;
      hits.push({n,px,py,w,h});
      panel(px,py,w,h,n);
      const pad=Math.min(16,w*.075), left=px-w/2+pad, top=py-h/2, width=w-2*pad;
      if (compact) {
        if (n.x!==n.homeX || n.y!==n.homeY) {
          x.fillStyle=color(n.book); slab(px-12,top,24,3,1.5); x.fill();
        }
        const size=clamp(24*k,13,18), f='500 '+size+'px '+rd;
        const lines=wrap(n.label,f,width,Math.min(3,Math.floor(h/(size*1.25))));
        text(lines,f,col.ink,left,py+size*.33-(lines.length-1)*size*.6,size*1.2);
        return true;
      }
      const font='600 '+clamp(14*k,11,16)+'px '+ui;
      disc(left+3,top+h*.2,3); x.fillStyle=bookColor(n.book.id); x.fill();
      text(wrap(n.book.label,font,width-12,1),font,color(n.book),left+11,top+h*.2+4,0);
      const size=full ? 16*k : clamp(21*k,14,19), f='500 '+size+'px '+rd;
      const note=full && n.notes[0], inline=tagsIn(note);
      const topics=full && n.tags.filter(t=>!inline.includes(t.tag)).map(t=>t.label).join(' ');
      const lines=full ? 5-Number(!!note)-Number(!!topics) : Math.max(1,Math.floor(h*.65/(size*1.2)));
      const label=wrap(n.label,f,width,lines);
      const base=full ? top+57*k : top+h*.61+size*.33-(label.length-1)*size*.6;
      text(label,f,col.ink,left,base,size*1.2);
      const sub='550 '+13*k+'px '+ui;
      if (note) text(wrap(note,sub,width,1),sub,col.soft,left,top+h-(topics ? 32 : 14)*k,0);
      if (topics) text(wrap(topics,sub,width,1),sub,col.acc,left,top+h-13*k,0);
      return true;
    }
    function node(n) {
      if (!inView(n,Math.max(CW,130/k))) return;
      const px=sx(n.x), py=sy(n.y);
      if (n.kind === 'passage') {
        if (afar || passage(n,px,py)) return;
      } else {
        const book=n.kind === 'book', size=book ? (k<.5 ? 13 : 16) : 14, f='650 '+size+'px '+ui;
        const lines=wrap(n.label,f,Math.min(184,Math.max(136,210*k)),book ? 2 : 1);
        x.font=f;
        const w=Math.max(42,...lines.map(s=>x.measureText(s).width))+22, h=lines.length*19+18;
        const r=Math.max(Math.min(n.r*k,56),hyp(w-12,h-14)/2+4);
        // Keep the compact label if a larger circle would hide a passage.
        const round=!book && !obstacles.some(p=>p.kind==='passage' &&
          Math.abs(sx(p.x)-px)<r+Math.max(69,CW*k/2)+4 &&
          Math.abs(sy(p.y)-py)<r+(full ? CH : 124)*k/2+3) && reserve(px,py,r*2,r*2);
        if (round || reserve(px,py,w,h)) {
          hits.push(round ? {n,px,py,r} : {n,px,py,w,h});
          if (book) {
            if (!m.stacked || sel===n || drag?.node===n) panel(px,py,w,h,n);
            else x.globalAlpha=dim(n);
          }
          else {
            if (round) disc(px,py,r);
            else slab(px-w/2,py-h/2,w,h,h/2);
            x.globalAlpha=dim(n); x.fillStyle=col.mark; x.fill();
            if (n===sel || n===drag?.node) { x.strokeStyle=col.acc; x.lineWidth=2; x.stroke(); }
          }
          x.textAlign='center';
          text(lines,f,book ? color(n) : col.markink,px,py+5-(lines.length-1)*9.5,19);
          x.textAlign='start'; return;
        }
      }
      const r = n === sel ? 8 : clamp(k*16,3,7);
      if (!reserve(px,py,2*r,2*r)) return;
      hits.push({n,px,py,w:2*r,h:2*r});
      x.globalAlpha=dim(n); disc(px,py,r); x.fillStyle=n.book ? color(n.book) : col.acc; x.fill();
      if (n === sel) { disc(px,py,r+4); x.strokeStyle=col.ink; x.lineWidth=2; x.stroke(); }
    }
    // Chosen things first, then books and tags by popularity. Never paint a
    // reason over a card. Tiny labels yield to dots, then to the larger label.
    const first = new Set([drag?.node,sel,...(lit || [])].filter(Boolean));
    for (const n of first) node(n);
    for (const n of m.ordered) if (!first.has(n)) node(n);
    x.textAlign='center';
    for (const [px,py,why] of said) {
      const f='500 13px '+ui, lines=wrap(why,f,164,2);
      x.font=f;
      const w=Math.max(...lines.map(s=>x.measureText(s).width))+16, h=lines.length*18+10;
      if (!reserve(px,py,w,h)) continue;
      x.globalAlpha=1; slab(px-w/2,py-h/2,w,h,8); x.fillStyle=col.slip; x.fill();
      text(lines,f,col.ink,px,py-h/2+18,18);
    }
    x.textAlign='start'; x.globalAlpha=1; last=performance.now()-t0;
  }

  // Match only visible geometry. Prefer the actual shape over a nearby
  // expanded touch target, and leave the space between clusters for panning.
  function at(px,py) {
    let best=null, nearest=Infinity;
    for (const hit of hits) {
      const dx=Math.abs(px-hit.px), dy=Math.abs(py-hit.py);
      const d=hyp(dx,dy);
      if (hit.r ? d<=hit.r : dx<=hit.w/2 && dy<=hit.h/2) return hit.n;
      if (d<21 && d<nearest) { best=hit.n; nearest=d; }
    }
    return best;
  }
  const down = new Map(); let start = null, tapped = null, pinch = 0; const spot = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }, on = (t, f, o) => canvas.addEventListener(t, f, o), mid = () => { const [a, b] = [...down.values()]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, hyp(a[0] - b[0], a[1] - b[1]) || 1]; };
  function moveCard(pos) {
    const {node,ox,oy,base} = drag;
    const before = m.ordered.map(n=>[n.x,n.y]);
    m.ordered.forEach((n,i)=>{ [n.x,n.y]=base[i]; });
    node.x=ox+(pos[0]-start.at[0])/k;
    node.y=oy+(pos[1]-start.at[1])/k;
    arrange(node,true,before);
    draw();
  }
  function finishDrag(commit) {
    if (!drag) return;
    if (commit) {
      save(m.ordered.filter(n=>n.x!==n.homeX || n.y!==n.homeY).map(n=>[n.key,n.x,n.y]));
    } else {
      m.ordered.forEach((n,i)=>{ [n.x,n.y]=drag.base[i]; });
      arrange(null,false);
    }
    drag=null; draw();
  }
  // A touch on the canvas is handled by pointerup. Do not send the same
  // tap again to a detail button that just appeared under that finger.
  on('touchstart', e => e.preventDefault(), {passive:false});
  on('pointerdown', e => {
    if (e.button) return;
    canvas.setPointerCapture?.(e.pointerId);
    down.set(e.pointerId,spot(e)); run=null; touched=true;
    if (down.size === 1) {
      settle(Infinity);
      start={at:spot(e), node:at(...spot(e)), still:true};
    } else {
      finishDrag(false);
      start.still=false; start.node=null; tapped=null;
      pinch=down.size===2 ? mid() : 0;
    }
  });
  on('pointermove', e => {
    const was=down.get(e.pointerId);
    if (!was) return;
    const p=spot(e);
    if (down.size===1) {
      if (start.still && hyp(p[0]-start.at[0],p[1]-start.at[1]) < 6) return;
      if (start.still && start.node) {
        const node=start.node;
        drag={node, ox:node.x, oy:node.y, base:m.ordered.map(n=>[n.x,n.y])};
        select(null);
      }
      start.still=false; tapped=null;
      if (drag) moveCard(p);
      else { cx-=(p[0]-was[0])/k; cy-=(p[1]-was[1])/k; }
    }
    down.set(e.pointerId,p);
    if (pinch && down.size===2) {
      const n=mid(), ax=wx(pinch[0]), ay=wy(pinch[1]);
      k=clamp(k*n[2]/pinch[2],low,HIGH);
      cx=ax-(n[0]-W/2)/k; cy=ay-(n[1]-H/2)/k; pinch=n;
    }
    if (!drag) keep();
    draw();
  });
  const up = e => {
    if (!down.delete(e.pointerId)) return;
    pinch=down.size===2 ? mid() : 0;
    if (down.size) return;
    const s=start, commit=e.type==='pointerup';
    if (drag && commit) moveCard(spot(e));
    finishDrag(commit); start=null;
    if (!s.still || !commit) { moved(state()); return; }
    if (tapped && e.timeStamp-tapped.t<320 && hyp(s.at[0]-tapped.at[0],s.at[1]-tapped.at[1])<32) {
      tapped=null; return zoom(2.2,...s.at);
    }
    tapped={t:e.timeStamp,at:s.at};
    select(s.node === sel ? null : s.node);
  };
  on('lostpointercapture',up);
  on('pointerup', up); on('pointercancel', up); const keep = () => { cx = clamp(cx, m.box[0] - 60, m.box[2] + 60); cy = clamp(cy, m.box[1] - 60, m.box[3] + 60); };
  let rest; on('wheel', e => { e.preventDefault(); run = null; const f = e.deltaMode ? 30 : 1; if (!e.ctrlKey && Math.abs(e.deltaX) > Math.abs(e.deltaY)) { cx += e.deltaX * f / k; keep(); draw(); } else { const [px, py] = spot(e), ax = wx(px), ay = wy(py); k = clamp(k * Math.exp(-clamp(e.deltaY * f, -120, 120) * (e.ctrlKey ? .01 : .0028)), low, HIGH); cx = ax - (px - W / 2) / k; cy = ay - (py - H / 2) / k; keep(); draw(); } clearTimeout(rest); rest = setTimeout(() => moved(state()), 160); }, {passive: false});
  on('keydown', e => { const step = 90 / k, a = {ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step]}[e.key]; if (a) { cx += a[0]; cy += a[1]; keep(); draw(); moved(state()); } else if (e.key === '+' || e.key === '=') zoom(1.6); else if (e.key === '-') zoom(1 / 1.6); else if (e.key === '0') fit(true); else if (e.key === 'Enter' || e.key === ' ') select(at(W / 2, H / 2) || [...m.passages, ...m.tags].sort((a, b) => hyp(a.x - cx, a.y - cy) - hyp(b.x - cx, b.y - cy))[0]); else return; e.preventDefault(); e.stopPropagation(); });
  const watch = new ResizeObserver(size); watch.observe(canvas); size(); document.fonts?.ready.then(() => { wraps.clear(); draw(); });
  return {restore, reset, fit: () => fit(true), zoom: f => zoom(f), fly, select, draw, state, at, where: n => { n = m.nodes.get(n); return n && [sx(n.x), sy(n.y)]; }, get ms() { return last; }, get sel() { return sel; }, get moving() { return !!run || !!shift || !!frame; }, get held() { return down.size > 0 || !!shift || !!run; }, stop() { gone = true; cancelAnimationFrame(frame); clearTimeout(rest); watch.disconnect(); }};
}
