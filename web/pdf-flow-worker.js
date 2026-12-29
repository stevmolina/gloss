import {flowPdf} from './pdf-flow.js';
onmessage = e => postMessage(flowPdf(e.data.raw, e.data.name));
