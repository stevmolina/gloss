import {esc} from './covers.js';
import {valid} from './review.js';
import {sourceHtml} from './drill.js';
import {get,sec} from './store.js';
import {allTags,fold,tags,thoughts,words} from './thread.js';

const filters = {query:'',book:'',topic:'',more:false};
export function clearFilters() { filters.query = filters.book = filters.topic = ''; filters.more = false; }
export function onlyTag(tag) { clearFilters(); filters.topic = tag; }

// One search field and the tags. The rest waits behind More.
// Only replace the results while typing, so the keyboard and selection stay put.
export function organize(root, items, books, render, start) {
  const titles = new Map(items.map(k => [k.b,books[k.b]?.t || k.t]));
  const count = allTags(items);
  if (!titles.has(filters.book)) filters.book = '';
  if (!count.some(([t]) => t === filters.topic)) filters.topic = '';
  const bar = root.querySelector('.focusTools');
  bar.innerHTML = '<input name="query" type="search" aria-label="Search highlights and notes" placeholder="Search passages, books and notes">' +
    (count.length ? '<div class="tagBar" role="group" aria-label="Tags">' + count.map(([t,n]) => '<button type="button" data-tag="'+esc(t)+'">#'+esc(t)+' <small>'+n+'</small></button>').join('') + '</div>' : '') +
    '<button class="clear" type="button">Clear</button>' +
    '<div class="focusMore" id="keptActions" hidden><select aria-label="Book" name="book"><option value="">All books</option>' +
    [...titles].map(([id,text]) => '<option value="'+esc(id)+'">'+esc(text)+'</option>').join('') + '</select>' +
    '<button class="quiet" data-a="askKept">Ask Kept</button><button class="quiet" data-a="past">History</button><button class="quiet practiceAll" type="button"></button>' +
    '<button class="quiet exportAll" type="button" data-a="out">Export</button><button class="quiet importAll" type="button" data-a="importOpen">Import</button></div>';
  const more = root.querySelector('.keptMore'), extra = bar.querySelector('.focusMore');
  const clear = bar.querySelector('.clear'), practice = bar.querySelector('.practiceAll');
  const book = bar.querySelector('select'), query = bar.querySelector('input');
  const results = root.querySelector('.focusResults');
  function update() {
    const wanted = fold(filters.query).trim().split(/\s+/);
    const matches = items.filter(k => {
      if (filters.book && k.b !== filters.book || filters.topic && !tags(k).includes(filters.topic)) return false;
      const text = fold([words(k), titles.get(k.b), k.ch].join(' '));
      return wanted.every(w => text.includes(w));
    });
    const on = !!(filters.query || filters.book || filters.topic);
    extra.hidden = !filters.more;
    more?.setAttribute('aria-expanded',filters.more);
    clear.hidden = !on;
    clear.textContent = filters.book ? 'Clear · ' + titles.get(filters.book) : 'Clear';
    book.hidden = titles.size < 2;
    practice.disabled = !matches.length;
    practice.textContent = 'Practice ('+matches.length+')';
    practice.onclick = () => start(matches);
    for (const b of bar.querySelectorAll('[data-tag]')) b.setAttribute('aria-pressed',b.dataset.tag === filters.topic);
    results.innerHTML = matches.length ? render(matches) : '<p role="status" class="say">No matches. Try another word or clear the filters.</p>';
  }
  function restore() { query.value = filters.query; book.value = filters.book; update(); }
  bar.oninput = e => { filters[e.target.name] = e.target.value; update(); };
  bar.onclick = e => {
    const tag = e.target.closest('[data-tag]')?.dataset.tag;
    if (tag) { filters.topic = filters.topic === tag ? '' : tag; update(); }
  };
  if (more) more.onclick = () => { filters.more = !filters.more; update(); };
  clear.onclick = () => { const more = filters.more; clearFilters(); filters.more = more; restore(); };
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
    yield [key,{...card,why:thoughts(k)[0]?.txt || ''},sourceHtml(b,text,k.a,k.z,'Read in context'),index === items.length-1];
  }
}
