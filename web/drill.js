import {esc} from './covers.js';


// Only ordered diagrams have a useful text equivalent without generated details.
export function labelTask(v, passage) {
  if (!['steps','timeline','cycle'].includes(v?.kind) || !Array.isArray(v.items)) return;
  const labels = v.items.slice(0,6).map(i => i?.label?.trim?.());
  if (labels.length < 2 || labels.some(l => !l || l.length > 80)) return;
  const lower = passage.toLowerCase();
  const index = labels.findIndex((l,i) => {
    const word = l.toLowerCase();
    if (word.length < 3 || !/\p{L}/u.test(word) ||
        labels.some((other,j) => i !== j && other.toLowerCase().includes(word))) return false;
    for (let a = lower.indexOf(word); a >= 0; a = lower.indexOf(word,a+1)) {
      if (!/[\p{L}\p{N}\p{M}]/u.test((lower[a-1] || '') + (lower[a+word.length] || ''))) return true;
    }
  });
  if (index < 0) return;
  const items = labels.map((label,i) => {
    const value = i === index ? '<span role="img" aria-label="Missing label">?</span>' : esc(label);
    return '<li><u>' + (i+1) + '</u><span><b>' + value + '</b></span></li>';
  });
  return {answer:labels[index], html:
    '<h3>Which label is missing?</h3>' +
    (v.kind === 'cycle' ? '<p>The last step leads back to the first.</p>' : '') +
    '<ol class="vs" role="list">' + items.join('') + '</ol>'};
}

// Native modal makes the original passage, captions and reader inert during recall.
export function drill(root, prompt, answer) {
  const box = document.createElement('dialog');
  box.className = 'drill';
  box.setAttribute('aria-label','Practice');
  root.append(box);
  box.addEventListener('keydown', e => e.stopPropagation());
  box.onclose = () => box.remove();
  function show(revealed) {
    box.innerHTML = '<div class="practice">' + (revealed ? answer :
      prompt + '<p class="muted">Try saying it aloud first.</p><button class="btn">Show answer</button>') +
      '<button class="quiet">' + (revealed ? 'Done' : 'Go back') + '</button></div>';
    box.querySelector('.quiet').onclick = () => box.close();
    if (!revealed) box.querySelector('.btn').onclick = () => show(true);
    const heading = box.querySelector('h3');
    heading.tabIndex = -1;
    heading.focus();
    box.scrollTop = 0;
  }
  show(false);
  box.showModal();
}

export function sourceHtml(b, section, a, z, title) {
  const lead = section.slice(Math.max(0,a-240),a);
  return '<details><summary>' + esc(title) + ' · ' + esc(b.t) +
    '</summary><p class="serif">' + (a > 240 ? '…' : '') + esc(lead) +
    '<mark>' + esc(section.slice(a,z)) + '</mark></p></details>';
}
