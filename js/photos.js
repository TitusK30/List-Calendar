// Photos are shrunk on the phone, kept in IndexedDB, and shared through the sync
// service. They queue up while offline and go out with the next sync.
import * as S from './store.js';
import { h, icon, toast } from './ui.js';

const open = () => (open.db ??= new Promise((ok, no) => {
  const r = indexedDB.open('ours-photos', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('photos'); r.result.createObjectStore('queue'); };
  r.onsuccess = () => ok(r.result);
  r.onerror = () => { open.db = null; no(r.error); };
}));
async function idb(store, mode, fn) {
  const tx = (await open()).transaction(store, mode);
  const r = fn(tx.objectStore(store));
  return new Promise((ok, no) => {
    tx.oncomplete = () => ok(r?.result);
    tx.onerror = tx.onabort = () => no(tx.error);
  });
}

const LIMIT = 700 * 1024;
async function shrink(file) {
  const src = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    let size = 1600, quality = 0.82;
    for (;;) {
      const k = Math.min(1, size / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * k));
      c.height = Math.max(1, Math.round(img.naturalHeight * k));
      const g = c.getContext('2d');
      g.fillStyle = '#fff';
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', quality));
      if (!blob) throw new Error('photo');
      if (blob.size <= LIMIT) return blob;
      size *= 0.8;
      quality = Math.max(0.6, quality - 0.06);
    }
  } finally { URL.revokeObjectURL(src); }
}

const urls = new Map();
const keep = (id, blob) => { const u = URL.createObjectURL(blob); urls.set(id, u); return u; };

export async function add(file) {
  const blob = await shrink(file), id = S.newId('b');
  await idb('photos', 'readwrite', (o) => o.put(blob, id));
  await idb('queue', 'readwrite', (o) => o.put(1, id));
  keep(id, blob);
  return id;
}

const loading = new Map();
export function url(id) {
  if (urls.has(id)) return Promise.resolve(urls.get(id));
  if (!loading.has(id)) loading.set(id, fetchPhoto(id).finally(() => loading.delete(id)));
  return loading.get(id);
}
async function fetchPhoto(id) {
  const local = await idb('photos', 'readonly', (o) => o.get(id)).catch(() => null);
  if (local) return keep(id, local);
  const { data } = await S.api('/photo/get', { id });
  const blob = fromBase64(data);
  await idb('photos', 'readwrite', (o) => o.put(blob, id)).catch(() => {});
  return keep(id, blob);
}

const fromBase64 = (data) => new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type: 'image/jpeg' });
const base64 = (blob) => new Promise((ok, no) => {
  const r = new FileReader();
  r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1));
  r.onerror = () => no(r.error);
  r.readAsDataURL(blob);
});

let sending = false;
// Returns 'full' when the shared space has no room left for photos.
export async function flush() {
  if (sending) return;
  sending = true;
  try {
    for (const id of await idb('queue', 'readonly', (o) => o.getAllKeys())) {
      const blob = await idb('photos', 'readonly', (o) => o.get(id));
      if (blob) await S.api('/photo/put', { id, data: await base64(blob) });
      await idb('queue', 'readwrite', (o) => o.delete(id));
    }
  } catch (e) { return e.code; } finally { sending = false; }
}

// After joining another space, this phone's photos have to go there too.
export async function requeue() {
  for (const id of await idb('photos', 'readonly', (o) => o.getAllKeys())) await idb('queue', 'readwrite', (o) => o.put(1, id));
  return flush();
}
/* For backups: photos as text */
export const waiting = () => idb('queue', 'readonly', (o) => o.getAllKeys());
export async function read(id) {
  await url(id);
  return base64(await idb('photos', 'readonly', (o) => o.get(id)));
}
export const write = (id, data) => idb('photos', 'readwrite', (o) => o.put(fromBase64(data), id));
export const queueUp = (ids) => idb('queue', 'readwrite', (o) => { for (const id of ids) o.put(1, id); });

export async function clear() {
  await idb('photos', 'readwrite', (o) => o.clear()).catch(() => {});
  await idb('queue', 'readwrite', (o) => o.clear()).catch(() => {});
}

// Sends what is waiting, and says so if there is no room.
export const share = () => flush().then((e) => { if (e === 'full') toast('The shared photo space is full'); });

// A row of up to four photos to add to, look at and remove, for a sheet.
export function strip(ph, { view, changed = () => {}, label = 'Photo' }) {
  let ids = (ph || '').split(',').filter(Boolean), busy = 0;
  const row = h('div.shotrow');
  const pick = h('input', { type: 'file', accept: 'image/*', multiple: true, 'aria-label': 'Add a photo', onchange: async () => {
    const files = [...pick.files].slice(0, 4 - ids.length);
    pick.value = '';
    for (const f of files) {
      busy++; draw(); changed();
      try { ids.push(await add(f)); } catch { toast('That photo couldn’t be added'); }
      busy--; draw(); changed();
    }
  } });
  const adder = h('label.addshot', null, icon('photo'), h('span', null, label), pick);
  const draw = () => {
    adder.hidden = ids.length + busy >= 4;
    row.classList.toggle('none', !ids.length && !busy);
    row.replaceChildren(...ids.map((id) => h('div.shot', null,
      h('button', { 'aria-label': 'View photo', onclick: () => view(id) }, show(h('img', { alt: '' }), id)),
      h('button.round.small', { 'aria-label': 'Remove photo', onclick: () => { ids = ids.filter((x) => x !== id); draw(); changed(); } }, icon('x')))),
    ...Array.from({ length: busy }, () => h('div.shot.wait')), adder);
  };
  draw();
  return { row, value: () => ids.join(','), busy: () => busy > 0 };
}

// An <img> that fills itself in once the photo is here. The other phone may still be sending it.
export function show(img, id, tries = 5) {
  if (img.dataset.id === id) return img;
  img.dataset.id = id;
  img.removeAttribute('src');
  url(id).then((u) => { if (img.dataset.id === id) { img.src = u; img.classList.add('in'); } }, () => {
    if (img.dataset.id !== id) return;
    delete img.dataset.id;
    if (tries) setTimeout(() => { if (img.isConnected && !img.dataset.id) show(img, id, tries - 1); }, 4000);
  });
  return img;
}
