const T = (x, y, s, f, t, o = '') => `<text x="${x}" y="${y}" font-size="${s}" font-family="${f}" ${o}>${t}</text>`;
const YS = "'Young Serif',Georgia,serif", EB = "'EB Garamond Variable',Garamond,serif", HK = "'Hanken Grotesk Variable',sans-serif", LT = "'Literata Variable',Georgia,serif";
export const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const ART = {
  time() { let g = '<path fill="#122b33" d="M0 0h200v300H0z"/>'; for (let i = 0; i < 46; i++) { const a = -2.7 + i * .058, r = 176; g += `<path d="M${(214 + r * Math.cos(a)).toFixed(1)} ${(262 + r * Math.sin(a)).toFixed(1)}L${(214 + (r - (i % 5 ? 7 : 15)) * Math.cos(a)).toFixed(1)} ${(262 + (r - (i % 5 ? 7 : 15)) * Math.sin(a)).toFixed(1)}" stroke="#f3e3bd" stroke-width="${i % 5 ? .8 : 1.8}"/>`; }
    const C = ['#f8ecc4', '#f6dd94', '#f2c566', '#ec9f49', '#df7238', '#c8482d', '#9d2d29']; C.forEach((c, i) => { const a = -2.58 + i * .3, r = 136; g += `<circle cx="${(214 + r * Math.cos(a)).toFixed(1)}" cy="${(262 + r * Math.sin(a)).toFixed(1)}" r="${(5 + i * 3.3).toFixed(1)}" fill="${c}"/>`; });
    return g + `<g fill="#f3e3bd">${T(15, 40, 28, YS, 'The Time')}${T(15, 69, 28, YS, 'Machine')}${T(15, 285, 12, LT, 'H. G. Wells')}</g>`; },
  med() { let g = '<path fill="#ece4d3" d="M0 0h200v300H0z"/>'; for (let i = 11; i > 0; i--) g += `<path d="M${100 - i * 13} 214a${i * 13} ${i * 13} 0 0 1 ${i * 26} 0" fill="${i % 2 ? '#ece4d3' : '#35503f'}"/>`; for (let i = 0; i < 6; i++) g += `<path d="M0 ${220 + i * i * 2.1 + i * 3}h200" stroke="#35503f" stroke-width="${1 + i * .55}"/>`;
    return g + `<circle cx="100" cy="212" r="7" fill="#c65b32"/><path d="M0 258h200v42H0z" fill="#ece4d3"/><g fill="#26392e">${T(100, 46, 31, EB, 'Meditations', 'font-weight="600" text-anchor="middle" letter-spacing="-.6"')}${T(100, 284, 13, EB, 'Marcus Aurelius', 'text-anchor="middle" font-weight="500"')}</g>`; },
  frank() { let g = '<path fill="#dfe6e4" d="M0 0h200v300H0z"/><path fill="#1b2330" d="M0 158L58 140 104 168 146 128 200 146V300H0z"/>', s = ''; const p = [[0, 158], [58, 140], [104, 168], [146, 128], [200, 146]]; for (let k = 0; k < 4; k++) { const [a, b] = [p[k], p[k + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(L / 13); for (let i = 0; i < n; i++) { const u = (i + .5) / n, x = a[0] + (b[0] - a[0]) * u, y = a[1] + (b[1] - a[1]) * u, nx = -(b[1] - a[1]) / L * 9, ny = (b[0] - a[0]) / L * 9; s += `<path d="M${(x - nx - 2).toFixed(1)} ${(y - ny).toFixed(1)}L${(x + nx + 2).toFixed(1)} ${(y + ny).toFixed(1)}"/>`; } }
    return g + `<g stroke="#c0392e" stroke-width="2.6" stroke-linecap="round">${s}</g>${T(14, 60, 36, HK, 'Franken', 'font-weight="800" letter-spacing="-1.8" fill="#1b2330"')}${T(14, 226, 36, HK, 'stein', 'font-weight="800" letter-spacing="-1.8" fill="#dfe6e4"')}${T(14, 284, 12, HK, 'Mary Shelley', 'font-weight="500" fill="#dfe6e4"')}`; }
};
const PAL = [['#17394b', '#efe6cd', '#f0c65a'], ['#8f2f35', '#f3e6d2', '#e9b98a'], ['#26392e', '#ece4d3', '#c65b32'], ['#e4ddcf', '#22252b', '#b8402e'], ['#1c2036', '#f6e3a8', '#e9b949'], ['#d9973f', '#3d1f0f', '#fff1d3'], ['#c9d0c4', '#20312c', '#b8402e'], ['#3a2c4a', '#f0e4ee', '#d98f9f']];
const hash = s => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
export const tintOf = b => b.art ? {time: '#122b33', med: '#ece4d3', frank: '#dfe6e4'}[b.art] : b.tint || PAL[hash(b.t) % PAL.length][0];
function made(b) {
  const h = hash(b.t), [bg, ink, pop] = PAL[h % PAL.length], words = b.t.split(/\s+/); let lines = [''], max = 11; for (const w of words) { const l = lines.at(-1); if (l && (l + ' ' + w).length > max) lines.push(w); else lines[lines.length - 1] = l ? l + ' ' + w : w; }
  const more = lines.length > 6; lines = lines.slice(0, 6); if (more) lines[5] += '…'; const long = Math.max(...lines.map(l => l.length)), fs = Math.min(30, 300 / Math.max(long, 9)); let g = `<path fill="${bg}" d="M0 0h200v300H0z"/>`;
  const k = h % 3, y0 = 60 + lines.length * fs * 1.1; if (k === 0) for (let i = 0; i < 7; i++) g += `<circle cx="150" cy="${Math.max(215, y0 + 50)}" r="${10 + i * 14}" fill="none" stroke="${pop}" stroke-width="${3 - i * .32}"/>`; else if (k === 1) for (let i = 0; i < 9; i++) g += `<path d="M0 ${300 - i * i * 1.7 - i * 5}h200" stroke="${pop}" stroke-width="${5 - i * .5}"/>`; else g += `<circle cx="140" cy="${Math.max(205, y0 + 45)}" r="42" fill="${pop}"/>`;
  return g + `<g fill="${ink}">${lines.map((l, i) => T(16, 44 + i * fs * 1.1, fs, YS, esc(l))).join('')}</g><path d="M0 264h200v36H0z" fill="${bg}"/>${T(16, 286, 12, LT, esc(b.a.length > 26 ? b.a.slice(0, 25) + '…' : b.a), `fill="${ink}"`)}`;
}
const urls = new Map(); export const freeCover = id => { const u = urls.get(id); if (u) { URL.revokeObjectURL(u); urls.delete(id); } };
export function cover(b, st = '') {
  const art = b.art && ART[b.art], ar = !art && b.cover ? b.ar || .667 : .667; let x;
  if (b.cover && !art) { if (!urls.has(b.id)) urls.set(b.id, URL.createObjectURL(b.cover)); x = `<img src="${urls.get(b.id)}" alt="Cover of ${esc(b.t)}" draggable="false">`; }
  else x = `<svg viewBox="0 0 200 300" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Cover of ${esc(b.t)}${b.a ? ' by ' + esc(b.a) : ''}">${art ? art() : made(b)}</svg>`;
  return `<span class="cover" style="aspect-ratio:${ar};${st}">${x}</span>`;
}
export async function measure(blob) { try { const m = await createImageBitmap(blob), c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d'); x.drawImage(m, 0, 0, m.width, Math.max(1, m.height * .08), 0, 0, 1, 1); const [r, g, b] = x.getImageData(0, 0, 1, 1).data; return {ar: Math.min(1, Math.max(.5, m.width / m.height)), tint: `rgb(${r},${g},${b})`}; } catch { return {}; } }
export const darkTint = c => { const m = c.startsWith('#') ? [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)) : c.match(/\d+/g).map(Number); return m[0] * .3 + m[1] * .59 + m[2] * .11 < 140; };
