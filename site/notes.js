// The notes next to the page. Each underlined sentence carries its own note.
const page = document.getElementById('pg'), note = document.getElementById('nt'), lines = [...document.querySelectorAll('.s')];
function show(line) {
  for (const x of lines) { x.classList.toggle('on', x === line); x.setAttribute('aria-pressed', x === line); }
  if (note.firstChild.textContent !== line.dataset.n) note.firstChild.textContent = line.dataset.n;
  note.style.transform = `translateY(${line.getClientRects()[0].top - page.getBoundingClientRect().top}px)`;
}
for (const line of lines) {
  line.onclick = () => show(line);
  line.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); show(line); } };
}
const again = () => show(document.querySelector('.s.on'));
document.fonts.ready.then(again); addEventListener('resize', again);
