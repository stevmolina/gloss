// Writes a stored book as a small EPUB 3 that Gloss and other readers open. It holds the clean sections and pictures, so the text comes back exactly.
import {zipSync, strToU8} from 'fflate';

const clean = s => String(s ?? '').replace(/[^\t\n\r\x20-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '');
const esc = s => clean(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/\r/g, '&#13;');
const EXT = {'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp', 'image/svg+xml': 'svg', 'image/avif': 'avif'};
// A paragraph's class says which element it came from.
const FROM = {li: 'dd', cap: 'figcaption', dt: 'dt', fig: 'div'};

const page = (title, body) => `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>${esc(title)}</title></head><body>${body}</body></html>`;

// One stored section as XHTML. `marks` are places inside it that something points at, as [offset in its text, id].
function section(html, marks, image, link) {
  // The HTML parser drops a line break that directly follows <pre>, so it gets one to drop.
  const doc = new DOMParser().parseFromString('<!DOCTYPE html><body>' + html.replace(/(<pre[^>]*>)\n/g, '$1\n\n'), 'text/html');
  let at = 0, next = 0;
  marks.sort((a, b) => a[0] - b[0]);
  const reached = upto => { let o = ''; while (next < marks.length && marks[next][0] <= upto) o += `<span id="${esc(marks[next++][1])}"></span>`; return o; };

  function text(node) {
    let data = node.data, o = '';
    // The line break before <br> is that element's own.
    const br = node.nextSibling?.nodeName === 'BR' && data.endsWith('\n');
    if (br) data = data.slice(0, -1);
    while (next < marks.length && marks[next][0] < at + data.length) {
      const n = Math.max(0, marks[next][0] - at);
      o += esc(data.slice(0, n)); data = data.slice(n); at += n;
      o += reached(at);
    }
    at += data.length + (br ? 1 : 0);
    return o + esc(data);
  }

  function element(el, inTable) {
    const tag = el.localName, cls = el.getAttribute('class');
    if (tag === 'br' || tag === 'hr') return `<${tag}/>`;
    if (tag === 'img') return `<img src="${esc(image(el.getAttribute('data-src')))}" alt="${esc(el.getAttribute('alt'))}"/>`;
    // Nothing may stand between the rows of a table, so its marks go in front of it.
    const before = tag === 'table' ? reached(at) : '';
    let inner = '';
    for (const c of el.childNodes) {
      if (c.nodeType === 3) inner += inTable || tag === 'table' ? (at += c.data.length, esc(c.data)) : text(c);
      else if (c.nodeType === 1) inner += element(c, inTable || tag === 'table');
    }
    if (tag === 'a') { const href = link(el); return href ? `<a href="${esc(href)}">${inner}</a>` : inner; }
    const block = el.parentNode === doc.body && tag !== 'table';
    if (block) inner += reached(at);
    if (tag === 'p' && cls === 'bq') return `<blockquote><p>${inner}</p></blockquote>`;
    const name = tag === 'p' && FROM[cls] || tag;
    return `${before}<${name}>${inner}</${name}>`;
  }

  let out = '';
  for (const c of doc.body.childNodes) {
    if (c.nodeType === 3) { at += c.data.length; out += esc(c.data); }
    else if (c.nodeType === 1) out += reached(at) + element(c, false);
  }
  // Anything left points at the very end.
  const rest = reached(Infinity);
  return out + (rest && `<div>${rest}</div>`);
}

const list = entries => {
  const root = {d: -1, kids: []}, open = [root];
  for (const e of entries) {
    while (open.at(-1).d >= e.d) open.pop();
    const node = {...e, kids: []};
    open.at(-1).kids.push(node);
    open.push(node);
  }
  const draw = kids => `<ol>${kids.map(k => `<li><a href="${k.href}">${esc(k.t)}</a>${k.kids.length ? draw(k.kids) : ''}</li>`).join('')}</ol>`;
  return draw(root.kids);
};

export function epub({id, title, author, lang, about, secs, imgs, cover, toc = [], idx = {}, start = 0}) {
  const files = {}, manifest = [];
  const add = (name, data, level = 6) => files[name] = [typeof data === 'string' ? strToU8(data) : data, {level}];
  const item = (itemId, href, type, more = '') => manifest.push(`<item id="${itemId}" href="${href}" media-type="${type}"${more}/>`);
  // The first file, and stored as it is: that is how an EPUB is recognised.
  add('mimetype', 'application/epub+zip', 0);
  add('META-INF/container.xml', '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>');

  const names = new Map();
  Object.entries(imgs).forEach(([path, v], i) => {
    if (!EXT[v.type]) return;
    const name = `images/i${i}.${EXT[v.type]}`;
    names.set(path, name);
    add('OEBPS/' + name, v.bytes, 0);
    item('i' + i, name, v.type);
  });
  if (cover && EXT[cover.type]) {
    add(`OEBPS/images/cover.${EXT[cover.type]}`, cover.bytes, 0);
    item('cover', `images/cover.${EXT[cover.type]}`, cover.type, ' properties="cover-image"');
  }

  // What points into a section: the book's own links, and the contents list.
  const marks = secs.map(s => Object.entries(s.ids || {}).map(([k, o]) => [o, k]));
  const entries = toc.filter(c => c.s < secs.length).map((c, i) => {
    if (c.o > 0) marks[c.s].push([c.o, 'contents-' + i]);
    return {t: c.t, d: c.d || 0, href: `s${c.s}.xhtml${c.o > 0 ? '#contents-' + i : ''}`};
  });

  const link = el => {
    const out = el.getAttribute('data-x');
    if (out) return /^(https?|mailto):/i.test(out) ? out : null;
    const [path, part] = (el.getAttribute('data-h') || '').split('#'), s = idx[path];
    return s === undefined ? null : `s${Math.min(s, secs.length - 1)}.xhtml${part ? '#' + encodeURIComponent(part) : ''}`;
  };
  secs.forEach((s, i) => {
    add(`OEBPS/s${i}.xhtml`, page(title, section(s.html, marks[i], src => names.has(src) ? names.get(src) : 'images/missing', link)));
    item('s' + i, `s${i}.xhtml`, 'application/xhtml+xml');
  });

  const contents = entries.length ? entries : [{t: title, d: 0, href: 's0.xhtml'}];
  add('OEBPS/nav.xhtml', page(title, `<nav epub:type="toc">${list(contents)}</nav><nav epub:type="landmarks" hidden=""><ol><li><a epub:type="bodymatter" href="s${Math.min(start || 0, secs.length - 1)}.xhtml">Start</a></li></ol></nav>`));
  item('nav', 'nav.xhtml', 'application/xhtml+xml', ' properties="nav"');

  add('OEBPS/book.opf', `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="id">urn:gloss:${esc(id)}</dc:identifier><dc:title>${esc(title || 'Untitled')}</dc:title><dc:language>${esc(lang || 'en')}</dc:language>
${author ? `<dc:creator>${esc(author)}</dc:creator>` : ''}${about ? `<dc:description>${esc(about)}</dc:description>` : ''}
<meta property="dcterms:modified">${new Date().toISOString().slice(0, 19)}Z</meta></metadata>
<manifest>${manifest.join('')}</manifest><spine>${secs.map((s, i) => `<itemref idref="s${i}"/>`).join('')}</spine></package>`);
  return zipSync(files);
}
