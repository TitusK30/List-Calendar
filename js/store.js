// Local-first store. Every record is a set of fields, and each field carries the
// moment it was changed, so two phones editing at once never lose each other's work.
import { API } from './config.js';

const KEY = 'ours.v1';
const PUSH = 200;
const rand = (n, abc = 'abcdefghijkmnpqrstuvwxyz23456789') =>
  Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => abc[b % abc.length]).join('');

const blank = () => ({ dev: rand(6), name: '', ready: false, token: '', cursor: 0, clock: 0, rec: {}, out: {}, news: [] });

let s = load();
let timer = 0, running = null, failures = 0, firstSync = true;
const listeners = new Set();
export const status = { state: 'idle', at: 0 };

function load() {
  try { return { ...blank(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return blank(); }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { emit({ error: 'full' }); }
}
const emit = (e = {}) => listeners.forEach((f) => f(e));
export const onChange = (f) => listeners.add(f);

export const me = () => ({ name: s.name, ready: s.ready, dev: s.dev, linked: !!s.token });
export const pending = () => Object.keys(s.out).length;
export const newId = (kind) => `${kind}_${rand(12)}`;

const stamp = () => {
  s.clock = Math.max(Date.now(), s.clock + 1);
  return String(s.clock).padStart(15, '0') + s.dev;
};

export function get(id) {
  const r = s.rec[id];
  if (!r) return null;
  const o = { id };
  for (const k in r) o[k] = r[k][0];
  return o;
}
export function all(kind) {
  const out = [];
  for (const id in s.rec) if (id.startsWith(kind + '_') && !s.rec[id].del?.[0]) out.push(get(id));
  return out;
}

// Every record of a kind, deleted ones included.
export const every = (kind) => Object.keys(s.rec).filter((id) => id.startsWith(kind + '_')).map(get);

// Several changes, one save and one redraw. `quiet` leaves the redraw to the caller.
let batching = 0;
export function batch(fn, quiet) {
  batching++;
  try { fn(); } finally { batching--; }
  if (batching) return;
  save();
  if (!quiet) emit();
  soon(250);
}

export function set(id, fields) {
  const r = (s.rec[id] ??= {});
  for (const k in fields) {
    if (r[k] && r[k][0] === fields[k]) continue;
    r[k] = [fields[k], stamp()];
    s.out[`${id}|${k}`] = 1;
  }
  if (batching) return;
  save();
  emit();
  soon(250);
}
export const remove = (id) => set(id, { del: 1 });
export const restore = (id) => set(id, { del: 0 });

export function setName(name) {
  s.name = name.trim();
  s.ready = true;
  set(`m_${s.dev}`, { name: s.name });
}

export function partner() {
  const mine = s.name.toLowerCase();
  const others = all('m').filter((m) => m.id !== `m_${s.dev}` && m.name);
  // A replaced phone leaves an old entry behind, so prefer a name that isn't ours.
  return others.find((m) => m.name.toLowerCase() !== mine) || others[0] || null;
}

// For anything beyond plain records, such as photos.
export const api = (path, body) => (s.token ? call(path, { ...body, token: s.token }) : Promise.reject(Object.assign(new Error('off'), { code: 'off' })));

async function call(path, body, ms = 12000) {
  if (!API) throw Object.assign(new Error('off'), { code: 'off' });
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), path.startsWith('/photo') ? 60000 : ms);
  try {
    // Text body keeps this a "simple" request, so there is no extra round trip.
    const res = await fetch(API + path, { method: 'POST', body: JSON.stringify(body), signal: ctl.signal });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.error || 'server'), { code: data.error || 'server' });
    return data;
  } finally { clearTimeout(t); }
}

let creating = null;
const ensureSpace = () => (creating ??= (async () => {
  if (!s.token) { s.token = (await call('/new', {})).token; s.cursor = 0; save(); }
})().finally(() => { creating = null; }));

export async function inviteCode() {
  await ensureSpace();
  try { return await call('/code', { token: s.token }); } catch (e) {
    if (e.code !== 'gone') throw e;
    // An old link that no longer works: start a new space with everything on this phone.
    s.token = '';
    await ensureSpace();
    sendAll(s);
    save();
    soon(0);
    return call('/code', { token: s.token });
  }
}
const sendAll = (to) => { for (const id in to.rec) for (const k in to.rec[id]) to.out[`${id}|${k}`] = 1; };

// Join the other person's space. Anything already on this phone comes along.
export async function join(code) {
  await running?.catch(() => {});
  const { token } = await call('/join', { code });
  s.token = token;
  s.cursor = 0;
  sendAll(s);
  save();
  await sync();
}

export function leave() {
  const token = s.token;
  if (token) call('/leave', { token }).catch(() => {});
  localStorage.removeItem(KEY);
  s = blank();
}

// Everything here, for a backup file, and back again.
export const pack = () => structuredClone(s);
export async function unpack(saved) {
  clearTimeout(timer);
  await running?.catch(() => {});
  clearTimeout(timer);
  const next = { ...blank(), ...structuredClone(saved) };
  // In the same shared space, anything newer on this phone stays.
  if (s.token && s.token === next.token) {
    for (const id in s.rec) for (const k in s.rec[id]) {
      const r = (next.rec[id] ??= {});
      if (!r[k] || r[k][1] < s.rec[id][k][1]) r[k] = s.rec[id][k];
    }
    next.clock = Math.max(next.clock, s.clock);
  }
  // Offer it all to the service, which keeps whichever side is newer.
  sendAll(next);
  localStorage.setItem(KEY, JSON.stringify(next));
  s = next;
}

export function sync() {
  if (running) return running;
  running = run().finally(() => { running = null; });
  return running;
}

async function run() {
  if (!s.ready) return;
  try {
    await ensureSpace();
    const touched = new Set(), fresh = {}, caughtUp = s.cursor > 0;
    for (let more = true; more;) {
      const keys = Object.keys(s.out).slice(0, PUSH);
      const push = keys.map((key) => {
        const [id, k] = key.split('|');
        const [v, ts] = s.rec[id][k];
        return [id, k, JSON.stringify(v), ts];
      });
      const res = await call('/sync', { token: s.token, since: s.cursor, push });
      push.forEach(([id, k, , ts], i) => { if (s.rec[id]?.[k]?.[1] === ts) delete s.out[keys[i]]; });
      for (const [id, k, v, ts] of res.changes) {
        s.clock = Math.max(s.clock, +ts.slice(0, 15));
        const isNew = !s.rec[id]?.t && !s.rec[id]?.name;
        const r = (s.rec[id] ??= {});
        if (r[k] && r[k][1] >= ts) continue;
        r[k] = [JSON.parse(v), ts];
        delete s.out[`${id}|${k}`];
        if (ts.slice(15) !== s.dev) {
          touched.add(id);
          (fresh[id] ??= { isNew, keys: {} }).keys[k] = r[k][0];
        }
      }
      s.cursor = res.seq;
      more = res.more || Object.keys(s.out).length > 0;
    }
    if (caughtUp) for (const id in fresh) note(id, fresh[id]);
    save();
    failures = 0;
    Object.assign(status, { state: 'ok', at: Date.now() });
    emit({ touched, first: firstSync });
    firstSync = false;
  } catch (e) {
    failures++;
    status.state = e.code === 'off' ? 'off' : e.code === 'gone' ? 'gone' : 'offline';
    save();
    emit();
  }
}

// What the other person did since this phone last looked, one line per thing.
const TOLD = /^[eitdgjk]_/;
function note(id, { isNew, keys }) {
  if (!TOLD.test(id)) return;
  const had = s.news.find((n) => n.id === id);
  const what = keys.del === 1 ? 'removed'
    : isNew || keys.del === 0 ? 'added'
    : keys.got === 1 ? 'got'
    : keys.u === 1 ? 'urgent'
    : ['t', 'name', 's', 'e', 'st', 'et', 'a', 'r', 'c', 'n', 'ph', 'g', 'got'].some((k) => k in keys) ? 'changed' : '';
  if (!what) return;
  s.news = s.news.filter((n) => n.id !== id);
  if (what === 'removed' && had?.what === 'added') return;
  s.news.unshift({ id, what: what === 'changed' && had ? had.what : what, at: Date.now() });
  s.news.length = Math.min(s.news.length, 60);
}
export const news = () => s.news;
export function clearNews() {
  if (!s.news.length) return;
  s.news = [];
  save();
  emit();
}

function soon(ms) {
  clearTimeout(timer);
  timer = setTimeout(tick, ms);
}
async function tick() {
  if (document.hidden) return;
  await sync();
  // A change made while that sync was under way goes out right after it.
  soon(pending() && !failures ? 250 : Math.min(4000 * 2 ** failures, 60000));
}

export function start() {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (pending()) sync(); }
    else { firstSync = true; failures = 0; soon(0); }
  });
  addEventListener('online', () => { failures = 0; soon(0); });
  soon(0);
}
