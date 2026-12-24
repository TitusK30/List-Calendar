// The buy list with its usuals, and any extra lists. The buy list is one plain list
// unless someone turns on sections for their own stores.
// Buy list items are 'i' records. Items on other lists are 't' records with `l` set.
import * as S from './store.js';
import { $, h, icon, field, clearable, toast, sheet, closeSheet, swipeRow, closeRow, hold, rows, reorder, animate, buzz } from './ui.js';
import { count, removeWithUndo, isLit, light } from './common.js';

let openList = ''; // '' is the buy list
let shell = { visible: () => false, header() {}, render() {} };

const byStore = () => !openList && S.get('p_list')?.grp === 'store' && stores().length > 0;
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
const got = () => items().filter((i) => i.got).sort((a, b) => b.at - a.at || a.id.localeCompare(b.id));
const topOrd = (l) => itemsIn(l).reduce((m, i) => (i.got ? m : Math.min(m, i.ord)), 1) - 1;

export const lists = () => S.all('g').filter((g) => g.name).sort((a, b) => a.ord - b.ord || a.id.localeCompare(b.id));
// Switches to whichever list holds this item.
export function openFor(id) {
  openList = id[0] === 'g' ? id : id[0] === 't' ? S.get(id)?.l || '' : '';
}
// Adds to the buy list by name, reviving a ticked-off one. Returns what happened.
function put(l, text) {
  const t = text.trim().slice(0, 200);
  if (!t) return null;
  const same = itemsIn(l).find((i) => i.t.toLowerCase() === t.toLowerCase());
  if (same && !same.got) return { id: same.id, already: same.t };
  if (same) { S.set(same.id, { got: 0, ord: topOrd(l), re: (same.re || 0) + 1, u: 0 }); return { id: same.id }; }
  const id = S.newId(l ? 't' : 'i');
  S.set(id, { t, ord: topOrd(l), got: 0, ...(l && { l }) });
  return { id };
}
export function buy(names) {
  let n = 0;
  S.batch(() => { for (const t of names) { const r = put('', t); if (r && !r.already) n++; } });
  return n;
}

// Tapping + on a store sends what gets typed next to that store.
let target = null;
function aim(to) {
  target = to;
  const name = to == null ? '' : S.get(to)?.name || 'any store';
  $('#additem').placeholder = name ? `Add to ${name}` : openList ? 'Add something' : 'Add something to buy';
}

function addHere(text) {
  let r;
  S.batch(() => {
    r = put(openList, text);
    if (r && target != null && byStore()) S.set(r.id, moveTo(S.get(r.id), target));
  }, true);
  if (!r) return;
  buzz(5);
  if (r.already) toast(`${r.already} is already on the list`);
  light([r.id], shell.render);
  setTimeout(() => reveal(r.id), 60);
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
function usualBar() {
  const bar = $('#usuals'), free = openList ? [] : usuals().filter((u) => !u.on).slice(0, 14);
  bar.hidden = !free.length;
  const key = JSON.stringify(free.map((u) => [u.k, u.t]));
  if (bar.dataset.key === key) return;
  bar.dataset.key = key;
  bar.replaceChildren(...free.map((u) => h('button.chip', { 'aria-label': `Add ${u.t}`, onclick: () => addHere(u.t) }, icon('plus'), u.t)));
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
  const row = h('div.shop', { role: 'heading', 'aria-level': '2' }, name, add);
  row.update = (n) => { it = n; name.textContent = n.head; add.setAttribute('aria-label', `Add to ${n.head}`); };
  return row;
}

function itemRow(it) {
  const text = h('span'), from = h('small.from1'), flag = h('i.urgent', { role: 'img', 'aria-label': 'Urgent' }, '!'), tick = h('button.tick', { role: 'checkbox', onclick: toggle }, h('i', null, icon('check')));
  const name = h('button.name', { onclick: () => { if (row.classList.contains('open')) closeRow(); else editItem(S.get(it.key)); } }, text);
  const grip = h('div.grip', { 'aria-hidden': 'true' }, icon('grip'));
  const face = h('div.face1', null, tick, name, from, flag, grip);
  const row = h('div.row.it', null, face);
  let wait;
  function toggle() {
    if (row.classList.contains('open')) return closeRow();
    if (wait) return;
    const on = !it.got;
    buzz();
    // Let the tick land before the row moves away.
    row.classList.toggle('got', on);
    wait = setTimeout(() => {
      wait = 0;
      S.set(it.key, on ? { got: 1, at: Date.now() } : { got: 0, ord: topOrd(openList) });
    }, 380);
  }
  swipeRow(row, face, () => removeWithUndo(it.key, it.t));
  hold(row, () => editItem(S.get(it.key)), (e) => !e.target.closest('.grip, .del') && !row.classList.contains('open'));
  reorder(row, grip, $('#listscroll'), (before, after, moved) => (moved ? dropped(it, before, after) : shell.render()));
  row.update = (next) => {
    it = next;
    text.textContent = it.t;
    from.textContent = it.store || '';
    from.hidden = !it.store;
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
  const a = sorted(), b = got(), still = !shell.visible() || drawn !== openList;
  drawn = openList;
  const on = byStore(), rowsNow = [];
  const add = (i) => rowsNow.push({ ...i, key: i.id, store: !on && i.sec ? S.get(i.sec).name : '' });
  if (on) {
    // Every store shows, even an empty one, so there is always somewhere to drop things.
    for (const x of [...stores(), { id: '', name: 'Any store' }]) {
      const here = a.filter((i) => i.sec === x.id);
      if (!x.id && !here.length) continue;
      rowsNow.push({ key: `h:${x.id}`, head: x.name, sec: x.id });
      here.forEach(add);
    }
  } else a.forEach(add);
  rows($('#todo'), rowsNow, (it) => (it.head ? headRow(it) : itemRow(it)), still);
  rows($('#done'), b.map((i) => ({ ...i, key: i.id })), itemRow, still);
  $('#gothead').hidden = !b.length;
  const none = $('#listempty');
  none.hidden = a.length > 0 || on;
  none.replaceChildren(icon(b.length || openList ? 'check' : 'bag'), h('strong', null, b.length ? 'All done' : openList ? 'Nothing here yet' : 'Nothing to buy'));
  if (target != null && !on) target = null;
  aim(target);
  usualBar();
  tabs();
  $('#listbar').hidden = !!openList;
  $('#bystore').checked = on;
  $('#shops').hidden = !on;
}

function editItem(it) {
  if (!it) return;
  const f = field({ value: it.t, 'aria-label': 'Item', maxLength: 200, enterkeyhint: 'done' });
  const buyable = it.id[0] === 'i', store = buyable && storeLine(it);
  const was = buyable && usuals().some((u) => u.k === nameKey(it.t));
  const usual = h('input.switch', { type: 'checkbox', role: 'switch', checked: was, 'aria-label': 'In your usuals', onchange: () => buzz(5) });
  const urgent = h('input.switch', { type: 'checkbox', role: 'switch', checked: !!it.u, 'aria-label': 'Urgent', onchange: () => buzz(5) });
  sheet('Edit item', h('form.stack', { onsubmit: (e) => {
    e.preventDefault();
    const t = f.input.value.trim();
    closeSheet();
    if (!t) return;
    const change = { t, u: urgent.checked ? 1 : 0 };
    if (store?.changed()) Object.assign(change, moveTo({ t }, store.value()));
    S.set(it.id, change);
    if (buyable && usual.checked !== was) S.set(nameKey(t), { t, p: usual.checked ? 1 : 0 });
  } }, f.wrap,
  h('div.group', null, h('label.line', null, h('i.urgent', { 'aria-hidden': 'true' }, '!'), h('span', null, 'Urgent'), urgent),
    buyable && h('label.line.usual', null, icon('star'), h('span', null, was ? 'In your usuals' : 'Add to usuals'), usual), store && store.line, store && store.more),
  h('button.main', { type: 'submit' }, 'Save'),
  h('button.plain.warn', { onclick: () => { closeSheet(); removeWithUndo(it.id, it.t); } }, 'Delete')));
}

// One quiet line in the item sheet. The choices only open when it is tapped.
function storeLine(it) {
  let to = storeOf(it), typed = '';
  const was = to, val = h('span.val');
  const line = h('button.line', { 'aria-expanded': 'false', onclick: () => {
    const open = more.hidden;
    more.hidden = !open;
    line.setAttribute('aria-expanded', String(open));
    if (open) animate(more, [{ opacity: 0, transform: 'translateY(-6px)' }, { opacity: 1, transform: 'none' }], 280);
  } }, icon('shop'), h('span', null, 'Store'), val, icon('next'));
  const f = field({ placeholder: stores().length ? 'Or type a new store' : 'Type a store', 'aria-label': 'Store', maxLength: 40, enterkeyhint: 'done', autocapitalize: 'words' });
  const chips = h('div.chips', { role: 'group', 'aria-label': 'Store' }, stores().map((x) => h('button.chip', { 'data-id': x.id, onclick: () => {
    to = to === x.id && !typed ? '' : x.id; // a second tap takes it off again
    typed = '';
    f.input.value = '';
    f.wrap.classList.remove('has');
    buzz(5);
    show();
  } }, x.name)));
  const more = h('div.pickshop', { hidden: true }, stores().length > 0 && chips, f.wrap);
  const show = () => {
    val.textContent = typed || (to ? S.get(to).name : 'None');
    for (const c of chips.children) c.setAttribute('aria-pressed', String(!typed && c.dataset.id === to));
  };
  f.input.addEventListener('input', () => { typed = f.input.value.trim(); show(); });
  show();
  return { line, more, changed: () => !!typed || to !== was, value: () => (typed ? storeNamed(typed) : to) };
}

/* ---------- The lists along the top ---------- */
function tabs() {
  const bar = $('#lists'), left = (id) => itemsIn(id).filter((i) => !i.got).length || '';
  if (openList && !lists().some((g) => g.id === openList)) openList = '';
  const all = [{ id: '', name: 'Buy list' }, ...lists()].map((g) => [g.id, g.name, left(g.id), g.id === openList]);
  const key = JSON.stringify(all);
  if (bar.dataset.key === key) return;
  const moved = bar.dataset.open !== openList;
  bar.dataset.key = key;
  bar.dataset.open = openList;
  bar.replaceChildren(...all.map(([id, name, n, on]) => h('button.chip', {
    'aria-current': on ? 'true' : null, 'aria-label': on && id ? `${name}. Rename or delete` : name,
    onclick: () => (on ? id && editList(id) : choose(id)),
  }, h('span.cut', null, name), n && h('b', null, String(n)), on && id && icon('pen'))),
  h('button.chip.newlist', { onclick: newList }, icon('plus'), 'New list'));
  const now = $('[aria-current]', bar);
  if (moved && now) bar.scrollLeft = now.offsetLeft - 60;
}
function choose(id) {
  if (id === openList) return;
  openList = id;
  $('#listscroll').scrollTop = 0;
  shell.render();
  animate($('#listscroll'), [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], 380);
}
function newList() {
  const f = field({ placeholder: 'What is it for?', 'aria-label': 'New list', maxLength: 40, enterkeyhint: 'done', autocapitalize: 'sentences' });
  const make = (name) => {
    if (!name) return;
    const id = S.newId('g');
    closeSheet();
    S.set(id, { name, ord: Date.now() });
    choose(id);
  };
  const ideas = ['To do', 'Packing', 'Gift ideas'].filter((n) => !lists().some((g) => g.name === n));
  sheet('New list', h('form.stack', { onsubmit: (e) => { e.preventDefault(); make(f.input.value.trim()); } }, f.wrap,
    h('button.main', { type: 'submit' }, 'Make the list'),
    ideas.length > 0 && h('div.chips', null, ideas.map((n) => h('button.chip', { onclick: () => make(n) }, icon('plus'), n)))));
}
function editList(id) {
  const g = S.get(id);
  const f = field({ value: g.name, 'aria-label': 'List', maxLength: 40, enterkeyhint: 'done' });
  sheet('Edit list', h('form.stack', { onsubmit: (e) => {
    e.preventDefault();
    if (f.input.value.trim()) S.set(id, { name: f.input.value.trim() });
    closeSheet();
  } }, f.wrap, h('button.main', { type: 'submit' }, 'Save'),
  h('button.plain.warn', { onclick: () => { closeSheet(); if (openList === id) openList = ''; removeWithUndo(id, g.name); } }, 'Delete list')));
}

/* ---------- Stores ---------- */
function editStores() {
  const box = h('div.group');
  const add = field({ placeholder: 'Costco', 'aria-label': 'Add a store', maxLength: 40, enterkeyhint: 'done', autocapitalize: 'words' });
  const draw = () => {
    const list = stores();
    box.hidden = !list.length;
    box.replaceChildren(...list.map((x) => {
      const f = field({ value: x.name, 'aria-label': 'Store', maxLength: 40, enterkeyhint: 'done' }, '.line.label');
      $('.x', f.wrap).replaceWith(h('button.round.small', { 'aria-label': `Remove ${x.name}`, onclick: () => { S.remove(x.id); draw(); } }, icon('x')));
      f.input.addEventListener('change', () => { if (f.input.value.trim()) S.set(x.id, { name: f.input.value.trim() }); else f.input.value = x.name; });
      f.input.addEventListener('keydown', (e) => { if (e.key === 'Enter') f.input.blur(); });
      return f.wrap;
    }));
  };
  const take = () => {
    const name = add.input.value.trim();
    if (!name) return;
    storeNamed(name);
    S.set('p_list', { grp: 'store' });
    add.input.value = '';
    add.wrap.classList.remove('has');
    draw();
  };
  draw();
  sheet('Your stores', [
    h('p', null, 'Each store gets its own section. Drag things into it, or hold an item to pick its store.'),
    h('form', { onsubmit: (e) => { e.preventDefault(); take(); } }, h('div.addrow', null, add.wrap, h('button.go3', { type: 'submit', 'aria-label': 'Add store', onpointerdown: (e) => e.preventDefault() }, icon('plus')))),
    box,
    h('button.main', { onclick: () => { take(); closeSheet(); } }, 'Done'),
  ]);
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
  $('#usualbtn').append(icon('star'), 'Usuals');
  $('#usualbtn').addEventListener('click', editUsuals);
  $('#storelabel').prepend(icon('shop'));
  $('#bystore').addEventListener('change', (e) => {
    buzz(5);
    if (e.target.checked && !stores().length) { e.target.checked = false; return editStores(); }
    S.set('p_list', { grp: e.target.checked ? 'store' : '' });
  });
  $('#shops').append(icon('shop'), 'Add or edit stores');
  $('#shops').addEventListener('click', editStores);
  $('#clear').addEventListener('click', () => {
    const ids = got().map((i) => i.id);
    S.batch(() => ids.forEach(S.remove));
    toast(`Cleared ${count(ids.length, 'item')}`, 'Undo', () => S.batch(() => ids.forEach(S.restore)));
  });
}
