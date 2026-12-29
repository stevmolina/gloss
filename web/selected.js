import {call, AiError} from './ai.js';
import {Who, K} from './where.js';
import {sec} from './store.js';
import {esc} from './covers.js';
import {drill} from './drill.js';

// Never trust model-supplied locations. Each statement needs a verbatim excerpt.
function evidence(reply, sources) {
  const rows = reply?.claims;
  if (!Array.isArray(rows) || !rows.length || rows.length > 6) return;
  const result = [];
  for (const row of rows) {
    const {claim, number, quote} = row || {};
    const k = sources[number - 1];
    if (!Number.isInteger(number) || !k || typeof claim !== 'string' || !claim.trim() ||
        claim.length > 500 || /\[\d/.test(claim) || typeof quote !== 'string' ||
        quote.trim().length < Math.min(12,k.text.trim().length) || !k.text.includes(quote)) return;
    result.push({claim,number,quote,k});
  }
  return result;
}

export function selected(root, notes, books, language, visit, done) {
  const account = Who.user?.acct;
  const list = notes().slice().sort((a,b)=>b.when-a.when).map(k=>({...k}));
  const chosen = new Set(), box = document.createElement('dialog');
  box.className = 'drill selected';
  box.setAttribute('aria-label','Ask Kept');
  root.append(box);
  box.onkeydown = e => e.stopPropagation();
  let pending;
  box.onclose = () => {pending?.abort(); box.remove()};
  const find = s => box.querySelector(s);
  box.innerHTML = `<div class="practice">
    <div class="dlg-head"><h3>Ask Kept</h3><button class="quiet" id="finish">Close</button></div>
    <p class="muted">Choose up to six passages. Only these words and your question go to AI.</p>
    <input class="fld" type="search" aria-label="Filter passages" placeholder="Find a book or passage">
    <div class="picks scroll"></div>
    <textarea rows="2" maxlength="500" aria-label="Question" placeholder="What connects these passages?"></textarea>
    <button class="btn" id="sendStudy" disabled>Ask about selected passages</button>
    <button class="quiet" id="recall" disabled>Practice without AI</button>
    <p role="status" class="muted"></p></div>`;
  const form = find('.practice'), picks = find('.picks'), input = find('textarea'), search = find('input');
  const ask = find('#sendStudy'), recall = find('#recall'), status = find('[role=status]');
  find('#finish').onclick = () => box.close();
  const current = k => Who.user?.acct === account && notes().some(x =>
    ['id','b','s','a','z','text'].every(f=>x[f]===k[f]));
  async function verified(k) {
    const b = books()[k.b];
    if (!b || b.away || ![k.a,k.z,k.s].every(Number.isSafeInteger) ||
        k.s<0 || k.s>=b.lens.length || k.a<0 || k.z<=k.a) return false;
    const text = (await sec(k.b,k.s))?.text;
    return current(k) && text && k.z<=text.length && text.slice(k.a,k.z).replace(/\n/g,' ')===k.text;
  }
  const problem = 'A passage changed or is unavailable. Open its book and select it again.';
  function notice(message) {
    status.textContent=message;
    status.scrollIntoView({block:'nearest'});
  }
  function update() {
    ask.disabled = !!pending || !chosen.size || !input.value.trim() || !K.on;
    recall.disabled = !!pending || !chosen.size;
    ask.textContent = pending ? 'Reading…' : chosen.size ? 'Ask about '+chosen.size+' passage'+(chosen.size===1?'':'s') : 'Choose passages';
    status.textContent = K.on ? '' : 'AI is unavailable for this account. You can still practice.';
  }
  function filter() {
    const q = search.value.toLowerCase().trim();
    picks.replaceChildren();
    const matches = q ? list.filter(k=>(k.t+' '+k.text).toLowerCase().includes(q)) : list;
    const more = document.createElement('button');
    more.className = 'quiet';
    more.textContent = 'Show more';
    let index = 0;
    function append() {
      more.remove();
      matches.slice(index,index+50).forEach(add);
      index += 50;
      if (index < matches.length) picks.append(more);
    }
    function add(k) {
      const label = document.createElement('label');
      label.innerHTML = '<input type="checkbox"><span><b>'+esc(k.t)+'</b>'+esc(k.text)+'</span>';
      const check = label.firstChild;
      check.checked = chosen.has(k);
      check.onchange = () => {
        if (check.checked && chosen.size===6) {
          check.checked=false; notice('Choose up to six passages.'); return;
        }
        check.checked ? chosen.add(k) : chosen.delete(k);
        update();
      };
      picks.append(label);
    }
    more.onclick = append;
    append();
    picks.scrollTop=0;
    if (!picks.childElementCount) picks.textContent='No matches';
  }
  search.oninput=filter;
  input.oninput=update;
  recall.onclick=()=>{
    if (![...chosen].every(current)) {notice(problem); return}
    drill(root,'<h3>'+esc(input.value.trim() || 'What do you remember from these passages?')+'</h3>',
      [...chosen].map(k=>'<h3>'+esc(k.t)+'</h3><blockquote>'+esc(k.text)+'</blockquote>').join(''));
  };
  function answer(rows, question) {
    const page=document.createElement('div');
    page.className='practice';
    page.innerHTML='<h3>'+esc(question)+'</h3>';
    for (const {claim,number,quote,k} of rows) {
      const row=document.createElement('div');
      row.innerHTML='<p class="say">'+esc(claim)+'</p><button class="next">['+number+'] '+esc(k.t)+'</button><blockquote>'+esc(quote)+'</blockquote>';
      const button=row.querySelector('button');
      button.onclick=async()=>{
        button.disabled=true;
        try {
          if (!await verified(k)) {button.textContent=problem;return}
          if (!box.open) return;
          box.remove();
          box.removeAttribute('open');
          await visit(k,()=>{if(rows.every(r=>current(r.k))){root.append(box);box.showModal();button.focus()}});
        } catch {button.textContent=problem}
        finally {button.disabled=false}
      };
      page.append(row);
    }
    page.insertAdjacentHTML('beforeend','<button class="btn">Practice answer</button><button class="quiet">Back to passages</button>');
    find('.practice').replaceWith(page);
    box.scrollTop=0;
    page.querySelector('.btn').onclick=()=>drill(root,'<h3>'+esc(question)+'</h3>',
      '<h3>Answer</h3>'+rows.map(r=>'<p>'+esc(r.claim)+' ['+r.number+']</p><blockquote>'+esc(r.quote)+'</blockquote>').join(''));
    page.querySelector('.quiet').onclick=()=>{page.replaceWith(form);box.scrollTop=0;input.focus()};
  }
  ask.onclick=async()=>{
    const sources=[...chosen], question=input.value.trim();
    if (pending || !question || !sources.length) return;
    if (sources.some(k=>k.text.length>4000)) {notice('Choose shorter passages (up to 4,000 characters each).');return}
    pending=new AbortController();
    input.disabled=search.disabled=picks.inert=true;
    update();
    let message='';
    try {
      if (!(await Promise.all(sources.map(verified))).every(Boolean) || !sources.every(current)) {message=problem;return}
      if (!box.open) return;
      const reply=await call('selected',{question,passages:sources.map(k=>k.text),answerLang:language},null,pending.signal);
      if (!box.open || !sources.every(current)) {message=problem;return}
      const rows=evidence(reply,sources);
      if (rows) {answer(rows,question); done?.(question,rows)}
      else message='I couldn’t verify an answer in these passages. Try a different question or selection.';
    } catch (e) {message=e instanceof AiError ? e.message : problem}
    finally {
      pending=null;
      input.disabled=search.disabled=picks.inert=false;
      update();
      if (message) notice(message);
    }
  };
  filter(); update(); box.showModal();
}
