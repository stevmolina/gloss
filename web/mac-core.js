// In the Mac app this stands in for @capacitor/core (build.mjs), so web/native.js works there as it is.
// The other half is mac/src/native.rs, and mac/swift for the parts that are macOS itself.
export const invoke = (plugin, method, options = {}) => window.__TAURI_INTERNALS__.invoke('native', {plugin, method, options: options ?? {}})
  .catch(e => { throw Object.assign(new Error(e?.message || String(e)), {code: e?.code || undefined}); });

const listeners = {}, kept = {};
// What the Mac side sends. One that comes before anyone listens waits.
const arrived = (plugin, event, data) => {
  const k = plugin + '/' + event, l = listeners[k];
  if (l?.length) l.forEach(f => f(data)); else (kept[k] ??= []).push(data);
};
function listen(plugin, event, f) {
  const k = plugin + '/' + event;
  window.__glossEvent = arrived;
  (listeners[k] ??= []).push(f);
  (kept[k]?.splice(0) || []).forEach(f);
  // Books asked for from Finder are only sent once the page says it listens.
  if (k === 'Gloss/open') invoke('Shell', 'arrivals');
  return Promise.resolve({remove: async () => { listeners[k] = listeners[k].filter(x => x !== f); }});
}

export const Capacitor = {
  getPlatform: () => 'mac',
  PluginHeaders: [{name: 'Gloss', methods: [{name: 'define'}]}, {name: 'GlossListen'}],
  convertFileSrc: url => url.replace(/^opened:\//, '/__opened__/')
};
export const registerPlugin = plugin => new Proxy({}, {get: (_, method) =>
  method === 'then' ? undefined :
  method === 'addListener' ? (event, f) => listen(plugin, event, f) :
  plugin === 'Gloss' && method === 'done' ? options => invoke('Shell', 'done', options) :
  options => invoke(plugin, method, options)});
