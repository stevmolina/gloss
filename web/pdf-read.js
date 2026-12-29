// What pdf.js finds in a PDF, as plain data for pdf-flow.js. It takes the library as an argument, so node can run it too.
const rest = () => new Promise(r => setTimeout(r));

export async function extract(lib, params, step = () => {}) {
  const task = lib.getDocument(params), doc = await task.promise;
  try {
    const pages = [], fonts = {};
    let slept = Date.now();
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      pages.push(await read(lib, page, fonts));
      page.cleanup();
      step(n, doc.numPages);
      if (Date.now() - slept > 40) { await rest(); slept = Date.now(); }
    }
    const info = (await doc.getMetadata().catch(() => null))?.info || {};
    return {pages, outline: await outline(doc, pages), meta: {title: info.Title || '', author: info.Author || '', lang: info.Language || ''}, scan: await scanned(lib, doc)};
  } finally { await task.destroy(); }
}

async function read(lib, page, fonts) {
  const view = page.getViewport({scale: 1}), content = await textOf(page);
  // The names that tell bold from italic only arrive with the drawing list, so ask for it when a new font turns up.
  if (content.items.some(i => i.str && !fonts[i.fontName])) {
    await page.getOperatorList();
    for (const i of content.items) {
      if (!i.str || fonts[i.fontName]) continue;
      let f = null; try { f = page.commonObjs.get(i.fontName); } catch {}
      const name = f?.name || content.styles[i.fontName]?.fontFamily || '';
      fonts[i.fontName] = {name: name.replace(/^[A-Z]{6}\+/, ''), bold: !!f?.bold || /bold|black|heavy|semib|demi|CMBX|SFBX/i.test(name), italic: !!f?.italic || /ital|obli|CMTI|CMMI|SFTI/i.test(name), mono: /mono|courier|consol|CMTT|SFTT|typewriter|inconsolata|menlo/i.test(name)};
    }
  }
  const items = [];
  for (const i of content.items) {
    if (!i.str) continue;
    const t = lib.Util.transform(view.transform, i.transform), size = Math.hypot(t[2], t[3]);
    if (Math.abs(t[1]) > Math.abs(t[0]) * .2 || !size) continue; // Sideways text is a stamp in the margin, not the book.
    const f = fonts[i.fontName];
    items.push({str: i.str, x: round(t[4]), y: round(t[5]), w: round(i.width), size: round(size), font: f.name, bold: f.bold, italic: f.italic, mono: f.mono});
  }
  return {w: round(view.width), h: round(view.height), items};
}
// The library's own getTextContent walks a stream in a way Safari does not know yet, so read it by hand.
async function textOf(page) {
  const reader = page.streamTextContent({disableNormalization: true}).getReader(), items = [], styles = {};
  for (;;) {
    const {value, done} = await reader.read();
    if (done) return {items, styles};
    items.push(...value.items); Object.assign(styles, value.styles);
  }
}
const round = v => Math.round(v * 100) / 100;

async function outline(doc, pages) {
  const list = [];
  const go = async (nodes, depth) => {
    for (const node of nodes || []) {
      if (list.length >= 2000) return;
      try {
        const dest = typeof node.dest === 'string' ? await doc.getDestination(node.dest) : node.dest;
        if (dest) {
          const page = typeof dest[0] === 'object' ? await doc.getPageIndex(dest[0]) : dest[0];
          const top = dest[1]?.name === 'XYZ' ? dest[3] : /^Fit(B?H)$/.test(dest[1]?.name) ? dest[2] : null;
          list.push({title: node.title, page, y: top == null ? 0 : Math.max(0, pages[page].h - top), depth});
        }
      } catch {}
      await go(node.items, depth + 1);
    }
  };
  await go(await doc.getOutline().catch(() => []), 0);
  return list;
}

// A scan with its letters read by a machine: a picture fills the page and the text on top of it is invisible.
async function scanned(lib, doc) {
  let hits = 0, seen = 0;
  for (let i = 0; i < 6; i++) {
    const page = await doc.getPage(1 + Math.floor((i + .5) * doc.numPages / 6)), ops = await page.getOperatorList();
    let hidden = 0, shown = 0, mode = 0;
    ops.fnArray.forEach((fn, k) => {
      if (fn === lib.OPS.setTextRenderingMode) mode = ops.argsArray[k][0];
      else if (fn === lib.OPS.showText) mode === 3 ? hidden++ : shown++;
    });
    if (hidden + shown) { seen++; if (hidden > shown) hits++; }
    page.cleanup();
  }
  return seen > 0 && hits * 2 > seen;
}
