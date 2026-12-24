// Notifications: who gets told what, and the Web Push protocol (RFC 8291 and 8292).
import * as D from '../js/dates.js';

const enc = new TextEncoder();
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const join = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
};

/* ---------- Sending one message ---------- */
const APP = 'https://titusk30.github.io/List-Calendar/';

async function encrypt(sub, text) {
  const theirs = unb64(sub.p256dh), secret = unb64(sub.auth);
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const ours = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const peer = await crypto.subtle.importKey('raw', theirs, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: peer }, pair.privateKey, 256));
  const hkdf = async (salt, key, info, len) => new Uint8Array(await crypto.subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt, info }, await crypto.subtle.importKey('raw', key, 'HKDF', false, ['deriveBits']), len * 8));
  const ikm = await hkdf(secret, shared, join(enc.encode('WebPush: info\0'), theirs, ours), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const iv = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const aes = await crypto.subtle.importKey('raw', key, 'AES-GCM', false, ['encrypt']);
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aes, join(enc.encode(text), new Uint8Array([2]))));
  return join(salt, new Uint8Array([0, 0, 16, 0, ours.length]), ours, sealed);
}

async function pass(env, endpoint) {
  const jwk = JSON.parse(env.VAPID_KEY);
  const key = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y, d: jwk.d }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const part = (o) => b64(enc.encode(JSON.stringify(o)));
  const body = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: APP })}`;
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(body));
  return `vapid t=${body}.${b64(sig)}, k=${b64(join(new Uint8Array([4]), unb64(jwk.x), unb64(jwk.y)))}`;
}

// Returns the push service's status, or 0 when it couldn't be reached.
export async function send(env, sub, msg, ttl = 3600) {
  let status = 0;
  try {
    const res = await fetch(sub.endpoint, {
      method: 'POST',
      headers: { authorization: await pass(env, sub.endpoint), 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: String(ttl), urgency: 'high' },
      body: await encrypt(sub, JSON.stringify(msg)),
    });
    status = res.status;
    if (!res.ok) console.error('push refused', status, (await res.text()).slice(0, 200));
  } catch (e) { console.error('push failed', e); }
  // The phone turned notifications off or the app was deleted.
  if (status === 404 || status === 410) await env.DB.prepare('DELETE FROM pushes WHERE endpoint = ?').bind(sub.endpoint).run();
  return status;
}

// Only the real push services, so nobody can point this server at something else.
const HOSTS = /(^|\.)(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;
export function goodEndpoint(env, url) {
  try {
    const u = new URL(url);
    return url.length < 1000 && ((u.protocol === 'https:' && HOSTS.test(u.hostname)) || (!!env.DEV_ORIGIN && u.hostname === '127.0.0.1'));
  } catch { return false; }
}

/* ---------- What each phone wants ---------- */
const FLAGS = ['plans', 'tasks', 'morning', 'love', 'added', 'given', 'urgent'];
export function cleanPrefs(p) {
  const out = Object.fromEntries(FLAGS.map((k) => [k, !!p?.[k]]));
  out.lead = [0, 10, 30, 60].includes(p?.lead) ? p.lead : 30;
  out.at = /^([01]\d|2[0-3]):[0-5]\d$/.test(p?.at) ? p.at : '08:00';
  return out;
}

/* ---------- Reading the shared records ---------- */
async function records(db, space, kinds) {
  const found = await db.batch(kinds.map((kind) =>
    db.prepare('SELECT id, k, v FROM fields WHERE space = ?1 AND id > ?2 AND id < ?3').bind(space, `${kind}_`, `${kind}\``)));
  const out = {};
  for (const { results } of found) for (const { id, k, v } of results) (out[id] ??= { id })[k] = JSON.parse(v);
  return out;
}
const list = (recs, kind) => Object.values(recs).filter((r) => r.id[0] === kind && !r.del && r.t);
const nameOf = (recs, id) => (recs[id]?.name || '').trim();
const same = (a, b) => a.toLowerCase() === b.toLowerCase();
const phones = async (db, space) => (space
  ? await db.prepare('SELECT * FROM pushes WHERE space = ?').bind(space).all()
  : await db.prepare('SELECT * FROM pushes ORDER BY space').all()).results.map((p) => ({ ...p, prefs: JSON.parse(p.prefs) }));
// A to-do for nobody in particular is for both.
const isFor = (recs, k, phone) => !k.w || same(nameOf(recs, k.w), nameOf(recs, `m_${phone.dev}`));

/* ---------- When the other person changes something ---------- */
const NEWS = /^[ekli]_/;
// Call before saving a push. Gives back a function that tells the other phone after it.
export async function watch(env, space, token, since, push) {
  // A phone that just joined sends its whole past, and that isn't news.
  if (!since || !env.VAPID_KEY) return null;
  const recent = String(Date.now() - 12 * 3600e3).padStart(15, '0');
  const fresh = push.filter(([id, k, , ts]) => NEWS.test(id) && ['t', 'u', 'w'].includes(k) && ts > recent);
  if (!fresh.length) return null;
  const db = env.DB;
  if (!(await db.prepare('SELECT 1 FROM pushes WHERE space = ? AND token <> ? LIMIT 1').bind(space, token).first())) return null;
  const ids = JSON.stringify([...new Set(fresh.map(([id]) => id))]);
  const read = async () => {
    const out = {};
    const { results } = await db.prepare(`SELECT id, k, v FROM fields WHERE space = ?1 AND (id IN (SELECT value FROM json_each(?2)) OR (id > 'm_' AND id < 'm\`'))`).bind(space, ids).all();
    for (const { id, k, v } of results) (out[id] ??= { id })[k] = JSON.parse(v);
    return out;
  };
  const before = await read();
  return async () => {
    const now = await read(), by = nameOf(now, `m_${fresh[0][3].slice(15)}`) || 'Your partner';
    const changed = JSON.parse(ids).map((id) => now[id]).filter((r) => r?.t && !r.del && !r.got);
    const isNew = (r) => !before[r.id]?.t;
    for (const phone of await phones(db, space)) {
      if (phone.token === token || same(by, nameOf(now, `m_${phone.dev}`))) continue;
      const tell = async (on, some, title, body) => {
        if (!on || !some.length) return;
        await send(env, phone, { title: some.length > 1 ? title(some.length) : title(1, some[0]), body: some.length > 1 ? some.map((r) => r.t).join(', ').slice(0, 150) : body(some[0]), tag: some[0].id, go: some[0].id }, 86400);
      };
      const of = (kind, test) => changed.filter((r) => r.id[0] === kind && test(r));
      const me = (r) => r.w && isFor(now, r, phone);
      await tell(phone.prefs.love, of('l', isNew), () => `${by} left you a love note`, () => 'Open it to read it.');
      await tell(phone.prefs.added, of('e', isNew), (n) => `${by} added ${n > 1 ? `${n} plans` : 'a plan'}`, (r) => `${r.t}, ${when(r)}`);
      await tell(phone.prefs.given, of('k', (r) => (isNew(r) ? isFor(now, r, phone) : me(r) && before[r.id].w !== r.w)),
        (n, r) => `${by} ${r && me(r) ? 'gave you' : 'added'} ${n > 1 ? `${n} to-dos` : 'a to-do'}`, (r) => (r.s ? `${r.t}, ${when({ ...r, a: !r.st })}` : r.t));
      await tell(phone.prefs.urgent, of('i', (r) => r.u && !before[r.id]?.u), () => `${by} needs something from the store`, (r) => r.t);
    }
  };
}
const when = (r) => D.fmt(r.s, { weekday: 'short', month: 'short', day: 'numeric' }) + (r.a || !r.st ? '' : ` at ${D.short(r.st)}`);

/* ---------- By the clock ---------- */
const STEP = 5 * 60e3; // how often the clock is checked
const at = (day, hm) => Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10), +hm.slice(0, 2), +hm.slice(3, 5));

// The phone's own wall clock, as if it were UTC, because plans are saved in local time.
function wallClock(tz, now) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
    .formatToParts(now).map((x) => [x.type, x.value]));
  return at(`${p.year}-${p.month}-${p.day}`, `${p.hour}:${p.minute}`);
}

// Everything due on this phone now: [key, message], where a key is only ever sent once.
export function due(recs, phone, now) {
  const { prefs } = phone, clock = wallClock(phone.tz, now), today = new Date(clock).toISOString().slice(0, 10), out = [];
  // Rounded down to a check of the clock, so a reminder can be a little early but never late.
  const ready = (moment, late) => { const m = Math.floor(moment / STEP) * STEP; return m <= clock && clock <= m + late; };
  if (prefs.plans) {
    for (const ev of list(recs, 'e')) {
      if (ev.a || !ev.st) continue;
      for (const day of [today, D.add(today, 1)]) {
        if (D.occurrence(ev, day) !== day) continue;
        const start = at(day, ev.st);
        if (ready(start - prefs.lead * 60e3, Math.max(prefs.lead * 60e3 - STEP, 3 * STEP))) out.push([`${ev.id}:${start}`, { title: ev.t, body: `Starts at ${D.short(ev.st)}`, tag: ev.id, go: ev.id }]);
      }
    }
  }
  const mine = prefs.tasks || prefs.morning ? list(recs, 'k').filter((k) => !k.got && k.s && k.s <= today && isFor(recs, k, phone)) : [];
  if (prefs.tasks) {
    for (const k of mine) {
      if (k.st && ready(at(k.s, k.st), 3 * STEP)) out.push([`${k.id}:${at(k.s, k.st)}`, { title: k.t, body: `To do at ${D.short(k.st)}`, tag: k.id, go: k.id }]);
    }
  }
  if (prefs.morning && ready(at(today, prefs.at), 12 * STEP)) {
    const plans = D.eventsOn(list(recs, 'e'), today).map(({ ev, n }) => (ev.a || !ev.st || n ? ev.t : `${D.short(ev.st)} ${ev.t}`));
    const meal = recs[`d_${today.replaceAll('-', '')}`];
    const lines = [plans.length > 4 ? [...plans.slice(0, 4), `${plans.length - 4} more`].join(', ') : plans.join(', '),
      mine.length === 1 ? `To do: ${mine[0].t}` : mine.length ? `${mine.length} to-dos` : '',
      meal?.t && !meal.del ? `Dinner: ${meal.t}` : ''].filter(Boolean);
    if (lines.length) out.push([`today:${today}`, { title: `Today, ${D.fmt(today, { weekday: 'long', month: 'short', day: 'numeric' })}`, body: lines.join('\n'), tag: 'today', go: 'today' }]);
  }
  return out;
}

export async function tick(env, now = Date.now()) {
  const db = env.DB, all = await phones(db), spaces = new Map();
  for (const phone of all) {
    if (!phone.prefs.plans && !phone.prefs.tasks && !phone.prefs.morning) continue;
    if (!spaces.has(phone.space)) spaces.set(phone.space, await records(db, phone.space, ['e', 'k', 'd', 'm']));
    for (const [key, msg] of due(spaces.get(phone.space), phone, now)) {
      const claim = db.prepare('INSERT INTO sent (token, what, at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING RETURNING what').bind(phone.token, key, now);
      if (!(await claim.first())) continue;
      const status = await send(env, phone, msg);
      // Couldn't be delivered to the push service, so the next check tries again.
      if (!status || status === 429 || status >= 500) await db.prepare('DELETE FROM sent WHERE token = ? AND what = ?').bind(phone.token, key).run();
    }
  }
  if (new Date(now).getUTCMinutes() < 5) await db.prepare('DELETE FROM sent WHERE at < ?').bind(now - 3 * 864e5).run();
}
