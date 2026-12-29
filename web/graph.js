import {esc} from './covers.js';
import {links,tags,thoughts,thread} from './thread.js';

// Saved links carry a range, even when the other end was never highlighted.
// Keep distinct notes at the same range, but resolve a backlink to a single passage.
const range = x => [x.b,x.s,x.a,x.z].join('-');
export function network(items, books) {
  const nodes = new Map(), passages = new Map(), volumes = new Map();
  function add(key, label, type, source) {
    const node = {key,label,type,source,edges:[]};
    nodes.set(key,node);
    return node;
  }
  function join(a,b,out,back,owner) {
    a.edges.push({to:b,relation:out,owner});
    b.edges.push({to:a,relation:back,owner});
  }
  function passage(x) {
    let v = volumes.get(x.b);
    if (!v) {
      v = add('book-'+x.b,books[x.b]?.t || x.t || 'Untitled','Book');
      volumes.set(x.b,v);
    }
    const p = add('p-'+range(x),x.text,'Passage',x);
    p.book = v;
    passages.set(range(x),p);
    return p;
  }
  for (const k of items) {
    const p = passages.get(range(k)) || passage(k);
    for (const x of thoughts(k)) {
      const n = add('note-'+(x.id === 'note' ? k.id : x.id),x.txt,'Note',k);
      n.book = p.book;
      join(p,n,'Note','On passage');
    }
  }
  let first;
  for (const k of items) {
    for (const x of links(k)) {
      if (!x.text) continue;
      const a = passages.get(range(k)), b = passages.get(range(x)) || passage(x);
      if (a !== b) {
        join(a,b,'Links to','Backlink',{id:k.id,link:x});
        first ??= a;
      }
    }
  }
  for (const p of passages.values()) join(p,p.book,'Book','Passage');
  return {nodes,volumes,passages,first:first || passages.values().next().value};
}

// Filter before indexing so a single-book export never includes another book's private notes.
export function markdown(items, books) {
  const {volumes} = network([...items].sort((a,b)=>a.s-b.s || a.a-b.a), books);
  const blocks = [], here = new Map();
  for (const k of items) here.has(range(k)) ? here.get(range(k)).push(k) : here.set(range(k),[k]);
  const ref = p => '[[#^'+p.key+'|'+p.book.label.replace(/[\[\]|\r\n]/g,' ')+' · passage]]';
  for (const v of volumes.values()) {
    blocks.push('# '+v.label, v.edges.find(e=>e.to.source.au)?.to.source.au);
    for (const {to:p} of v.edges) {
      blocks.push('> '+p.label.replaceAll('\n','\n> '),'^'+p.key);
      if (p.source.ch) blocks.push('*'+p.source.ch+'*');
      const own = here.get(range(p.source)) || [];
      blocks.push([...new Set(own.flatMap(tags))].map(t => '#'+t).join(' '));
      for (const {to,owner,relation} of p.edges) {
        if (to.type === 'Note') blocks.push(to.label);
        if (owner) blocks.push(relation+' '+ref(to)+(relation==='Links to' && owner.link.why ? ' · '+owner.link.why : ''));
      }
      for (const x of own.flatMap(thread)) {
        if (x.y === 'ask') blocks.push('**'+x.q.replace(/\s+/g,' ')+'**',x.txt.replace(/\s*\[\d+(?:\s*,\s*\d+)*\]/g,''));
        if (x.y === 'pic') blocks.push('*Picture: '+[x.v.title,x.v.caption].filter(Boolean).join('. ')+'*');
      }
    }
  }
  return blocks.filter(Boolean).join('\n\n');
}

const short = s => esc(s.length > 82 ? s.slice(0,81)+'…' : s);
const jump = (node,label) => `<button data-a="graphJump" data-key="${esc(node.key)}">${label}</button>`;
export function searchGraph(graph, query) {
  const q = query.trim().toLowerCase();
  if (!q) return '';
  const results = [];
  for (const n of graph.nodes.values()) {
    if (!n.label.toLowerCase().includes(q)) continue;
    results.push(jump(n,`<small>${n.type} ${esc(n.book?.label)}</small>${short(n.label)}`));
    if (results.length === 9) break;
  }
  return results.length ? results.join('') + (results.length===9 ? '<p>Showing the first nine matches.</p>' : '') : '<p>No matches in Kept.</p>';
}

export function graphHtml(graph, state, books) {
  const {nodes,volumes,passages,first} = graph;
  const directory = {key:'books',type:'Collection',label:'All books',edges:Array.from(volumes.values(),to=>({to,relation:'Book'}))};
  const notes = nodes.size-volumes.size-passages.size;
  const n = state.key==='books' && volumes.size>1 ? directory : nodes.get(state.key) || first;
  if (!n) return '<p>Highlight a sentence to start your graph. Use Connect and keep a link to join passages.</p>';
  state.key = n.key;
  const start = state.start = Math.min(state.start,Math.floor((n.edges.length-1)/4)*4);
  const edges = n.edges.slice(start,start+4);
  const coords = [[23,16],[77,84],[77,16],[23,84]];
  const lines = edges.map(({owner},i) => {
    const [x,y] = coords[i];
    return `<line x1="50%" y1="50%" x2="${x}%" y2="${y}%"${owner?'':' stroke-dasharray="4 4"'}/>`;
  }).join('');
  const satellites = edges.map(({to,relation}) => jump(to,`<small>${relation}</small><span>${short(to.label)}</span>`)).join('');
  const connections = edges.filter(e=>e.owner).map(({owner,to,relation}) =>
    `<div class="gEdge">${jump(to,`<small>${relation} · ${esc(to.book.label)}</small>${short(to.label)} →`)}
    <button class="quiet" data-a="contrast" data-id="${esc(owner.id)}" data-n="${esc(owner.link.id)}">Practice connection</button></div>`).join('');
  const b = books[n.source?.b];
  const detail = n.source ? `<small>${esc(n.book.label)}${n.source.ch ? ' · ' + esc(n.source.ch) : ''}</small>
    <p class="serif">${esc(n.label)}</p>
    ${b ? '<button class="btn" data-a="graphSource">'+(b.away?'Download and open source':'Open in book')+'</button>' : '<p>Book unavailable on this device.</p>'}
    ${n.source.id ? `<button class="quiet" data-a="makeCard" data-id="${esc(n.source.id)}">Review passage</button>` : ''}` :
    `<p class="serif">${esc(n.label)}</p><p>${n===directory?'Choose a book to see its passages.':'Choose a passage to explore its notes and links.'}</p>`;
  return `<div class="gSearch"><input type="search" aria-label="Search graph" placeholder="Find a book, passage or note" autocomplete="off">
    <div role="status"></div></div>
    <div class="gGrid"><div>
    <p class="gCount">${volumes.size>1 ? jump(directory,volumes.size+' books ›') : '1 book'} · ${passages.size} ${passages.size===1?'passage':'passages'} · ${notes} ${notes===1?'note':'notes'}</p>
    <div class="gPlot" role="group" aria-label="Connections">
      <svg aria-hidden="true">${lines}</svg>
      <div tabindex="-1" role="heading" aria-level="2"><small>${n.type}</small><span>${short(n.label)}</span></div>
      ${satellites}
    </div>
    ${n.edges.length>4 ? `<div class="gPages"><button data-a="graphPrev" ${start?'':'disabled'}>Previous</button>${start+1}–${start+edges.length} of ${n.edges.length}<button data-a="graphNext" ${start+4<n.edges.length?'':'disabled'}>Next</button></div>`:''}
    </div><div class="gInfo">${detail}${connections}</div></div>`;
}
