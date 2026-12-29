// A book's details: where the person is with it, its shelves, their own title, author and cover, and removing it.
// Also the ⋯ on every cover and the long press that lead here. The facts themselves are in meta.js, and sync.js carries them.
import {cover, esc, measure} from './covers.js';
import * as meta from './meta.js';
import * as sync from './sync.js';
import {Who} from './where.js';

const DOTS = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="19" cy="12" r="1.9"/></svg>';
const HOLD = 450;

export function setup({S, $, $$, I, IC, chev, dev, books, frac, open, put, grow, toast, find}) {
  const here = () => books()[S.arg?.id || S.arg];
  const percent = b => Math.round(frac(b) * 100);
  const save = (id, value) => sync.setMeta(id, value).catch(e => { console.warn(e); toast('Couldn’t save. Try again.'); });
  const back = () => `<button class="back" data-a="bkback">${I(IC.back)}Book</button>`;
  const check = I('M5 12.5l4.5 4.5L19 7.5');

  // ---------- the screens ----------
  function main(b) {
    const f = percent(b), now = meta.status(b, f), shelves = meta.onShelves(b.id), id = b.id;
    const away = b.away ? '. Not on this device yet. It downloads when you open it.' : '';
    const remove = (all, words) => `<button class="quiet wide rm" data-a="rm" data-id="${id}"${all ? ' data-all="1"' : ''}>${words}</button>`;
    return `<div class="bk">${cover(b, 'width:112px;flex:none')}<div><h3>${esc(b.t)}</h3><p class="muted">${esc(b.a)}<br>${f >= 99 ? 'Finished' : f > 0 ? f + '% read' : 'Not started'}${away}</p></div></div>
      ${b.d ? `<button class="say bkd" data-a="bkmore" aria-expanded="false">${esc(b.d)}</button>` : ''}
      <button class="btn bkgo" data-a="open" data-id="${id}">${f > 0 ? 'Continue reading' : 'Start reading'}</button>
      <div class="seg states" role="group" aria-label="Where you are with it">${Object.entries(meta.LABELS).map(([v, n]) => `<button data-a="bkstate" data-v="${v}" aria-pressed="${now === v}">${n}</button>`).join('')}</div>
      <button class="li go" data-a="bkp" data-p="shelves"><span><b>Shelves</b>${shelves.length ? `<small>${esc(shelves.join(', '))}</small>` : ''}</span><i>${chev}</i></button>
      <button class="li go" data-a="bkp" data-p="edit"><span><b>Edit details</b></span><i>${chev}</i></button>
      ${!Who.user || b.file && !b.away ? remove(false, 'Remove from this device') : ''}${Who.user ? remove(true, 'Remove from all devices') : ''}`;
  }

  function shelvesPage(b) {
    const on = new Set(meta.onShelves(b.id));
    return `${back()}<h3>Shelves</h3>
      ${meta.shelves().map(n => `<button class="li bks" data-a="bkshelf" data-n="${esc(n)}" aria-pressed="${on.has(n)}"><span><b>${esc(n)}</b></span><i>${on.has(n) ? check : ''}</i></button>`).join('') || '<p class="muted">Group your books any way you like.</p>'}
      <form class="bkadd" data-f="bkadd"><input class="fld" name="q" maxlength="60" autocomplete="off" enterkeyhint="done" aria-label="New shelf" placeholder="New shelf"><button class="quiet">Add</button></form>`;
  }

  // What the form showed when it opened is kept, so that only what the person changed is written.
  function editPage(b) {
    const a = S.arg, was = a.was ??= {t: b.t, a: b.a}, draft = a.draft ?? was;
    return `${back()}<h3>Edit details</h3>
      <form class="bke" data-f="bksave">
        <label class="lbl" for="bkt">Title</label><input class="fld" id="bkt" name="t" maxlength="400" autocomplete="off" value="${esc(draft.t)}">
        <label class="lbl" for="bka">Author</label><input class="fld" id="bka" name="a" maxlength="300" autocomplete="off" value="${esc(draft.a)}">
        <div class="bkc">${cover(b, 'width:56px;flex:none')}<button type="button" class="quiet" data-a="bkpick">Choose a cover</button></div>
        <input type="file" accept="image/*" data-c="bkcover" hidden>
        <div class="actions">${b.orig ? '<button type="button" class="quiet wide" data-a="bkorig">Use the original</button>' : ''}<button class="btn">Save</button></div>
      </form>`;
  }

  const PAGES = {shelves: shelvesPage, edit: editPage};
  const draw = () => { const b = here(); put('', b ? (PAGES[S.arg?.p] || main)(b) : ''); };
  const repaint = () => { const y = $('#body').scrollTop; draw(); $('#body').scrollTop = y; grow(); };
  // Something changed, here or on another device. Never under somebody's typing.
  const refresh = () => { if (S.kind === 'book' && S.arg?.p !== 'edit' && !/INPUT/.test(document.activeElement?.tagName)) repaint(); };
  const go = (p, id = here()?.id) => open('book', 'half', p ? {id, p} : id);
  const keepDraft = () => { const f = $('.bke'); if (f) S.arg.draft = {t: f.elements.t.value, a: f.elements.a.value}; };
  const shelve = async (b, name, on) => {
    if (on) return save(await meta.shelfId(b.id, name), {v: name});
    for (const id of meta.ids(b.id)) if (id.slice(17).startsWith('in.') && meta.get(id).v === name) await save(id, null);
  };

  async function setCover(b, file) {
    let data, look;
    try {
      const picture = await createImageBitmap(file), z = Math.min(1, 480 / Math.max(picture.width, picture.height)), c = document.createElement('canvas');
      c.width = Math.max(1, picture.width * z); c.height = Math.max(1, picture.height * z);
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(picture, 0, 0, c.width, c.height);
      for (const q of [.82, .7, .55, .4, .25]) { data = c.toDataURL('image/jpeg', q).split(',')[1]; if (data.length * .75 <= meta.COVER_MAX) break; }
      look = await measure(file);
    } catch (e) { console.warn(e); return toast('That picture didn’t open.'); }
    await save(b.id + '/cover', {type: 'image/jpeg', data, ...look});
  }

  // ---------- the ⋯ and the long press ----------
  // A tile already opens the details, so its ⋯ only says so. The book in front opens to read, so its ⋯ is a button of its own.
  let watched;
  function dress(el) {
    watched?.disconnect();
    find.arrange(el);
    for (const tile of $$('[data-a=book]', el)) ($('.tile', tile) || (tile.closest('.shelf') ? $('.cover', tile) : tile)).insertAdjacentHTML('beforeend', `<span class="bmore" aria-hidden="true">${DOTS}</span>`);
    const hero = $('.hero', el);
    if (!hero) return;
    const wrap = document.createElement('div'), b = books()[hero.dataset.id];
    wrap.className = 'hw'; hero.replaceWith(wrap); wrap.append(hero);
    wrap.insertAdjacentHTML('beforeend', `<button class="hd" data-a="book" data-id="${esc(hero.dataset.id)}" aria-label="Details of ${esc(b?.t)}"><span class="bmore">${DOTS}</span></button>`);
    const place = () => { const c = $('.cover', hero), d = $('.hd', wrap); if (!c || !d) return; d.style.left = c.offsetLeft + c.offsetWidth - 45 + 'px'; d.style.top = c.offsetTop + c.offsetHeight - 45 + 'px'; };
    watched = new ResizeObserver(place); watched.observe(wrap); watched.observe($('.cover', hero)); place();
  }

  let timer, from, held = false;
  const let_go = () => clearTimeout(timer);
  dev.addEventListener('pointerdown', e => {
    held = false; let_go();
    const tile = !e.button && e.target.closest('#lib .hero, #lib [data-a=book]');
    if (!tile) return;
    from = [e.clientX, e.clientY];
    timer = setTimeout(() => { held = true; open('book', 'half', tile.dataset.id); }, HOLD);
  });
  dev.addEventListener('pointermove', e => { if (from && Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 8) let_go(); });
  for (const type of ['pointerup', 'pointercancel']) dev.addEventListener(type, let_go);
  dev.addEventListener('scroll', let_go, true);
  // The finger that opened the details lifts over them. That is not a tap on anything.
  addEventListener('click', e => { if (held && e.detail) { e.stopPropagation(); e.preventDefault(); } held = false; }, true);

  return {
    dress, refresh,
    KINDS: {book: draw},
    A: {
      bkp: b => go(b.dataset.p),
      bkback: () => { const p = S.arg.p; go(); $(`[data-p="${p}"]`, $('#body'))?.focus({preventScroll: true}); },
      bkmore: b => { b.setAttribute('aria-expanded', b.getAttribute('aria-expanded') !== 'true'); grow(); },
      async bkstate(t) { const b = here(); if (b && meta.status(b, percent(b)) !== t.dataset.v) await save(b.id + '/state', {v: t.dataset.v}); },
      async bkshelf(t) { const b = here(); if (b) await shelve(b, t.dataset.n, t.getAttribute('aria-pressed') !== 'true'); },
      bkpick: () => { keepDraft(); $('[data-c=bkcover]').click(); },
      async bkorig() { const b = here(); for (const f of ['title', 'author', 'cover']) if (meta.get(`${b.id}/${f}`)) await save(`${b.id}/${f}`, null); delete S.arg.was; delete S.arg.draft; repaint(); }
    },
    FORMS: {
      async bkadd(f) {
        const b = here(), typed = meta.shelfName(f.elements.q.value); if (!b || !typed) return;
        const name = meta.shelves().find(n => n.toLowerCase() === typed.toLowerCase()) || typed;
        f.reset(); document.activeElement?.blur(); await shelve(b, name, true); repaint();
      },
      async bksave(f) {
        const b = here(), {was} = S.arg; if (!b) return;
        const own = {t: b.orig ? b.orig.t : b.t, a: b.orig ? b.orig.a : b.a};
        for (const [field, key, value] of [['title', 't', f.elements.t.value.trim()], ['author', 'a', f.elements.a.value.trim()]]) {
          if (value === was[key]) continue;
          const id = `${b.id}/${field}`, original = value === own[key] || field === 'title' && !value;
          if (!original) await save(id, {v: value}); else if (meta.get(id)) await save(id, null);
        }
        document.activeElement?.blur(); go();
      }
    },
    CH: {async bkcover(_, input) { const b = here(), file = input.files[0]; input.value = ''; if (!b || !file) return; keepDraft(); await setCover(b, file); if (S.kind === 'book' && here() === b) repaint(); }}
  };
}
