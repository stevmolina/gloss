// Review dates are calendar days in the reader's time zone.
export function day(offset = 0) {
  const d = new Date();
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate() + offset) / 86400000;
}
export function valid(v) {
  const short = s => typeof s === 'string' && s.length <= 8000;
  return v && [v.q, v.why, v.quote].every(short) && v.q && Array.isArray(v.options) &&
    (v.kept ? typeof v.kept === 'string' && /^[\w-]{8,64}$/.test(v.kept) && v.options.length === 1 : v.options.length >= 2) && v.options.length <= 10 && v.options.every(short) &&
    Number.isInteger(v.answer) && v.answer >= 0 && v.answer < v.options.length &&
    ['due','last','gap','s'].every(k => Number.isSafeInteger(v[k]) && v[k] >= 0) &&
    v.gap <= 90 && v.due > v.last ? v : null;
}
export function schedule(card, got) {
  const gap = got ? ([3,7,14,30].find(d => d > card.gap) || 30) : 1;
  return {...card, gap, last: day(), due: day(gap)};
}
export function today(entries, books, available = () => true) {
  const cards = entries.filter(([id,v]) => books[id.slice(0,16)] && valid(v));
  const left = 3 - cards.filter(([,v]) => v.last === day() && v.seen).length;
  return cards.filter(([,v]) => !v.retired && v.due <= day() && available(v)).sort((a,b) => a[1].due - b[1].due).slice(0, Math.max(0,left));
}
