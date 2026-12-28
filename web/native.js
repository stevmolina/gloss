// What the iPhone app adds around the reader. The other half is ios/App/App/Gloss.swift, and Account.swift for signing in.
import {Capacitor, registerPlugin} from '@capacitor/core';
const G = registerPlugin('Gloss'), hex = c => c.length === 4 ? c.replace(/\w/g, '$&$&') : c;
export const paint = (bg, dark) => G.paint({bg: hex(bg), dark}), tap = () => G.tap(), ready = () => G.ready();
// Google's page opens in the system's sign-in window. What the server gives back is kept in the keychain, one entry for each server.
const ID = registerPlugin('GlossAccount'); export const account = {signIn: async url => { try { return (await ID.signIn({url})).url; } catch (e) { throw Object.assign(new Error(e.message), {code: e.code === 'cancelled' ? 'cancelled' : 'failed'}); } }, token: async (server, value) => (await ID.token({server, ...(value === undefined ? {} : {value})})).value || ''};
// The web view gets its size and the notch a moment after the page starts, and no event tells the page. An element with those edges does.
export const edges = f => new Promise(done => {
  const p = document.createElement('div'); p.style.cssText = 'position:fixed;inset:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom)'; document.body.append(p);
  new ResizeObserver(([e]) => { if (e.contentRect.height < 1) return; f(); done(); }).observe(p);
});
// Only an iPad says how much of the page the keyboard covers.
export const keyboard = f => G.addListener('keyboard', ({height}) => f(height));
// gloss://key?k=CODE switches the companion on. Anything else that arrives is a book from Files, Mail or Safari.
export const arrivals = (key, book) => G.addListener('open', async ({url}) => {
  if (/^gloss:/i.test(url)) { const u = new URL(url); if (u.host === 'key') key(u.searchParams.get('k') || ''); return; }
  let f = null; try { const r = await fetch(Capacitor.convertFileSrc(url)); if (r.ok) f = new File([await r.blob()], decodeURIComponent(url.split('/').pop())); } catch (e) { console.warn(e); }
  try { await book(f); } finally { G.done({url}); }
});

// Isolated simulator probe, not included in production.
setTimeout(async () => {
  const Plan = registerPlugin('GlossPlan');
  const use = (action) => Plan.planAction({action,instructions:'Explain',input:'Example'});
  let current = 'status';
  const display = text => {
    const box=document.createElement('p');
    box.style.cssText='position:fixed;inset:30% 5% auto;background:white;color:black;padding:20px;z-index:999999';
    box.textContent = text; document.body.append(box);
  };
  try {
    await use('status');
    current='login'; await use('connect');
    current='inference'; const {text} = await use('answer');
    if (!text.includes('messenger')) throw Error();
    current='disconnect'; await use('disconnect');
    if ((await use('status')).connected) throw Error();
    display('Plan checks passed');
  } catch(e) {display('Plan failed '+current+' '+e.code)}
}, 2500);
