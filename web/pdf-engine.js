// Everything a PDF needs, built apart from the app and fetched only when somebody adds one.
import './pdf-shim.js';
import * as lib from 'pdfjs-dist/legacy/build/pdf.min.mjs';
import {extract} from './pdf-read.js';

const here = name => new URL(name, import.meta.url).href;
lib.GlobalWorkerOptions.workerSrc = here('worker.js');

// The layout rules run for seconds on a long book, so they get a thread of their own and the page stays awake.
const flow = (raw, name) => new Promise((done, failed) => {
  const w = new Worker(here('flow.js'), {type: 'module'});
  w.onmessage = e => { w.terminate(); done(e.data); };
  w.onerror = e => { w.terminate(); failed(new Error(e.message)); };
  w.postMessage({raw, name});
});

export async function read(data, name, step) {
  let raw;
  try {
    // No drawing is done, so nothing is evaluated, no font is installed and no picture is decoded.
    raw = await extract(lib, {data, isEvalSupported: false, disableFontFace: true, useSystemFonts: false, maxImageSize: 1, verbosity: 0}, step);
  } catch (e) {
    console.warn(e);
    return {bad: e?.name === 'PasswordException' ? 'locked' : 'damaged'};
  }
  return flow(raw, name);
}
