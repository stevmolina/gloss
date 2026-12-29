import {esc} from './covers.js';
import {valid} from './review.js';
import {sourceHtml} from './drill.js';
import {get,sec} from './store.js';

const fold = s => s.normalize('NFC').toLowerCase();
export const topics = k => Array.from(fold(k.note || '').matchAll(/(?:^|[^\p{L}\p{M}\p{N}_])#([\p{L}\p{N}_][\p{L}\p{M}\p{N}_-]*)/gu), m => m[1]);
const filters = {query:'',book:'',topic:''};
export function clearFilters() { filters.query = filters.book = filters.topic = ''; }

// Only replace the results while typing, so the keyboard and selection stay put.
export function organize(root, items, books, render, start) {
  const titles = new Map(), tags = new Set();
  for (const k of items) {
    titles.set(k.b, books[k.b]?.t || k.t);
    for (const tag of topics(k)) tags.add(tag);
  }
  if (!titles.has(filters.book)) filters.book = '';
  if (!tags.has(filters.topic)) filters.topic = '';
  const picker = (key,label,options) => '<select aria-label="'+label+'" name="'+key+'"><option value="">All '+label.toLowerCase()+'s</option>' +
    options.map(([id,text]) => '<option value="'+esc(id)+'">'+esc(text)+'</option>').join('') + '</select>';
  const bar = root.querySelector('.focusTools');
  bar.innerHTML = '<input name="query" type="search" aria-label="Search highlights and notes" placeholder="Search highlights and notes">' +
    picker('book','Book',[...titles]) + picker('topic','Topic',[...tags].sort().map(t => [t,'#'+t])) +
    '<button class="quiet" type="button">Clear</button><button class="btn" type="button"></button>';
  const [clear,practice] = bar.querySelectorAll('button');
  const results = root.querySelector('.focusResults');
  function update(editing = false) {
    const words = fold(filters.query).trim().split(/\s+/);
    const matches = items.filter(k => {
      if (filters.book && k.b !== filters.book || filters.topic && !topics(k).includes(filters.topic)) return false;
      const text = fold(k.text+' '+(k.note || ''));
      return words.every(w => text.includes(w));
    });
    clear.disabled = !Object.values(filters).some(Boolean);
    practice.disabled = !matches.length;
    practice.textContent = 'Practice ('+matches.length+')';
    practice.onclick = () => start(matches);
    if (!editing) results.innerHTML = matches.length ? render(matches) : '<p role="status" class="say">No matches. Try another word or clear the filters.</p>';
  }
  function restore() {
    for (const el of bar.querySelectorAll('[name]')) el.value = filters[el.name];
    update();
  }
  // The wide layout edits notes beside the list. Keep the caret in the editor.
  results.oninput = e => {
    if (e.target.dataset.c !== 'note') return;
    setTimeout(() => {
      if (!bar.isConnected) return;
      tags.clear();
      for (const item of items) for (const tag of topics(item)) tags.add(tag);
      if (filters.topic) tags.add(filters.topic);
      const select = bar.querySelector('[name=topic]');
      select.innerHTML = '<option value="">All topics</option>' +
        [...tags].sort().map(t => '<option value="'+esc(t)+'">#'+esc(t)+'</option>').join('');
      select.value = filters.topic;
      update(true);
    });
  };
  bar.oninput = e => { filters[e.target.name] = e.target.value; update(); };
  clear.onclick = () => { clearFilters(); restore(); };
  restore();
}

// Read one verified local passage at a time. Never write a practice card to sync.
export async function* practiceCards(items, books, current) {
  for (const [index,k] of items.entries()) {
    const b = books[k.b];
    if (!b || b.away || ![k.s,k.a,k.z].every(Number.isSafeInteger) || k.s < 0 || k.a < 0 || k.z <= k.a) continue;
    const key = k.b+'/review/kept-'+k.id;
    const [section,saved] = await Promise.all([sec(k.b,k.s),get('ans',key)]);
    const text = section?.text;
    if (!text || k.z > text.length || text.slice(k.a,k.z).replace(/\n/g,' ') !== k.text ||
        !current().includes(k) || books[k.b] !== b || b.away) continue;
    const useSaved = valid(saved) && !saved.retired && saved.kept === k.id && saved.s === k.s && saved.quote === k.text;
    const words = k.text.trim().split(/\s+/);
    const cue = words.length > 3 ? 'Complete the passage: '+words.slice(0,Math.min(10,Math.floor(words.length/2))).join(' ')+'…' :
      'What did you highlight'+(k.ch ? ' in '+k.ch : '')+'?';
    const card = useSaved ? saved : {kept:k.id,q:cue,options:[k.text],answer:0};
    yield [key,{...card,why:k.note || ''},sourceHtml(b,text,k.a,k.z,'Read in context'),index === items.length-1];
  }
}
