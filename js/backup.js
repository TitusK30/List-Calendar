// One file that holds everything this phone knows: every record, the photos, the look,
// and the key to the shared space, so a restored phone is the same person in the same pair.
//
// The file is a JSON list, one entry per line: a header, then each photo as base64.
// The header knows each photo's length, so photos are read one at a time and a cut-off
// file is noticed before anything is touched.
import * as D from './dates.js';
import * as S from './store.js';
import * as P from './photos.js';
import { h, icon, toast, sheet, buzz } from './ui.js';
import { count, dayLabel } from './common.js';

const LOOKS = ['ours.look', 'ours.view', 'ours.push', 'ours.weather', 'ours.paper', 'ours.lists'];
const FORMAT = 1;
class Bad extends Error {}

const photosOf = (rec) => [...new Set(Object.entries(rec).filter(([id, r]) => 'eitu'.includes(id[0]) && !r.del?.[0]).flatMap(([, r]) => (r.ph?.[0] || '').split(',')).filter(Boolean))];

/* ---------- Making the file ---------- */
export async function make(progress = () => {}) {
  await S.sync(); // offline is fine, whatever is unsent goes in the file too
  const store = S.pack(), queue = await P.waiting(), ids = [...new Set([...photosOf(store.rec), ...queue])];
  const photos = [], parts = [];
  let missing = 0;
  for (const [i, id] of ids.entries()) {
    progress(i, ids.length);
    try {
      const data = await P.read(id);
      photos.push([id, data.length]);
      parts.push(new Blob([',\n"', data, '"'])); // a Blob, so many photos don't fill the memory
    } catch { missing++; }
  }
  const looks = Object.fromEntries(LOOKS.map((k) => [k, localStorage.getItem(k)]));
  const head = JSON.stringify({ app: 'ours', format: FORMAT, at: Date.now(), store, looks, queue, photos });
  const file = new File(['[', head, ...parts, '\n]\n'], `Ours backup ${D.today()}.json`, { type: 'application/json' });
  await open(file);
  return { file, missing };
}

/* ---------- Reading it back ---------- */
export async function open(file) {
  let end = -1, at = 0;
  for (const step = 1 << 20; end < 0 && at < file.size && at < 40 * step; at += step) {
    const i = new Uint8Array(await file.slice(at, at + step).arrayBuffer()).indexOf(10);
    if (i >= 0) end = at + i;
  }
  let head;
  try { head = JSON.parse((await file.slice(0, end).text()).replace(/^\[/, '').replace(/,$/, '')); } catch { /* not ours */ }
  if (head?.app !== 'ours' || !head.store?.rec || !head.store.dev) throw new Bad('That isn’t a backup from Ours.');
  if (head.format > FORMAT) throw new Bad('That backup is from a newer version. Close the app, open it again and retry.');
  const size = end + 1 + head.photos.reduce((n, [, len]) => n + len + 4, 0) + 1;
  if (file.size < size) throw new Bad('Part of that file is missing. Try another copy.');
  return { ...head, file, start: end + 1 };
}

export async function restore(b) {
  let at = b.start;
  for (const [id, len] of b.photos) {
    await P.write(id, await b.file.slice(at + 1, at + 1 + len).text());
    at += len + 4; // two quotes, a comma and a new line
  }
  await P.queueUp(b.queue);
  await S.unpack(b.store);
  for (const k of LOOKS) if (b.looks[k]) localStorage.setItem(k, b.looks[k]); else localStorage.removeItem(k);
  sessionStorage.setItem('ours.back', '1');
  location.reload();
}
export function welcomeBack() {
  if (!sessionStorage.getItem('ours.back')) return;
  sessionStorage.removeItem('ours.back');
  toast('Everything is back');
}

/* ---------- Pieces for the screens ---------- */
function summary(b) {
  const { name, rec, dev, token } = b.store, live = Object.entries(rec).filter(([, r]) => !r.del?.[0]);
  const n = (kind) => live.filter(([id, r]) => id[0] === kind && r.t?.[0]).length;
  const others = live.filter(([id, r]) => id[0] === 'm' && id !== `m_${dev}` && r.name?.[0]).map(([, r]) => r.name[0]);
  const other = others.find((x) => x.toLowerCase() !== name.toLowerCase()) || others[0];
  const when = new Date(b.at), row = (text, val) => h('div.line', null, h('span', null, text), h('span.val', null, val));
  return h('div.group.whatsin', null,
    row('You', name),
    row('Linked with', (token && other) || 'No one yet'),
    row('Saved', `${dayLabel(D.today(when))}, ${when.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`),
    row('Inside', [count(n('e'), 'plan'), count(n('k'), 'to-do', 'to-dos')].join(', ')),
    row('', [count(n('i') + n('t'), 'list item'), count(b.photos.length, 'photo')].join(', ')));
}
function chooser(text, cls, got, err) {
  const input = h('input', { type: 'file', accept: '.json,application/json', 'aria-label': text, onchange: async () => {
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    err.textContent = '';
    try { got(await open(file)); } catch (e) { err.textContent = e instanceof Bad ? e.message : 'That file couldn’t be opened. Try again.'; }
  } });
  return h(`label.${cls}.choose`, null, text, input);
}
// The step after a file is chosen, on the welcome screen or in a sheet.
function confirm(b, note) {
  const err = h('p.error.center', { role: 'alert' });
  const go = h('button.main', { onclick: async () => {
    go.disabled = true;
    go.textContent = 'Bringing it back…';
    try { await restore(b); } catch {
      err.textContent = 'That didn’t work. This phone may be low on space.';
      go.disabled = false;
      go.textContent = 'Restore everything';
    }
  } }, 'Restore everything');
  return [summary(b), note && h('p', null, note), go, err];
}

export function welcomeStep(show, back) {
  const err = h('p.error.center', { role: 'alert' });
  show(h('h1', null, 'Restore your backup'), h('p', null, 'Choose the file you saved. It’s named “Ours backup”.'),
    chooser('Choose the file', 'main', (b) => show(h('h1', null, `Welcome back, ${b.store.name}`), confirm(b), h('button.plain', { onclick: () => welcomeStep(show, back) }, 'Choose another file')), err),
    h('button.plain', { onclick: back }, 'Back'), err);
}

export function page(back) {
  const err = h('p.error.center', { role: 'alert' });
  sheet('Backup', [
    h('p', null, 'Saves everything to one file: plans, to-dos, lists, dinners, notes, photos, colors and your link to each other.'),
    h('button.main', { onclick: () => save(back) }, 'Export everything'),
    chooser('Restore from a file', 'plain.soft', (b) => sheet('Restore this backup?', confirm(b, 'This replaces what’s on this phone now.'), { back: () => page(back) }), err),
    err,
  ], { back });
}

function save(back) {
  const again = () => page(back), said = h('p', { 'aria-live': 'polite' }, 'Gathering everything…');
  const go = h('button.main', { disabled: true }, 'Save the file'), err = h('p.error.center', { role: 'alert' });
  const inside = h('div'), next = h('div.stack', { hidden: true });
  let here = true;
  sheet('Export everything', [said, inside, go, next, err], { back: again, closed: () => { here = false; } });
  make((i, n) => { said.textContent = `Gathering photos, ${i + 1} of ${n}…`; }).then(async ({ file, missing }) => {
    if (!here) return;
    said.textContent = 'This file can open your shared calendar, so keep it private.';
    inside.append(summary(await open(file)));
    if (missing) err.textContent = `${count(missing, 'photo')} couldn’t be reached, so ${missing === 1 ? 'it isn’t' : 'they aren’t'} in this file. Try again with a good connection.`;
    go.disabled = false;
    go.onclick = async () => {
      if (navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file] }); } catch (e) { if (e.name === 'AbortError') return; download(file); }
      } else download(file);
      buzz();
      go.className = 'plain';
      go.textContent = 'Save it again';
      next.hidden = false;
    };
  }, () => { said.textContent = ''; err.textContent = 'The file couldn’t be made. Try again.'; });

  const bad = h('p.error.center', { role: 'alert' });
  next.append(
    h('p', null, 'Before you delete the app, choose the file you just saved to be sure it’s there and complete.'),
    chooser('Check my file', 'main', (b) => {
      const same = b.store.dev === S.me().dev;
      if (!same) { bad.textContent = `That backup belongs to ${b.store.name}’s phone.`; return; }
      buzz();
      sheet('Your file is good', [h('div.allgood', null, icon('check')), summary(b),
        h('p', null, 'You can delete the app now. Don’t tap “Unlink this phone” first, because that cuts the link saved in this file.'),
        h('p', null, 'Add the app to your Home Screen again, open it and tap “Restore a backup”.')], { back: again });
    }, bad), bad);
}
function download(file) {
  const url = URL.createObjectURL(file);
  h('a', { href: url, download: file.name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
