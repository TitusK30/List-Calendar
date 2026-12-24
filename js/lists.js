// The buy list with its usuals and aisles, and any extra lists.
// Buy list items are 'i' records. Items on other lists are 't' records with `l` set.
import * as S from './store.js';
import { AISLES, guess, words } from './aisles.js';
import { $, h, icon, field, clearable, toast, sheet, closeSheet, swipeRow, closeRow, rows, reorder, animate, buzz } from './ui.js';
import { count, removeWithUndo, isLit, light } from './common.js';

let openList = ''; // '' is the buy list
let shell = { visible: () => false, header() {}, render() {} };

const aisleName = (a) => AISLES.find(([k]) => k === a)?.[1];
const rank = (a) => AISLES.findIndex(([k]) => k === a);
const byAisle = () => S.get('p_list')?.aisles !== 0;

/* What we know about an item by name: pinned as a usual, or moved to another aisle */
function nameKey(t) {
  const s = words(t).join(' ') || t.trim().toLowerCase();
  let a = 0x811c9dc5, b = 0x1000193;
  for (const c of s) { const n = c.codePointAt(0); a = Math.imul(a ^ n, 0x01000193) >>> 0; b = Math.imul(b + n, 0x9e3779b1) >>> 0; }
  return 'u_' + a.toString(36) + b.toString(36);
}
const aisleOf = (i) => [i.a, S.get(nameKey(i.t))?.a, guess(i.t)].find((a) => a && rank(a) >= 0);

/* ---------- Items ---------- */
const kind = () => (openList ? 't' : 'i');
const itemsIn = (l) => S.all(l ? 't' : 'i').filter((i) => i.t && (!l || i.l === l));
const items = () => itemsIn(openList);
function sorted(l = openList) {
  const list = itemsIn(l).filter((i) => !i.got);
  const aisles = !l && byAisle();
  for (const i of list) i.aisle = aisles ? aisleOf(i) : '';
  return list.sort((a, b) => (aisles ? rank(a.aisle) - rank(b.aisle) : 0) || a.ord - b.ord || a.id.localeCompare(b.id));
}
const got = () => items().filter((i) => i.got).sort((a, b) => b.at - a.at || a.id.localeCompare(b.id));
const topOrd = (l) => itemsIn(l).reduce((m, i) => (i.got ? m : Math.min(m, i.ord)), 1) - 1;

export const lists = () => S.all('g').filter((g) => g.name).sort((a, b) => a.ord - b.ord || a.id.localeCompare(b.id));
// Switches to whichever list holds this item.
export function openFor(id) {
  openList = id[0] === 'g' ? id : id[0] === 't' ? S.get(id)?.l || '' : '';
}
export function title() {
  if (openList && !lists().some((g) => g.id === openList)) openList = '';
  return openList ? S.get(openList).name : 'Buy list';
}

// Adds to the buy list by name, reviving a ticked-off one. Returns what happened.
function put(l, text) {
  const t = text.trim().slice(0, 200);
  if (!t) return null;
  const same = itemsIn(l).find((i) => i.t.toLowerCase() === t.toLowerCase());
  if (same && !same.got) return { id: same.id, already: same.t };
  if (same) { S.set(same.id, { got: 0, ord: topOrd(l), re: (same.re || 0) + 1 }); return { id: same.id }; }
  const id = S.newId(l ? 't' : 'i');
  S.set(id, { t, ord: topOrd(l), got: 0, ...(l && { l }) });
  return { id };
}
export function buy(names) {
  let n = 0;
  S.batch(() => { for (const t of names) { const r = put('', t); if (r && !r.already) n++; } });
  return n;
}

function addHere(text) {
  let r;
  S.batch(() => { r = put(openList, text); }, true);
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
  const bar = $('#usuals');
  bar.hidden = !!openList;
  if (openList) return;
  const all = usuals(), free = all.filter((u) => !u.on).slice(0, 14);
  const key = JSON.stringify([all.length > 0, free.map((u) => [u.k, u.t])]);
  if (bar.dataset.key === key) return;
  bar.dataset.key = key;
  bar.replaceChildren(
    ...free.map((u) => h('button.chip', { 'aria-label': `Add ${u.t}`, onclick: () => addHere(u.t) }, icon('plus'), u.t)),
    h('button.chip.quiet', { 'aria-label': 'Edit the usuals', onclick: editUsuals }, icon('star'), all.length ? 'Edit' : 'Add your usuals'),
  );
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
  const row = h('div.aisle', { role: 'heading', 'aria-level': '2' });
  row.update = (n) => { row.textContent = n.head; };
  row.update(it);
  return row;
}

function itemRow(it) {
  const text = h('span'), tick = h('button.tick', { role: 'checkbox', onclick: toggle }, h('i', null, icon('check')));
  const name = h('button.name', { onclick: () => { if (row.classList.contains('open')) closeRow(); else editItem(S.get(it.key)); } }, text);
  const grip = h('div.grip', { 'aria-hidden': 'true' }, icon('grip'));
  const face = h('div.face1', null, tick, name, grip);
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
  reorder(row, grip, $('#listscroll'), (before, after, moved) => (moved ? dropped(it, before, after) : shell.render()));
  row.update = (next) => {
    it = next;
    text.textContent = it.t;
    if (!wait) row.classList.toggle('got', !!it.got);
    tick.setAttribute('aria-checked', !!it.got);
    tick.setAttribute('aria-label', it.t);
    row.classList.toggle('fresh', isLit(it.key));
  };
  return row;
}

// A row dropped under another aisle belongs there from now on.
function dropped(it, before, after) {
  const change = {}, near = (k) => (k && !k.startsWith('h:') ? S.get(k) : null);
  let a = near(before), b = near(after);
  if (!openList && byAisle()) {
    const aisle = before?.startsWith('h:') ? before.slice(2) : a ? aisleOf(a) : after?.startsWith('h:') ? after.slice(2) : it.aisle;
    if (a && aisleOf(a) !== aisle) a = null;
    if (b && aisleOf(b) !== aisle) b = null;
    if (aisle !== it.aisle) { change.a = aisle; S.set(nameKey(it.t), { t: it.t, a: aisle }); }
  }
  if (a || b) change.ord = !a ? b.ord - 1 : !b ? a.ord + 1 : (a.ord + b.ord) / 2;
  if (Object.keys(change).length) S.set(it.key, change);
  else shell.render();
}

let drawn = '';
export function render() {
  const a = sorted(), b = got(), still = !shell.visible() || drawn !== openList;
  drawn = openList;
  const aisles = new Set(a.map((i) => i.aisle)), rowsNow = [];
  let last = '';
  for (const i of a) {
    if (aisles.size > 1 && i.aisle !== last) { last = i.aisle; rowsNow.push({ key: `h:${last}`, head: aisleName(last) }); }
    rowsNow.push({ ...i, key: i.id });
  }
  rows($('#todo'), rowsNow, (it) => (it.head ? headRow(it) : itemRow(it)), still);
  rows($('#done'), b.map((i) => ({ ...i, key: i.id })), itemRow, still);
  $('#gothead').hidden = !b.length;
  const none = $('#listempty');
  none.hidden = a.length > 0;
  none.replaceChildren(icon(b.length || openList ? 'check' : 'bag'), h('strong', null, b.length ? 'All done' : openList ? 'Nothing here yet' : 'Nothing to buy'));
  $('#additem').placeholder = openList ? 'Add something' : 'Add something to buy';
  usualBar();
}

function editItem(it) {
  if (!it) return;
  const f = field({ value: it.t, 'aria-label': 'Item', maxLength: 200, enterkeyhint: 'done' });
  let aisle = aisleOf(it), chose = false;
  const chips = !openList && byAisle() && h('div.chips', { role: 'radiogroup', 'aria-label': 'Aisle' }, AISLES.map(([k, n]) =>
    h('button.chip', { role: 'radio', 'aria-checked': String(k === aisle), onclick: (e) => {
      aisle = k; chose = true; buzz(5);
      for (const c of chips.children) c.setAttribute('aria-checked', String(c === e.currentTarget));
    } }, n)));
  sheet('Edit item', h('form.stack', { onsubmit: (e) => {
    e.preventDefault();
    const t = f.input.value.trim();
    closeSheet();
    if (!t) return;
    const change = { t };
    if (chose) { change.a = aisle; S.set(nameKey(t), { t, a: aisle }); }
    else if (t !== it.t && it.a) change.a = ''; // a new name gets a fresh look at its aisle
    S.set(it.id, change);
  } }, f.wrap, chips, h('button.main', { type: 'submit' }, 'Save'),
  h('button.plain.warn', { onclick: () => { closeSheet(); removeWithUndo(it.id, it.t); } }, 'Delete')), { focus: chips ? null : f.input });
}

/* ---------- Choosing a list ---------- */
function choose(id) {
  closeSheet();
  if (id === openList) return;
  openList = id;
  $('#listscroll').scrollTop = 0;
  shell.render();
  animate($('#listscroll'), [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], 380);
}
export function picker() {
  const left = (id) => itemsIn(id).filter((i) => !i.got).length || '';
  const line = (id, name) => h('div.line.pick', null,
    h('button.grow', { 'aria-current': id === openList ? 'true' : null, onclick: () => choose(id) }, h('span', null, name), id === openList && icon('check'), h('span.val', null, String(left(id)))),
    id && h('button.round.small', { 'aria-label': `Edit ${name}`, onclick: () => editList(id) }, icon('pen')));
  const f = field({ placeholder: 'New list', 'aria-label': 'New list name', maxLength: 40, enterkeyhint: 'done', autocapitalize: 'sentences' });
  const sort = h('input.switch', { type: 'checkbox', role: 'switch', checked: byAisle(), 'aria-label': 'Sort the buy list by aisle', onchange: () => S.set('p_list', { aisles: sort.checked ? 1 : 0 }) });
  sheet('Lists', [
    h('div.group', null, line('', 'Buy list'), lists().map((g) => line(g.id, g.name))),
    h('form', { onsubmit: (e) => {
      e.preventDefault();
      const name = f.input.value.trim();
      if (!name) return;
      const id = S.newId('g');
      S.set(id, { name, ord: Date.now() });
      choose(id);
    } }, f.wrap),
    h('p.hint', null, 'Try To do, Packing or Gift ideas.'),
    h('div.group', null, h('label.line', null, h('span', null, 'Sort the buy list by aisle'), sort)),
  ]);
}
function editList(id) {
  const g = S.get(id);
  const f = field({ value: g.name, 'aria-label': 'List name', maxLength: 40, enterkeyhint: 'done' });
  sheet('Edit list', h('form.stack', { onsubmit: (e) => {
    e.preventDefault();
    if (f.input.value.trim()) S.set(id, { name: f.input.value.trim() });
    closeSheet();
  } }, f.wrap, h('button.main', { type: 'submit' }, 'Save'),
  h('button.plain.warn', { onclick: () => { closeSheet(); if (openList === id) openList = ''; removeWithUndo(id, g.name); } }, 'Delete list')));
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
  $('#listscroll').addEventListener('pointerdown', () => box.blur());
  $('#clear').addEventListener('click', () => {
    const ids = got().map((i) => i.id);
    S.batch(() => ids.forEach(S.remove));
    toast(`Cleared ${count(ids.length, 'item')}`, 'Undo', () => S.batch(() => ids.forEach(S.restore)));
  });
}
