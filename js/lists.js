// The buy list with its usuals, and any extra lists. The buy list is one plain list
// until something on it has a store. Then each store gets its own section.
// Buy list items are 'i' records. Items on other lists are 't' records with `l` set.
import * as S from './store.js';
import { $, h, icon, field, clearable, toast, sheet, closeSheet, swipeRow, closeRow, rows, reorder, party, animate, buzz } from './ui.js';
import { count, removeWithUndo, isLit, light } from './common.js';
import * as P from './photos.js';
import { viewer } from './us.js';
import { PALETTE } from './cats.js';
import { itemPic, listPic, pictures, typedEmoji, PICKS } from './pics.js';

let openList = ''; // '' is the buy list
let shell = { visible: () => false, header() {}, render() {} };

// Choices this phone keeps to itself.
const prefs = { pics: true, got: true, tip: true };
try { Object.assign(prefs, JSON.parse(localStorage.getItem('ours.lists') || '{}')); } catch { /* start fresh */ }
const prefer = (change) => { Object.assign(prefs, change); try { localStorage.setItem('ours.lists', JSON.stringify(prefs)); } catch { /* until the app closes */ } };

// Shopping mode shows only what is left, big, and can keep to one store.
let shopping = false, only = null;
const byStore = () => !openList && items().some((i) => !i.got && storeOf(i));
const stores = () => S.all('s').filter((x) => x.name).sort((a, b) => a.ord - b.ord || a.id.localeCompare(b.id));

// Singular, lower case, letters only: "2 lbs Tomatoes" becomes "lb tomato".
const one = (w) => (w.length < 4 || /(ss|us)$/.test(w) ? w
  : /ies$/.test(w) && w.length > 4 ? w.slice(0, -3) + 'y'
  : /(oes|shes|ches|sses|xes)$/.test(w) ? w.slice(0, -2)
  : w.replace(/s$/, ''));
const words = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f’']/g, '').split(/[^a-z]+/).filter(Boolean).map(one);

/* What we know about an item by name: pinned as a usual, or the store it comes from */
function nameKey(t) {
  const s = words(t).join(' ') || t.trim().toLowerCase();
  let a = 0x811c9dc5, b = 0x1000193;
  for (const c of s) { const n = c.codePointAt(0); a = Math.imul(a ^ n, 0x01000193) >>> 0; b = Math.imul(b + n, 0x9e3779b1) >>> 0; }
  return 'u_' + a.toString(36) + b.toString(36);
}
// The item's own store, or the one it was last bought from. '' is any store.
const storeOf = (i) => { const id = i.st ?? S.get(nameKey(i.t))?.st ?? ''; return S.get(id)?.name && !S.get(id).del ? id : ''; };

// The item's own photos, or the ones it had the last time it was bought.
const photosOf = (i) => i.ph ?? (i.id[0] === 'i' ? S.get(nameKey(i.t))?.ph : '') ?? '';

// The emoji someone chose for an item: '' leaves it to the words, NONE means no emoji.
// Like the store and photos, it is remembered by name.
const NONE = '-';
const chosen = (i) => i.pi ?? (i.id[0] === 'i' ? S.get(nameKey(i.t))?.pi : '') ?? '';
const emojiOf = (i) => { const own = chosen(i); return own === NONE ? '' : own || (prefs.pics ? itemPic(words(i.t)) : ''); };

// Sets an item's store, and remembers it for next time.
const moveTo = (it, st) => { S.set(nameKey(it.t), { t: it.t, st }); return { st }; };
// The store with this name, made now if it is new.
function storeNamed(name) {
  const same = stores().find((x) => x.name.toLowerCase() === name.toLowerCase());
  if (same) return same.id;
  const id = S.newId('s');
  S.set(id, { name, ord: Date.now() });
  return id;
}

/* ---------- Items ---------- */
const kind = () => (openList ? 't' : 'i');
const itemsIn = (l) => S.all(l ? 't' : 'i').filter((i) => i.t && (!l || i.l === l));
const items = () => itemsIn(openList);
function sorted() {
  const list = items().filter((i) => !i.got), on = byStore();
  const place = new Map([...stores().map((x) => x.id), ''].map((k, n) => [k, n]));
  for (const i of list) i.sec = openList ? '' : storeOf(i);
  return list.sort((a, b) => (on ? place.get(a.sec) - place.get(b.sec) : 0) || a.ord - b.ord || a.id.localeCompare(b.id));
}
const got = () => items().filter((i) => i.got && (only == null || storeOf(i) === only)).sort((a, b) => b.at - a.at || a.id.localeCompare(b.id));
const topOrd = (l) => itemsIn(l).reduce((m, i) => (i.got ? m : Math.min(m, i.ord)), 1) - 1;

export const lists = () => S.all('g').filter((g) => g.name).sort((a, b) => a.ord - b.ord || a.id.localeCompare(b.id));
// Where an item is and what it looks like, for the search. Items on a list that is gone are gone too.
export function about(i) {
  const g = i.l ? S.get(i.l) : null;
  if (i.id[0] === 't' && (!g?.name || g.del)) return null;
  return { list: g ? g.name : 'Buy list', store: g ? '' : S.get(storeOf(i))?.name || '', photos: photosOf(i).split(',').filter(Boolean) };
}
// Switches to whichever list holds this item.
export function openFor(id) {
  openList = id[0] === 'g' ? id : id[0] === 't' ? S.get(id)?.l || '' : '';
}
// "Milk x2" and "2x milk" are two milks.
function amount(text) {
  const t = text.trim().slice(0, 200), m = /^(.+?)\s+[x×]\s?(\d{1,2})$/i.exec(t), n = /^(\d{1,2})\s?[x×]\s+(.+)$/i.exec(t);
  return m && +m[2] ? { t: m[1], q: +m[2] } : n && +n[1] ? { t: n[2], q: +n[1] } : { t, q: 0 };
}
// Adds to a list by name, reviving a ticked-off one. Returns what happened.
function put(l, text) {
  const { t, q } = amount(text);
  if (!t) return null;
  const same = itemsIn(l).find((i) => i.t.toLowerCase() === t.toLowerCase());
  if (same && !same.got) { if (q) S.set(same.id, { q }); return { id: same.id, already: !q && same.t }; }
  if (same) { S.set(same.id, { got: 0, ord: topOrd(l), re: (same.re || 0) + 1, u: 0, q }); return { id: same.id }; }
  const id = S.newId(l ? 't' : 'i');
  S.set(id, { t, ord: topOrd(l), got: 0, ...(q && { q }), ...(l && { l }) });
  return { id };
}

// Tapping + on a store sends what gets typed next to that store.
let target = null;
function aim(to) {
  target = to;
  const name = to == null ? '' : S.get(to)?.name || 'any store';
  $('#additem').placeholder = name ? `Add to ${name}` : openList ? 'Add something' : 'Add something to buy';
}

function addHere(text) {
  // "Milk, eggs, bread" is three things to buy.
  const parts = (openList ? [text] : text.split(',')).filter((t) => t.trim()), done = [];
  S.batch(() => {
    for (const part of parts.reverse()) {
      const r = put(openList, part);
      if (r && target != null) S.set(r.id, moveTo(S.get(r.id), target));
      if (r) done.push(r);
    }
  }, true);
  if (!done.length) return;
  buzz(5);
  if (done.length === 1 && done[0].already) toast(`${done[0].already} is already on the list`);
  light(done.map((r) => r.id), shell.render);
  setTimeout(() => reveal(done.at(-1).id), 60);
}
function reveal(id) {
  const box = $('#listscroll'), row = $(`#todo [data-key="${id}"]`);
  if (!row) return;
  const a = box.getBoundingClientRect(), b = row.getBoundingClientRect();
  if (b.top < a.top + 40 || b.bottom > a.bottom - 120) box.scrollBy({ top: b.top - a.top - a.height / 3, behavior: 'smooth' });
}

/* ---------- The usuals ---------- */
// Anything bought twice becomes a usual by itself. People can pin or drop them too.
function usuals() {
  const seen = new Map();
  for (const i of S.every('i')) {
    if (!i.t) continue;
    const k = nameKey(i.t), u = seen.get(k) || { k, t: i.t, n: 0, on: false };
    u.n += 1 + (i.re || 0);
    if (!i.del && !i.got) u.on = true;
    if (!i.del) u.t = i.t;
    seen.set(k, u);
  }
  for (const p of S.all('u')) {
    const u = seen.get(p.id) || { k: p.id, t: p.t, n: 0, on: false };
    if (p.p === 1) { u.pin = true; u.t = p.t || u.t; }
    if (p.p === 0) u.n = 0;
    seen.set(p.id, u);
  }
  return [...seen.values()].filter((u) => u.t && (u.pin || u.n >= 2)).sort((a, b) => !!b.pin - !!a.pin || b.n - a.n || a.t.localeCompare(b.t));
}
// While typing, what was bought before and fits. Otherwise the usuals that are not on the list.
function usualBar() {
  const bar = $('#usuals'), box = $('#additem'), typed = words(box.value.split(',').pop()).join(' ');
  let free = [];
  if (!openList) {
    if (typed) {
      const seen = new Map();
      for (const i of [...S.every('i'), ...S.all('u')]) if (i.t) seen.set(i.id[0] === 'u' ? i.id : nameKey(i.t), i.t);
      const have = new Set(items().filter((i) => !i.got).map((i) => nameKey(i.t)));
      free = [...seen].filter(([k, t]) => !have.has(k) && ` ${words(t).join(' ')}`.includes(` ${typed}`)).map(([k, t]) => ({ k, t })).sort((a, b) => a.t.length - b.t.length).slice(0, 6);
    } else free = usuals().filter((u) => !u.on).slice(0, 14);
  }
  bar.hidden = !!openList || (!!typed && !free.length);
  const key = JSON.stringify([!!typed, free.map((u) => [u.k, u.t])]);
  if (bar.dataset.key === key) return;
  bar.dataset.key = key;
  bar.scrollLeft = 0;
  bar.replaceChildren(...(typed ? [] : [h('button.chip.quiet', { id: 'usualbtn', onclick: editUsuals }, icon('star'), 'Usuals')]),
    ...free.map((u) => h('button.chip', { 'aria-label': `Add ${u.t}`, onpointerdown: (e) => { if (typed) e.preventDefault(); }, onclick: () => {
      const before = box.value.split(',').slice(0, -1);
      if (typed) { box.value = ''; box.dispatchEvent(new Event('input')); }
      addHere([...before, u.t].join(','));
    } }, icon('plus'), u.t)));
}
function editUsuals() {
  const box = h('div.group');
  const pin = (t, p) => S.set(nameKey(t), { t, p });
  const draw = () => {
    const all = usuals();
    box.hidden = !all.length;
    box.replaceChildren(...all.map((u) => h('div.line', null, h('span', null, u.t),
      h('button.round.small', { 'aria-label': `Remove ${u.t}`, onclick: () => { S.set(u.k, { t: u.t, p: 0 }); draw(); } }, icon('x')))));
  };
  const f = field({ placeholder: 'Milk, eggs, coffee', 'aria-label': 'Add a usual', maxLength: 80, enterkeyhint: 'done' });
  draw();
  sheet('The usuals', [
    h('p', null, 'Tap one on the buy list to add it. Things you buy often show up here by themselves.'),
    h('form', { onsubmit: (e) => {
      e.preventDefault();
      for (const t of f.input.value.split(',')) if (t.trim()) pin(t.trim(), 1);
      f.input.value = '';
      f.input.dispatchEvent(new Event('input'));
      draw();
    } }, f.wrap), box]);
}

/* ---------- Rows ---------- */
function headRow(it) {
  const name = h('span'), add = h('button', { onpointerdown: (e) => e.preventDefault(), onclick: () => { aim(it.sec); $('#additem').focus({ preventScroll: true }); } }, icon('plus'));
  const n = h('small'), row = h('div.shop', { role: 'heading', 'aria-level': '2' }, h('div', null, name, n), add);
  row.update = (next) => { it = next; name.textContent = it.head; n.textContent = String(it.n); add.setAttribute('aria-label', `Add to ${it.head}`); };
  return row;
}

function itemRow(it) {
  const text = h('span'), note = h('small'), pic = h('i.pic', { 'aria-hidden': 'true' }), many = h('b.many'), flag = h('i.urgent', { role: 'img', 'aria-label': 'Urgent' }, '!'), tick = h('button.tick', { role: 'checkbox', onclick: toggle }, h('i', null, icon('check')));
  const img = h('img', { alt: '' }), thumb = h('button.thumb', { onclick: () => (row.classList.contains('open') ? closeRow() : viewer(photosOf(S.get(it.key)).split(',')[0])) }, img);
  const name = h('button.name', { onclick: () => { if (row.classList.contains('open')) closeRow(); else if (shopping) toggle(); else open(); } }, h('div', null, text, note));
  const face = h('div.face1', null, tick, thumb, pic, name, many, flag);
  const row = h('div.row.it', null, face);
  const open = () => editItem(S.get(it.key));
  let wait;
  function toggle() {
    if (row.classList.contains('open')) return closeRow();
    if (wait) return;
    const on = !it.got, last = on && row.parentNode.querySelectorAll('.it:not(.got):not([data-leaving])').length === 1;
    buzz();
    // Let the tick land before the row moves away.
    row.classList.toggle('got', on);
    if (last) party(tick);
    wait = setTimeout(() => {
      wait = 0;
      S.set(it.key, on ? { got: 1, at: Date.now() } : { got: 0, ord: topOrd(openList) });
    }, 420);
  }
  swipeRow(row, face, () => removeWithUndo(it.key, it.t), () => true, { right: { run: toggle } });
  reorder(row, $('#listscroll'), {
    accept: (e) => !e.target.closest('.del') && !row.classList.contains('open') && !shopping,
    tap: open,
    drop: (before, after, moved) => (moved && !it.got ? dropped(it, before, after) : shell.render()),
  });
  row.update = (next) => {
    it = next;
    text.textContent = it.t;
    note.textContent = it.n || '';
    note.hidden = !it.n;
    const ph = photosOf({ ...it, id: it.key }).split(',')[0];
    thumb.hidden = !ph;
    thumb.setAttribute('aria-label', `Photo of ${it.t}`);
    if (ph) P.show(img, ph);
    pic.textContent = ph ? '' : emojiOf({ ...it, id: it.key });
    pic.hidden = !pic.textContent;
    many.textContent = it.q > 1 ? `×${it.q}` : '';
    many.hidden = !(it.q > 1);
    flag.hidden = !it.u || !!it.got;
    row.classList.toggle('rush', !flag.hidden);
    if (!wait) row.classList.toggle('got', !!it.got);
    tick.setAttribute('aria-checked', !!it.got);
    tick.setAttribute('aria-label', it.t);
    row.classList.toggle('fresh', isLit(it.key));
  };
  return row;
}

// A row dropped into another section belongs there from now on.
function dropped(it, before, after) {
  const change = {}, near = (k) => (k && !k.startsWith('h:') ? S.get(k) : null);
  let a = near(before), b = near(after);
  if (byStore()) {
    const to = before?.startsWith('h:') ? before.slice(2) : a ? storeOf(a) : after?.startsWith('h:') ? after.slice(2) : it.sec;
    if (a && storeOf(a) !== to) a = null;
    if (b && storeOf(b) !== to) b = null;
    if (to !== it.sec) Object.assign(change, moveTo(it, to));
  }
  if (a || b) change.ord = !a ? b.ord - 1 : !b ? a.ord + 1 : (a.ord + b.ord) / 2;
  if (Object.keys(change).length) S.set(it.key, change);
  else shell.render();
}

let drawn = '';
export function render() {
  const here = lists().find((g) => g.id === openList);
  if (openList && !here) openList = '';
  if (shopping && openList) shop(false);
  if (only != null && !sorted().some((i) => i.sec === only) && !got().length) only = null;
  const every = sorted(), a = only == null ? every : every.filter((i) => i.sec === only), b = got(), still = !shell.visible() || drawn !== openList;
  drawn = openList;
  const on = byStore(), rowsNow = [];
  const add = (i) => rowsNow.push({ ...i, key: i.id });
  if (on) {
    for (const x of [...stores(), { id: '', name: 'Any store' }]) {
      const some = a.filter((i) => i.sec === x.id);
      if (!some.length) continue;
      rowsNow.push({ key: `h:${x.id}`, head: x.name, n: some.length, sec: x.id });
      some.forEach(add);
    }
  } else a.forEach(add);
  rows($('#todo'), rowsNow, (it) => (it.head ? headRow(it) : itemRow(it)), still);
  rows($('#done'), prefs.got || shopping ? b.map((i) => ({ ...i, key: i.id })) : [], itemRow, still);
  $('#gothead').hidden = !b.length;
  $('#gothead').classList.toggle('on', prefs.got || shopping);
  $('#gotopen').setAttribute('aria-expanded', String(prefs.got));
  $('#gotopen b').textContent = String(b.length);
  $('#uncheck').hidden = !openList;
  const none = $('#listempty');
  none.hidden = a.length > 0;
  none.replaceChildren(icon(b.length || openList ? 'check' : 'bag'), h('strong', null, b.length ? 'All done' : openList ? 'Nothing here yet' : 'Nothing to buy'));
  none.classList.toggle('short', b.length > 0);
  if (target != null && !on) target = null;
  aim(target);
  usualBar();
  tabs();

  const all = a.length + b.length, part = `scaleX(${all ? b.length / all : 0})`;
  $('#list').style.setProperty('--lc', S.get(openList)?.x || 'var(--accent)');
  $('#liststat').hidden = !a.length;
  $('#liststat span').textContent = b.length ? `${b.length} of ${all} done` : `${a.length} left`;
  $('#liststat i b').style.transform = $('#shopbar i b').style.transform = part;
  $('#shop').hidden = !!openList;
  $('#shopleft').textContent = a.length ? `${a.length} left` : 'All done';
  $('#shopend').classList.toggle('done', !a.length);
  const pick = $('#shopstores'), choices = on || only != null ? [[null, 'All'], ...[...stores().map((x) => [x.id, x.name]), ['', 'Any store']].filter(([id]) => every.some((i) => i.sec === id) || id === only)] : [];
  pick.hidden = choices.length < 3;
  pick.replaceChildren(...choices.map(([id, name]) => h('button.chip', { 'aria-pressed': String(id === only), onclick: () => { only = id; buzz(5); render(); } }, name)));
  $('#listtip').hidden = !prefs.tip || shopping || a.length < 2;
}

/* ---------- Shopping mode ---------- */
let awake = null;
async function stayAwake() {
  try { awake = await navigator.wakeLock?.request('screen'); if (!shopping) awake?.release(); } catch { /* the screen dims as usual */ }
}
document.addEventListener('visibilitychange', () => { if (shopping && document.visibilityState === 'visible') stayAwake(); });
function shop(on) {
  if (on === shopping) return;
  shopping = on;
  only = null;
  $('#additem').blur();
  document.body.classList.toggle('shopping', on);
  $('nav').inert = on;
  $('#listscroll').scrollTop = 0;
  buzz(12);
  if (on) stayAwake();
  else { awake?.release?.(); awake = null; }
  shell.render();
  animate($('#list'), [{ opacity: 0, transform: on ? 'translateY(24px)' : 'translateY(-14px)' }, { opacity: 1, transform: 'none' }], 460);
  const n = got().length;
  if (!on && n) toast(`Got ${count(n, 'item')}`, 'Clear them', clearGot);
}
function clearGot() {
  const ids = got().map((i) => i.id);
  S.batch(() => ids.forEach(S.remove));
  toast(`Cleared ${count(ids.length, 'item')}`, 'Undo', () => S.batch(() => ids.forEach(S.restore)));
}

export function editItem(it, back) {
  if (!it) return;
  const f = field({ value: it.t, 'aria-label': 'Item', maxLength: 200, enterkeyhint: 'done' });
  const buyable = it.id[0] === 'i', store = buyable && storeLine(it);
  const was = buyable && usuals().some((u) => u.k === nameKey(it.t));
  const usual = h('input.switch', { type: 'checkbox', role: 'switch', checked: was, 'aria-label': 'In your usuals', onchange: () => buzz(5) });
  const urgent = h('input.switch', { type: 'checkbox', role: 'switch', checked: !!it.u, 'aria-label': 'Urgent', onchange: () => buzz(5) });
  const note = field({ placeholder: 'Add a note', 'aria-label': 'Note', value: it.n || '', maxLength: 200, enterkeyhint: 'done' });
  let q = Math.max(1, it.q || 1);
  const n = h('b', { 'aria-live': 'polite' }, String(q)), by = (d) => { const to = Math.max(1, Math.min(99, q + d)); if (to === q) return; q = to; n.textContent = String(q); less.disabled = q === 1; buzz(5); animate(n, [{ transform: `translateY(${d * 9}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], 220); };
  const less = h('button.round', { 'aria-label': 'One fewer', disabled: q === 1, onclick: () => by(-1) }, icon('minus'));
  const had = photosOf(it), shots = P.strip(had, { view: viewer, label: 'Add a photo', changed: () => { save.disabled = shots.busy(); } });
  const save = h('button.main', { type: 'submit', form: 'itemform' }, 'Save');
  const emoji = emojiChoice(it, f.input);
  let home = it.l || '';
  const places = [{ id: '', name: 'Buy list' }, ...lists()], where = h('span.val', null, places.find((g) => g.id === home)?.name);
  const homes = h('div.pickshop', { hidden: true }, h('div.chips', { role: 'group', 'aria-label': 'List' }, places.map((g) => h('button.chip', { 'aria-pressed': String(g.id === home), onclick: (e) => {
    home = g.id;
    where.textContent = g.name;
    for (const c of e.currentTarget.parentNode.children) c.setAttribute('aria-pressed', String(c === e.currentTarget));
    buzz(5);
  } }, g.name))));
  sheet('Edit item', h('form.stack', { id: 'itemform', onsubmit: (e) => {
    e.preventDefault();
    const t = f.input.value.trim();
    if (shots.busy()) return;
    closeSheet();
    if (!t) return;
    const change = { t, u: urgent.checked ? 1 : 0, q: q > 1 ? q : 0, n: note.input.value.trim() };
    if (shots.value() !== had || had) change.ph = shots.value();
    if (change.ph) P.share();
    if (emoji.changed()) change.pi = emoji.value();
    if (home !== (it.l || '')) return relocate(it, change, home);
    if (store?.changed()) Object.assign(change, moveTo({ t }, store.value()));
    S.set(it.id, change);
    // Remembered by name, so it is there the next time too.
    if (buyable && shots.value() !== had) S.set(nameKey(t), { t, ph: shots.value() });
    if (buyable && emoji.changed()) S.set(nameKey(t), { t, pi: emoji.value() });
    if (buyable && usual.checked !== was) S.set(nameKey(t), { t, p: usual.checked ? 1 : 0 });
  } }, h('div.named', null, emoji.face, f.wrap), emoji.more, shots.row,
  h('div.group', null, h('div.line.howmany', null, h('span', null, 'How many'), less, n, h('button.round', { 'aria-label': 'One more', onclick: () => by(1) }, icon('plus'))),
    h('label.line', null, h('i.urgent', { 'aria-hidden': 'true' }, '!'), h('span', null, 'Urgent'), urgent),
    buyable && h('label.line.usual', null, icon('star'), h('span', null, was ? 'In your usuals' : 'Add to usuals'), usual), store && store.line, store && store.more,
    places.length > 1 && unfold('list', 'List', where, homes), places.length > 1 && homes),
  note.wrap),
  { foot: [h('button.plain.soft.warn', { onclick: () => { closeSheet(); removeWithUndo(it.id, it.t); } }, 'Delete'), save], back });
}
// The emoji beside the name. Tapping it opens the choices: automatic, none, or any emoji.
function emojiChoice(it, name) {
  const had = chosen(it), auto = () => itemPic(words(name.value));
  let now = had;
  const face = h('button.emoji', { 'aria-expanded': 'false', onclick: () => {
    const open = more.hidden;
    more.hidden = !open;
    face.setAttribute('aria-expanded', String(open));
    buzz(5);
    if (open) { name.blur(); animate(more, [{ opacity: 0, transform: 'translateY(-6px)' }, { opacity: 1, transform: 'none' }], 280); }
  } });
  const byWord = h('button.chip', { onclick: () => pick('') }), none = h('button.chip', { onclick: () => pick(NONE) }, 'No emoji');
  const find = field({ placeholder: 'Search, or type any emoji', 'aria-label': 'Find an emoji', maxLength: 40, enterkeyhint: 'done', autocapitalize: 'off' });
  const grid = h('div.picks', { role: 'group', 'aria-label': 'Emojis' });
  const more = h('div.pickshop.emojis', { hidden: true }, h('div.chips', null, byWord, none), find.wrap, grid);
  const show = () => {
    const seen = now === NONE ? '' : now || auto();
    face.replaceChildren(seen || icon('smile'));
    face.classList.toggle('none', !seen);
    face.setAttribute('aria-label', seen ? `Emoji ${seen}. Change or remove` : 'Add an emoji');
    byWord.replaceChildren(auto() ? `Automatic ${auto()}` : 'Automatic');
    byWord.setAttribute('aria-pressed', String(!now));
    none.setAttribute('aria-pressed', String(now === NONE));
    for (const b of grid.children) b.setAttribute('aria-pressed', String(b.textContent === now));
  };
  const fill = () => { grid.replaceChildren(...pictures(find.input.value).map((p) => h('button', { onclick: () => pick(p) }, p))); grid.scrollTop = 0; show(); };
  function pick(p) {
    now = p;
    buzz(5);
    show();
    animate(face, [{ transform: 'scale(.75)' }, { transform: 'none' }], 360);
  }
  find.input.addEventListener('input', () => {
    const typed = typedEmoji(find.input.value);
    if (typed) { find.input.value = ''; find.input.dispatchEvent(new Event('input')); find.input.blur(); pick(typed); } else fill();
  });
  find.input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); find.input.blur(); } });
  name.addEventListener('input', show);
  fill();
  return { face, more, value: () => now, changed: () => now !== had };
}
// Items on the buy list and on other lists are different records, so moving makes a new one.
function relocate(it, change, l) {
  const id = S.newId(l ? 't' : 'i');
  S.batch(() => { S.set(id, { ...change, ord: topOrd(l), got: it.got || 0, at: it.at || 0, ...(l && { l }) }); S.remove(it.id); });
  toast(`Moved to ${l ? S.get(l).name : 'Buy list'}`, 'Undo', () => S.batch(() => { S.remove(id); S.restore(it.id); }));
}
// A line that opens the choices under it.
function unfold(pic, name, val, more) {
  const line = h('button.line', { 'aria-expanded': 'false', onclick: () => {
    const open = more.hidden;
    more.hidden = !open;
    line.setAttribute('aria-expanded', String(open));
    if (open) animate(more, [{ opacity: 0, transform: 'translateY(-6px)' }, { opacity: 1, transform: 'none' }], 280);
  } }, icon(pic), h('span', null, name), val, icon('next'));
  return line;
}

// One quiet line in the item sheet. The choices only open when it is tapped.
function storeLine(it) {
  let to = storeOf(it), typed = '';
  const was = to, val = h('span.val');
  const f = field({ placeholder: stores().length ? 'Or type a new store' : 'Type a store', 'aria-label': 'Store', maxLength: 40, enterkeyhint: 'done', autocapitalize: 'words' });
  const chips = h('div.chips', { role: 'group', 'aria-label': 'Store' }, stores().map((x) => h('button.chip', { 'data-id': x.id, onclick: () => {
    to = to === x.id && !typed ? '' : x.id; // a second tap takes it off again
    typed = '';
    f.input.value = '';
    f.wrap.classList.remove('has');
    buzz(5);
    show();
  } }, x.name)));
  const more = h('div.pickshop', { hidden: true }, stores().length > 0 && chips, f.wrap,
    stores().length > 0 && h('button.edstores', { onclick: () => editStores(() => editItem(S.get(it.id))) }, 'Rename or remove stores'));
  const line = unfold('shop', 'Store', val, more);
  const show = () => {
    val.textContent = typed || (to ? S.get(to).name : 'None');
    for (const c of chips.children) c.setAttribute('aria-pressed', String(!typed && c.dataset.id === to));
  };
  f.input.addEventListener('input', () => { typed = f.input.value.trim(); show(); });
  show();
  return { line, more, changed: () => !!typed || to !== was, value: () => (typed ? storeNamed(typed) : to) };
}

/* ---------- The lists along the top ---------- */
const picOf = (g) => (g.id ? g.e || listPic(words(g.name)) : '🛒');
function tabs() {
  const bar = $('#lists'), left = (id) => itemsIn(id).filter((i) => !i.got).length || '';
  const all = [{ id: '', name: 'Buy list' }, ...lists()].map((g) => [g.id, g.name, left(g.id), g.id === openList, picOf(g), g.x || '']);
  const key = JSON.stringify(all);
  if (bar.dataset.key === key) return;
  const moved = bar.dataset.open !== openList;
  bar.dataset.key = key;
  bar.dataset.open = openList;
  bar.replaceChildren(...all.map(([id, name, n, on, pic, x]) => h(`button.chip${x ? '.tinted' : ''}`, {
    '--c': x || 'var(--accent)', 'aria-current': on ? 'true' : null, 'aria-label': on && id ? `${name}. Rename or delete` : name,
    onclick: () => (on ? id && editList(id) : choose(id)),
  }, h('i.pic', { 'aria-hidden': 'true' }, pic), h('span.cut', null, name), n && h('b', null, String(n)), on && id && icon('pen'))));
  $('.newlist').replaceChildren(icon('plus'), all.length > 2 ? 'New' : 'New list');
  const now = $('[aria-current]', bar);
  if (moved && now) bar.scrollTo({ left: now.offsetLeft - 60, behavior: shell.visible() ? 'smooth' : 'auto' });
}
function choose(id) {
  if (id === openList) return;
  const order = ['', ...lists().map((g) => g.id)], way = order.indexOf(id) > order.indexOf(openList) ? 1 : -1;
  openList = id;
  $('#listscroll').scrollTop = 0;
  buzz(5);
  shell.render();
  animate($('#listscroll'), [{ opacity: 0, transform: `translateX(${way * 36}px)` }, { opacity: 1, transform: 'none' }], 380);
}
// Every list at a glance.
export function overview() {
  const all = [{ id: '', name: 'Buy list' }, ...lists()];
  const pics = h('input.switch', { type: 'checkbox', role: 'switch', checked: prefs.pics, 'aria-label': 'Emojis beside items', onchange: () => { prefer({ pics: pics.checked }); buzz(5); render(); } });
  sheet('Your lists', [
    h('div.shelf', null, all.map((g) => {
      const some = itemsIn(g.id), left = some.filter((i) => !i.got).length;
      return h('button', { '--c': g.x || 'var(--accent)', 'aria-current': g.id === openList ? 'true' : null, onclick: () => { closeSheet(); choose(g.id); } },
        h('i.pic', { 'aria-hidden': 'true' }, picOf(g)), h('strong', null, g.name), h('small', null, left ? `${left} left` : some.length ? 'All done' : 'Empty'),
        h('u', null, h('b', { style: `transform:scaleX(${some.length ? 1 - left / some.length : 0})` })));
    }), h('button.add', { onclick: () => newList(overview) }, icon('plus'), h('strong', null, 'New list'))),
    h('div.group', null, h('label.line', null, h('span', null, 'Emojis beside items'), pics)),
  ]);
}
// The picture and color of a list, shown together so the choice is easy to see.
function dress(g, name) {
  let e = g.e || '', x = g.x || '';
  const face = h('div.listface'), show = () => {
    face.textContent = e || listPic(words(name.value));
    face.style.setProperty('--c', x || 'var(--accent)');
    for (const b of pics.children) b.setAttribute('aria-checked', String(b.textContent === face.textContent));
    for (const b of dots.children) b.setAttribute('aria-checked', String(b.dataset.x === x));
  };
  const pics = h('div.picks', { role: 'radiogroup', 'aria-label': 'Picture' }, PICKS.map((p) => h('button', { role: 'radio', onclick: () => { e = p; buzz(5); show(); animate(face, [{ transform: 'scale(.8)' }, { transform: 'none' }], 360); } }, p)));
  const dots = h('div.strip.wells', { role: 'radiogroup', 'aria-label': 'Color' }, ['', ...PALETTE].map((p) => h('button.dot', { role: 'radio', '--c': p || 'var(--accent)', 'data-x': p, 'aria-label': p ? `Color ${p}` : 'The theme’s color', onclick: () => { x = p; buzz(5); show(); } })));
  for (const [i, b] of [...dots.children].entries()) b.dataset.x = ['', ...PALETTE][i];
  name.addEventListener('input', show);
  show();
  return { face, pics, dots, value: () => ({ e: e || listPic(words(name.value)), x }) };
}
function newList(back) {
  const f = field({ placeholder: 'What is it for?', 'aria-label': 'New list', maxLength: 40, enterkeyhint: 'done', autocapitalize: 'sentences' });
  const look = dress({}, f.input);
  const make = (name, more) => {
    if (!name) return f.input.focus();
    const id = S.newId('g');
    closeSheet();
    S.set(id, { name, ord: Date.now(), ...more });
    choose(id);
  };
  const ideas = ['Packing', 'Gift ideas', 'House', 'Movies to watch', 'Places to go'].filter((n) => !lists().some((g) => g.name === n));
  sheet('New list', h('form.stack', { id: 'listform', onsubmit: (e) => { e.preventDefault(); make(f.input.value.trim(), look.value()); } }, look.face, f.wrap,
    ideas.length > 0 && h('div.chips', null, ideas.map((n) => h('button.chip', { onclick: () => make(n, { e: listPic(words(n)), x: look.value().x }) }, h('i.pic', { 'aria-hidden': 'true' }, listPic(words(n))), n))),
    look.dots, look.pics),
  { back, foot: h('button.main', { type: 'submit', form: 'listform' }, 'Make the list') });
}
function editList(id) {
  const g = S.get(id);
  const f = field({ value: g.name, 'aria-label': 'List', maxLength: 40, enterkeyhint: 'done' }), look = dress(g, f.input);
  sheet('Edit list', h('form.stack', { id: 'listform', onsubmit: (e) => {
    e.preventDefault();
    if (f.input.value.trim()) S.set(id, { name: f.input.value.trim(), ...look.value() });
    closeSheet();
  } }, look.face, f.wrap, look.dots, look.pics),
  { foot: [h('button.plain.soft.warn', { onclick: () => { closeSheet(); if (openList === id) openList = ''; removeWithUndo(id, g.name); } }, 'Delete list'), h('button.main', { type: 'submit', form: 'listform' }, 'Save')] });
}

/* ---------- Stores ---------- */
function editStores(back) {
  const box = h('div.group');
  const draw = () => {
    const list = stores();
    if (!list.length) return back();
    box.replaceChildren(...list.map((x) => {
      const f = field({ value: x.name, 'aria-label': 'Store', maxLength: 40, enterkeyhint: 'done' }, '.line.label');
      $('.x', f.wrap).replaceWith(h('button.round.small', { 'aria-label': `Remove ${x.name}`, onclick: () => { S.remove(x.id); draw(); } }, icon('x')));
      f.input.addEventListener('change', () => { if (f.input.value.trim()) S.set(x.id, { name: f.input.value.trim() }); else f.input.value = x.name; });
      f.input.addEventListener('keydown', (e) => { if (e.key === 'Enter') f.input.blur(); });
      return f.wrap;
    }));
  };
  sheet('Your stores', [h('p', null, 'Removing a store keeps its items on the list.'), box, h('button.main', { onclick: closeSheet }, 'Done')], { back });
  draw();
}

export function setup(hooks) {
  shell = hooks;
  const box = $('#additem'), form = $('#add');
  const showX = clearable(form, box);
  $('.go', form).addEventListener('pointerdown', (e) => e.preventDefault());
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!box.value.trim()) return box.blur();
    addHere(box.value);
    box.value = '';
    showX();
  });
  $('#listscroll').addEventListener('pointerdown', (e) => { if (!e.target.closest('.shop button')) box.blur(); });
  box.addEventListener('blur', () => { if (!box.value) aim(null); });
  box.addEventListener('input', usualBar);
  $('#clear').addEventListener('click', clearGot);
  $('.newlist').addEventListener('click', () => newList());
  $('#gotopen').append(icon('next'));
  $('#gotopen').addEventListener('click', () => { prefer({ got: !prefs.got }); buzz(5); render(); });
  $('#uncheck').addEventListener('click', () => {
    const ids = got().map((i) => i.id);
    S.batch(() => ids.forEach((id) => S.set(id, { got: 0 })));
    toast('Ready to use again', 'Undo', () => S.batch(() => ids.forEach((id) => S.set(id, { got: 1 }))));
  });
  $('#shop').append(icon('bag'), 'Shop');
  $('#shop').addEventListener('click', () => shop(true));
  $('#shopend').addEventListener('click', () => shop(false));
  $('#listtip').append(h('span', null, 'Swipe right to check off. Hold to move.'), h('button.round.small', { 'aria-label': 'Got it', onclick: () => { prefer({ tip: false }); render(); } }, icon('x')));
}
