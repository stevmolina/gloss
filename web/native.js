// What the iPhone app adds around the reader. The other half is ios/App/App/Gloss.swift, and Account.swift for signing in.
import {Capacitor, registerPlugin} from '@capacitor/core';
const G = registerPlugin('Gloss'), hex = c => c.length === 4 ? c.replace(/\w/g, '$&$&') : c;
export const paint = (bg, dark, auto) => G.paint({bg: hex(bg), dark, auto}), tap = () => G.tap(), ready = () => G.ready();
// Apple's own dictionary. Only where the native half of it is there.
export const canDefine = () => Capacitor.getPlatform() === 'ios' && !!Capacitor.PluginHeaders?.find(h => h.name === 'Gloss')?.methods.some(m => m.name === 'define'), define = word => G.define({word});
// Google's page opens in the system's sign-in window. What the server gives back is kept in the keychain, one entry for each server.
const ID = registerPlugin('GlossAccount'); export const account = {signIn: async url => { try { return (await ID.signIn({url})).url; } catch (e) { throw Object.assign(new Error(e.message), {code: e.code === 'cancelled' ? 'cancelled' : 'failed'}); } }, token: async (server, value) => (await ID.token({server, ...(value === undefined ? {} : {value})})).value || ''};
// The web view gets its size and the notch a moment after the page starts, and no event tells the page. An element with those edges does.
export const edges = f => new Promise(done => {
  const p = document.createElement('div'); p.style.cssText = 'position:fixed;inset:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom)'; document.body.append(p);
  new ResizeObserver(([e]) => { if (e.contentRect.height < 1) return; f(); done(); }).observe(p);
});
// Only an iPad says how much of the page the keyboard covers.
export const keyboard = f => G.addListener('keyboard', ({height}) => f(height));
// Only incoming books need handling here. Sign-in uses its own session.
export const arrivals = book => G.addListener('open', async ({url}) => {
  if (/^gloss:/i.test(url)) return;
  let f = null; try { const r = await fetch(Capacitor.convertFileSrc(url)); if (r.ok) f = new File([await r.blob()], decodeURIComponent(url.split('/').pop())); } catch (e) { console.warn(e); }
  try { await book(f); } finally { G.done({url}); }
});

const Plan = registerPlugin('GlossPlan');
export const planAction = options => Plan.planAction(options);

// Reading aloud by the phone itself, so it goes on when the screen locks. An older app has no such part.
export const listen = Capacitor.PluginHeaders?.some(h => h.name === 'GlossListen') ? registerPlugin('GlossListen') : null;
