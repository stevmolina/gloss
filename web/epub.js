// Turns an EPUB file into clean, flat sections. Nothing from the book runs: every tag and attribute is rebuilt from an allow list.
import {unzipSync, strFromU8} from 'fflate';

const INLINE = {em:'em', i:'em', cite:'em', dfn:'em', var:'em', strong:'strong', b:'strong', sup:'sup', sub:'sub', small:'small', code:'code', kbd:'code', tt:'code', u:'u', s:'s', del:'s'};
const SKIP = new Set(['script','style','head','title','iframe','object','embed','form','input','button','select','textarea','audio','video','noscript','template','link','meta','rt','rp']);
const BLOCK = new Set(['p','div','section','article','main','body','h1','h2','h3','h4','h5','h6','blockquote','ul','ol','li','dl','dt','dd','figure','figcaption','table','thead','tbody','tfoot','tr','td','th','caption','pre','hr','aside','header','footer','nav','center','address','hgroup','details','summary']);
const esc = s => s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const attr = s => esc(s).replace(/"/g,'&quot;');
const name = n => (n.localName || '').toLowerCase();

export function resolve(base, href) {
  const [p, frag=''] = href.split('#'), out = p ? base.split('/').slice(0,-1) : base.split('/');
  if (p) for (const s of p.split('/')) { if (s === '..') out.pop(); else if (s !== '.' && s !== '') out.push(s); }
  let path = out.join('/'); try { path = decodeURIComponent(path); } catch {}
  let f = frag; try { f = decodeURIComponent(frag); } catch {}
  return [path, f];
}

export function clean(root, path) {
  let html = '', text = '', cur = null, open = [], pend = []; const ids = {};
  const flush = () => {
    if (!cur) return; const c = cur; cur = null;
    if (!c.text.trim() && !c.img) { pend.push(...c.ids.map(x => x[0])); return; }
    for (const [id, o] of c.ids) ids[id] ??= text.length + o;
    html += `<${c.tag}${c.cls ? ` class="${c.cls}"` : ''}>${c.html}${[...open].reverse().map(t => `</${t.t}>`).join('')}</${c.tag}>\n`; text += c.text + '\n';
  };
  const start = ctx => { cur = {tag: ctx.tag, cls: ctx.cls, html: open.map(t => t.o).join(''), text: '', ids: pend.map(i => [i, 0]), img: 0}; pend = []; };
  const put = (s, ctx) => {
    if (!ctx.pre) s = s.replace(/[ \t\r\n\f]+/g, ' ');
    if (!cur) { if (!s.trim()) return; start(ctx); }
    if (!ctx.pre && s[0] === ' ' && (!cur.text || /\s$/.test(cur.text))) s = s.slice(1);
    s = s.replace(/\u00ad/g, ''); cur.html += esc(s); cur.text += s;
  };
  const hasBlock = n => [...n.children].some(c => BLOCK.has(name(c)) || hasBlock(c));
  const kids = (n, ctx) => { for (const c of n.childNodes) walk(c, ctx); };
  function walk(n, ctx) {
    if (n.nodeType === 3 || n.nodeType === 4) return put(n.data, ctx);
    if (n.nodeType !== 1) return; const t = name(n); if (SKIP.has(t)) return;
    if (/\bpg-boilerplate\b/.test(n.getAttribute('class') || '') || n.hasAttribute('hidden')) return;
    const id = n.getAttribute('id') || (t === 'a' && n.getAttribute('name')); if (id) cur ? cur.ids.push([id, cur.text.length]) : pend.push(id);
    if (t === 'br') { if (cur && cur.text) { cur.html += '\n<br>'; cur.text += '\n'; } return; }
    if (t === 'hr') { flush(); html += '<hr>\n'; text += '\n'; return; }
    if (t === 'img' || t === 'image') {
      const src = n.getAttribute('src') || n.getAttribute('href') || n.getAttributeNS('http://www.w3.org/1999/xlink', 'href'); if (!src || /^(https?|data):/.test(src)) return;
      const tag = `<img data-src="${attr(resolve(path, src)[0])}" alt="${attr(n.getAttribute('alt') || '')}">`;
      if (cur && cur.text.trim()) { cur.html += tag; cur.img = 1; } else { flush(); start({tag: 'p', cls: 'fig'}); cur.html += tag; cur.img = 1; flush(); } return;
    }
    if (t === 'svg') { for (const im of n.getElementsByTagName('image')) walk(im, ctx); return; }
    if (t === 'math') return put(' ' + n.textContent.replace(/\s+/g, ' ').trim() + ' ', ctx);
    if (t === 'table') {
      flush(); const rows = [...n.querySelectorAll('tr')]; let h = '', x = '';
      for (const r of rows) { h += '<tr>'; for (const c of r.children) { const s = c.textContent.replace(/\s+/g, ' ').trim() + '\n', k = name(c) === 'th' ? 'th' : 'td'; h += `<${k}>${esc(s)}</${k}>`; x += s; } h += '</tr>'; }
      if (x.trim()) { for (const i of pend) ids[i] ??= text.length; pend = []; html += `<table>${h}</table>\n`; text += x + '\n'; } return;
    }
    if (BLOCK.has(t)) {
      flush(); let c = {...ctx};
      if (/^h[1-6]$/.test(t)) c = {...ctx, tag: t < 'h3' ? 'h2' : t === 'h3' ? 'h3' : 'h4', cls: ''};
      else if (t === 'blockquote') c.cls = 'bq'; else if (t === 'pre') { c.tag = 'pre'; c.pre = 1; c.cls = ''; }
      else if (t === 'ul') { c.li = ['•']; } else if (t === 'ol') { c.li = [+(n.getAttribute('start') || 1)]; c.ol = 1; }
      else if (t === 'li' || t === 'dd') c.cls = 'li'; else if (t === 'figcaption' || t === 'caption') c.cls = 'cap'; else if (t === 'dt') c.cls = 'dt';
      if (t === 'li' && ctx.li) { const m = ctx.li[0]; start(c); put(typeof m === 'number' ? (ctx.li[0]++, m + '. ') : m + ' ', c); }
      kids(n, c); flush(); return;
    }
    if (t === 'a') {
      const h = n.getAttribute('href'); let o = null;
      if (h && /^(https?|mailto):/.test(h)) o = `<a data-x="${attr(h)}">`; else if (h && !/^\w+:/.test(h)) { const [p, f] = resolve(path, h); o = `<a data-h="${attr(p + '#' + f)}">`; }
      if (o && !hasBlock(n)) return wrap(n, ctx, 'a', o);
      return kids(n, ctx);
    }
    if (INLINE[t] && !hasBlock(n)) return wrap(n, ctx, INLINE[t], `<${INLINE[t]}>`);
    kids(n, ctx);
  }
  function wrap(n, ctx, t, o) {
    if (!cur) { if (!n.textContent.trim() && !n.querySelector('img')) return kids(n, ctx); start(ctx); }
    const e = {t, o}; cur.html += o; open.push(e); kids(n, ctx); open.pop(); if (cur) cur.html += `</${t}>`;
  }
  walk(root, {tag: 'p', cls: ''}); flush(); for (const i of pend) ids[i] ??= Math.max(0, text.length - 1);
  return {html, text, ids};
}

// The same allow list for markup that is already clean, when a book comes from the person's account and not from a file. A clean section comes out exactly as it went in.
const KEEP = new Set(['p','h2','h3','h4','pre','table','tr','td','th','a', ...Object.values(INLINE)]), CLS = new Set(['fig','bq','li','cap','dt']);
export function again(html) {
  const go = n => { let o = ''; for (const c of n.childNodes) { if (c.nodeType === 3) { o += esc(c.data); continue; } if (c.nodeType !== 1) continue; const t = name(c), at = k => c.getAttribute(k);
    if (t === 'br' || t === 'hr') { o += `<${t}>`; continue; } if (t === 'img') { if (at('data-src')) o += `<img data-src="${attr(at('data-src'))}" alt="${attr(at('alt') || '')}">`; continue; } if (SKIP.has(t) || t === 'svg' || t === 'math') continue; if (!KEEP.has(t)) { o += go(c); continue; }
    const x = t === 'a' ? /^(https?|mailto):/i.test(at('data-x') || '') ? ` data-x="${attr(at('data-x'))}"` : at('data-h') ? ` data-h="${attr(at('data-h'))}"` : '' : CLS.has(at('class')) ? ` class="${at('class')}"` : ''; o += `<${t}${x}>${go(c)}</${t}>`; } return o; };
  return go(new DOMParser().parseFromString('<!DOCTYPE html><body>' + html, 'text/html').body);
}

const SMALL = /^(a|an|and|as|at|but|by|de|for|from|in|of|on|or|the|to|with|y|la|el|los|las|del)$/;
export const calmCaps = t => /\p{Ll}/u.test(t) || !/\p{Lu}{4}/u.test(t) ? t : t.toLowerCase().split(' ').map((w, i, l) => /^[ivxlc]+[.:]?$/.test(w) && w.length < 7 && (l.length === 1 || i === l.length - 1 || !i) ? w.toUpperCase() : i && SMALL.test(w) && !/[.:]$/.test(l[i - 1]) ? w : w.replace(/\p{L}/u, c => c.toUpperCase())).join(' ');
const xml = (s, type) => new DOMParser().parseFromString(s, type);
function doc(s) { let d = xml(s, 'application/xhtml+xml'); if (d.querySelector('parsererror')) d = xml(s, 'text/html'); return d; }
const tags = (d, n) => [...d.getElementsByTagNameNS('*', n)];
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const MIME = {jpg:'image/jpeg', jpeg:'image/jpeg', png:'image/png', gif:'image/gif', webp:'image/webp', svg:'image/svg+xml', avif:'image/avif'};

export async function parseEpub(buf) {
  let z; try { z = unzipSync(new Uint8Array(buf), {filter: f => !/\.(ttf|otf|woff2?|mp3|mp4|m4a|ogg|css|js)$/i.test(f.name)}); } catch { throw new Error('This file isn’t an EPUB, or it’s damaged.'); }
  const rd = p => { const k = z[p] ? p : Object.keys(z).find(k => k.toLowerCase() === p.toLowerCase()); return k ? strFromU8(z[k]) : null; };
  const enc = rd('META-INF/encryption.xml'); if (enc && /CipherReference[^>]+\.(x?html?|xml)/i.test(enc)) throw new Error('This book is copy-protected, so only the store’s own app can open it.');
  const con = rd('META-INF/container.xml'), opfPath = con && tags(xml(con, 'text/xml'), 'rootfile')[0]?.getAttribute('full-path'); if (!opfPath || !rd(opfPath)) throw new Error('This file isn’t an EPUB, or it’s damaged.');
  const opf = xml(rd(opfPath), 'text/xml'), meta = n => tags(opf, n).map(x => x.textContent.trim()).filter(Boolean);
  const man = {}; for (const i of tags(opf, 'item')) man[i.getAttribute('id')] = {path: resolve(opfPath, i.getAttribute('href') || '')[0], type: i.getAttribute('media-type') || '', prop: i.getAttribute('properties') || ''};
  const spine = tags(opf, 'itemref').filter(r => r.getAttribute('linear') !== 'no').map(r => man[r.getAttribute('idref')]).filter(Boolean);
  const secs = [], idx = {};
  for (const it of spine) { const s = rd(it.path); if (!s) continue; const d = doc(s), c = clean(d.body || d.documentElement, it.path); if (!c.html) { idx[it.path] = secs.length; continue; } idx[it.path] = secs.length; secs.push(c); }
  if (!secs.length) throw new Error('There’s no readable text in this file.');
  // contents
  let toc = []; const add = (label, href, base, depth) => { const [p, f] = resolve(base, href || ''); const s = Math.min(idx[p] ?? -1, secs.length - 1); if (s < 0 || !label) return; toc.push({t: label.replace(/\s+/g, ' ').trim().slice(0, 160), s, o: f ? secs[s].ids[f] || 0 : 0, d: depth}); };
  const nav = Object.values(man).find(m => /\bnav\b/.test(m.prop)), ncx = Object.values(man).find(m => m.type.includes('ncx'));
  if (nav && rd(nav.path)) { const d = doc(rd(nav.path)), n = [...d.querySelectorAll('nav')].find(n => /toc/.test(n.getAttribute('epub:type') || n.getAttributeNS('http://www.idpf.org/2007/ops', 'type') || '')) || d.querySelector('nav');
    const go = (ol, k) => { for (const li of ol?.children || []) { const a = [...li.children].find(c => /^(a|span)$/.test(name(c))); if (a && a.getAttribute('href')) add(a.textContent, a.getAttribute('href'), nav.path, k); go([...li.children].find(c => name(c) === 'ol'), k + 1); } }; go(n?.querySelector('ol'), 0); }
  if (!toc.length && ncx && rd(ncx.path)) { const go = (p, k) => { for (const n of p.children) if (name(n) === 'navpoint') { add(tags(n, 'text')[0]?.textContent, tags(n, 'content')[0]?.getAttribute('src'), ncx.path, k); go(n, k + 1); } }; const m = tags(xml(rd(ncx.path), 'text/xml'), 'navMap')[0]; if (m) go(m, 0); }
  if (!toc.length) secs.forEach((s, i) => { const m = s.html.match(/<h[234][^>]*>(.*?)<\/h/s); if (m) toc.push({t: m[1].replace(/<[^>]+>/g, ''), s: i, o: 0, d: 0}); });
  toc.sort((a, b) => a.s - b.s || a.o - b.o); for (const c of toc) c.t = calmCaps(c.t);
  // where reading starts: the book's own marker, or the first section with real text
  let start = 0; const gd = tags(opf, 'reference').find(r => /^(text|start)$/.test(r.getAttribute('type') || '')), nd = nav && rd(nav.path) ? [...doc(rd(nav.path)).querySelectorAll('a')].find(a => /bodymatter/.test(a.getAttribute('epub:type') || '')) : null, lm = nd ? resolve(nav.path, nd.getAttribute('href') || '')[0] : gd ? resolve(opfPath, gd.getAttribute('href') || '')[0] : null;
  if (lm && idx[lm] < secs.length && secs[idx[lm]].text.length > 200) start = idx[lm]; else start = Math.max(0, secs.findIndex(s => s.text.length > 1200));
  // pictures
  const imgs = {}, img = p => { const k = z[p] ? p : null, m = MIME[p.split('.').pop().toLowerCase()]; return k && m ? new Blob([z[k]], {type: m}) : null; };
  for (const s of secs) for (const m of s.html.matchAll(/data-src="([^"]+)"/g)) { const p = m[1].replace(/&amp;/g, '&'); if (!imgs[p]) { const b = img(p); if (b) imgs[p] = b; } }
  const cid = tags(opf, 'meta').find(m => m.getAttribute('name') === 'cover')?.getAttribute('content'), ci = Object.values(man).find(m => /cover-image/.test(m.prop)) || man[cid];
  const tidy = s => s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const authors = [...new Set(meta('creator'))];
  return {book: {t: meta('title')[0] || 'Untitled', a: authors.slice(0, 2).join(' and ') || '', lang: (meta('language')[0] || 'en').slice(0, 5), d: tidy(meta('description')[0] || '').slice(0, 600), toc, start, lens: secs.map(s => s.text.length), idx}, secs, imgs, cover: ci && ci.type.startsWith('image') ? img(ci.path) : null};
}
export const hashOf = async b => hex(await crypto.subtle.digest('SHA-1', b)).slice(0, 16);
