// Sync service for the app: a Cloudflare Worker with one D1 database.
// A phone holds a long random token; only its hash is stored here. Join codes are
// short, last a day, and wrong guesses are rate limited.
import { cleanPrefs, goodEndpoint, send, tick, watch } from './push.js';

const ORIGINS = ['https://titusk30.github.io'];
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 letters, no I, O, 0 or 1
const DAY = 864e5;
const PAGE = 2000;
const MAX_BODY = 256 * 1024;
const MAX_PHOTO = 1.3 * 1024 * 1024;
const PHOTOS = 1000; // per space, to stay well inside the free database

const rand = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => ABC[b % 32]).join('');
const hash = async (t) =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t))), (b) => b.toString(16).padStart(2, '0')).join('');

class Fail extends Error { constructor(error, status) { super(error); this.status = status; } }

async function limit(db, req, kind, max, windowMs) {
  const now = Date.now();
  const who = await hash(`${kind}:${req.headers.get('cf-connecting-ip') || 'local'}`);
  const row = await db.prepare(
    `INSERT INTO hits (who, n, reset) VALUES (?1, 1, ?2) ON CONFLICT (who) DO UPDATE SET
       n = CASE WHEN reset < ?3 THEN 1 ELSE n + 1 END,
       reset = CASE WHEN reset < ?3 THEN ?2 ELSE reset END RETURNING n`,
  ).bind(who, now + windowMs, now).first();
  if (row.n > max) throw new Fail('slow', 429);
}

async function addDevice(db, space) {
  const token = rand(40);
  await db.prepare('INSERT INTO devices (token, space, created) VALUES (?, ?, ?)').bind(await hash(token), space, Date.now()).run();
  return token;
}

async function spaceOf(db, token) {
  const row = typeof token === 'string' && token
    ? await db.prepare('SELECT space FROM devices WHERE token = ?').bind(await hash(token)).first() : null;
  if (!row) throw new Fail('gone', 401);
  return row.space;
}

const validChange = (c) => Array.isArray(c) && c.length === 4 && c.every((x) => typeof x === 'string')
  && /^[a-z]_[a-z0-9]{1,24}$/.test(c[0]) && /^[a-z]{1,8}$/.test(c[1]) && c[2].length <= 4000 && /^\d{15}[a-z0-9]{1,12}$/.test(c[3]);

const photoId = (id) => { if (!/^b_[a-z0-9]{12}$/.test(id)) throw new Fail('bad', 400); return id; };

const routes = {
  async '/new'(db, body, req) {
    await limit(db, req, 'new', 20, DAY);
    const space = rand(24);
    await db.prepare('INSERT INTO spaces (id, created) VALUES (?, ?)').bind(space, Date.now()).run();
    return { token: await addDevice(db, space) };
  },

  async '/code'(db, { token }) {
    const space = await spaceOf(db, token);
    const now = Date.now();
    const live = await db.prepare('SELECT code, expires FROM codes WHERE space = ? AND expires > ?').bind(space, now + DAY / 24).first();
    if (live) return live;
    const code = rand(6), expires = now + DAY;
    await db.batch([
      db.prepare('DELETE FROM codes WHERE space = ? OR expires < ?').bind(space, now),
      db.prepare('INSERT INTO codes (code, space, expires) VALUES (?, ?, ?)').bind(code, space, expires),
    ]);
    return { code, expires };
  },

  async '/join'(db, { code }, req) {
    await limit(db, req, 'join', 15, 10 * 60e3);
    const clean = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const row = await db.prepare('SELECT space FROM codes WHERE code = ? AND expires > ?').bind(clean, Date.now()).first();
    if (!row) throw new Fail('code', 404);
    return { token: await addDevice(db, row.space) };
  },

  async '/leave'(db, { token }) {
    await spaceOf(db, token);
    const mine = await hash(token);
    await db.batch([
      db.prepare('DELETE FROM devices WHERE token = ?').bind(mine),
      db.prepare('DELETE FROM pushes WHERE token = ?').bind(mine),
    ]);
    return {};
  },

  async '/sync'(db, { token, since, push = [] }, req, env, ctx) {
    const space = await spaceOf(db, token);
    if (!Array.isArray(push) || push.length > 200 || !push.every(validChange)) throw new Fail('bad', 400);
    since = Number.isSafeInteger(since) && since > 0 ? since : 0;
    if (push.length) {
      const tell = await watch(env, space, await hash(token), since, push).catch((e) => console.error(e));
      // One transaction: take the next number, then keep the newest value of each field.
      await db.batch([
        db.prepare('UPDATE spaces SET seq = seq + 1 WHERE id = ?').bind(space),
        db.prepare(
          `INSERT INTO fields (space, id, k, v, ts, seq)
             SELECT ?1, value ->> 0, value ->> 1, value ->> 2, value ->> 3, (SELECT seq FROM spaces WHERE id = ?1)
             FROM json_each(?2) WHERE true
           ON CONFLICT (space, id, k) DO UPDATE SET v = excluded.v, ts = excluded.ts, seq = excluded.seq
             WHERE excluded.ts > fields.ts`,
        ).bind(space, JSON.stringify(push)),
      ]);
      if (tell) ctx.waitUntil(tell().catch((e) => console.error(e)));
    }
    const { results } = await db.prepare('SELECT id, k, v, ts, seq FROM fields WHERE space = ? AND seq > ? ORDER BY seq LIMIT ?')
      .bind(space, since, PAGE + 1).all();
    let rows = results;
    const more = rows.length > PAGE;
    // Never split one push across pages. A push is at most 200 rows, so this always leaves some.
    if (more) { const last = rows[rows.length - 1].seq; rows = rows.filter((r) => r.seq < last); }
    return { seq: rows.length ? rows[rows.length - 1].seq : since, more, changes: rows.map((r) => [r.id, r.k, r.v, r.ts]) };
  },

  // Turns notifications on for this phone, or changes which ones it gets.
  async '/push/save'(db, { token, dev, endpoint, p256dh, auth, tz, prefs }, req, env) {
    const space = await spaceOf(db, token);
    if (!/^[a-z0-9]{1,12}$/.test(dev) || !goodEndpoint(env, endpoint) || !/^[\w-]{80,100}$/.test(p256dh) || !/^[\w-]{16,40}$/.test(auth)) throw new Fail('bad', 400);
    try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); } catch { tz = 'UTC'; }
    const mine = await hash(token);
    await db.batch([
      db.prepare('DELETE FROM pushes WHERE endpoint = ? AND token <> ?').bind(endpoint, mine),
      db.prepare('INSERT OR REPLACE INTO pushes (token, space, dev, endpoint, p256dh, auth, tz, prefs, updated) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(mine, space, dev, endpoint, p256dh, auth, tz || 'UTC', JSON.stringify(cleanPrefs(prefs)), Date.now()),
    ]);
    return {};
  },

  async '/push/off'(db, { token }) {
    await spaceOf(db, token);
    await db.prepare('DELETE FROM pushes WHERE token = ?').bind(await hash(token)).run();
    return {};
  },

  async '/push/test'(db, { token }, req, env) {
    await spaceOf(db, token);
    await limit(db, req, 'test', 20, 10 * 60e3);
    const phone = await db.prepare('SELECT * FROM pushes WHERE token = ?').bind(await hash(token)).first();
    if (!phone) throw new Fail('nophone', 404);
    return { status: await send(env, phone, { title: 'Notifications are working', body: 'You’ll hear from Ours right here.', tag: 'test' }) };
  },

  async '/photo/put'(db, { token, id, data }) {
    const space = await spaceOf(db, token);
    photoId(id);
    if (typeof data !== 'string' || !/^[A-Za-z0-9+/]+=*$/.test(data)) throw new Fail('bad', 400);
    const { n } = await db.prepare('SELECT count(*) AS n FROM photos WHERE space = ?').bind(space).first();
    if (n >= PHOTOS) throw new Fail('full', 507);
    await db.prepare('INSERT INTO photos (space, id, data, created) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING').bind(space, id, data, Date.now()).run();
    return {};
  },

  async '/photo/get'(db, { token, id }) {
    const space = await spaceOf(db, token);
    const row = await db.prepare('SELECT data FROM photos WHERE space = ? AND id = ?').bind(space, photoId(id)).first();
    if (!row) throw new Fail('nophoto', 404);
    return row;
  },
};

export default {
  async scheduled(event, env) { await tick(env, event.scheduledTime); },

  async fetch(req, env, ctx) {
    const origin = req.headers.get('origin');
    const allowed = [...ORIGINS, ...(env.DEV_ORIGIN ? [env.DEV_ORIGIN] : [])];
    const headers = { 'content-type': 'application/json', 'cache-control': 'no-store', vary: 'origin' };
    if (allowed.includes(origin)) headers['access-control-allow-origin'] = origin;
    const reply = (data, status = 200) => new Response(JSON.stringify(data), { status, headers });
    const path = new URL(req.url).pathname;
    if (req.method === 'GET' && path === '/') {
      await env.DB.prepare('SELECT count(*) AS n FROM spaces').first();
      return reply({ ok: true });
    }
    const route = Object.hasOwn(routes, path) && routes[path];
    if (req.method !== 'POST' || !route) return reply({ error: 'missing' }, 404);
    try {
      const text = await req.text();
      if (text.length > (path === '/photo/put' ? MAX_PHOTO : MAX_BODY)) throw new Fail('big', 413);
      let body;
      try { body = JSON.parse(text); } catch { throw new Fail('bad', 400); }
      if (!body || typeof body !== 'object') throw new Fail('bad', 400);
      return reply(await route(env.DB, body, req, env, ctx));
    } catch (e) {
      if (e instanceof Fail) return reply({ error: e.message }, e.status);
      console.error(e);
      return reply({ error: 'server' }, 500);
    }
  },
};
