// Which Gloss server this device talks to, and how it says who is asking. A website is always its own server; the app can choose one.
const LIVE = __SERVER__, TEST = LIVE.startsWith('http:'); let token = '';
const box = {get: k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } }, set(k, v) { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch {} }};
export const Who = {user: null}; // Set while someone is signed in.
export const server = () => __APP__ ? box.get('server') || LIVE : '', useServer = s => box.set('server', s === LIVE ? '' : s), host = (s = server()) => s.replace(/^https?:\/\//, ''), useToken = t => { token = t || ''; };
// https only. A test build may also talk to this same machine.
export function address(s) { s = s.trim(); if (!s) return LIVE; if (!/^[a-z]+:\/\//i.test(s)) s = 'https://' + s; try { const u = new URL(s); return u.protocol === 'https:' || TEST && u.protocol === 'http:' && u.hostname === 'localhost' ? u.origin : null; } catch { return null; } }
export const api = (p, o = {}) => fetch(server() + p, {...o, headers: {...(__APP__ ? token ? {authorization: 'Bearer ' + token} : {} : {'x-gloss': '1'}), ...o.headers}});
// The access code belongs to one server and is never sent to another.
const name = () => !__APP__ || server() === LIVE ? 'k' : 'k@' + server(); export const K = {get key() { return box.get(name()); }, set key(v) { box.set(name(), v); }, get on() { return !!(Who.user || this.key); }};
