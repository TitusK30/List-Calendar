// The next two weeks of dinners. One 'd' record per night, so two phones planning
// the same night meet in the same place. Ingredients are lines in `g`.
import * as D from './dates.js';
import * as S from './store.js';
import { $, h, icon, field, toast, sheet, closeSheet, swipeRow, closeRow, rows, buzz } from './ui.js';
import { count, removeWithUndo, isLit } from './common.js';
import { buy } from './lists.js';

let shell = { visible: () => false };
const idOf = (d) => 'd_' + d.replaceAll('-', '');
const parts = (m) => (m?.g || '').split('\n').filter(Boolean);
export function dinner(d) {
  const m = S.get(idOf(d));
  return m && !m.del && m.t ? m : null;
}
const nights = () => Array.from({ length: 14 }, (_, i) => D.add(D.today(), i));

function send(list) {
  const all = list.flatMap(parts), n = buy(all);
  S.batch(() => list.forEach((m) => S.set(m.id, { sent: 1 })));
  buzz(12);
  toast(n ? `Added ${count(n, 'item')} to the buy list` : 'Everything is already on the buy list');
}
const unsent = () => nights().map(dinner).filter((m) => m && !m.sent && parts(m).length);

function nightRow(it) {
  const wd = h('small'), num = h('b'), name = h('strong'), sub = h('small');
  const bag = h('button.bag', { onclick: () => { if (!dinner(it.d)?.sent) send([dinner(it.d)]); } });
  const main = h('button.what', { onclick: () => { if (row.classList.contains('open')) closeRow(); else edit(it.d); } }, h('span.date', null, wd, num), h('div', null, name, sub));
  const face = h('div.face1', null, main, bag);
  const row = h('div.row.night', null, face);
  swipeRow(row, face, () => removeWithUndo(idOf(it.d), it.m.t), () => !!it.m);
  row.update = (n) => {
    it = n;
    const g = parts(it.m), now = it.d === D.today();
    wd.textContent = now ? 'Today' : D.fmt(it.d, { weekday: 'short' });
    num.textContent = D.dom(it.d);
    row.classList.toggle('now', now);
    row.classList.toggle('blank', !it.m);
    name.textContent = it.m ? it.m.t : 'Add dinner';
    sub.textContent = g.length ? (it.m.sent ? 'On the buy list' : count(g.length, 'ingredient')) : '';
    sub.hidden = !g.length;
    bag.hidden = !g.length;
    bag.classList.toggle('sent', !!it.m?.sent);
    bag.replaceChildren(icon(it.m?.sent ? 'check' : 'bag'));
    bag.setAttribute('aria-label', it.m?.sent ? 'Ingredients are on the buy list' : `Add ingredients for ${it.m?.t} to the buy list`);
    row.classList.toggle('fresh', isLit(idOf(it.d)));
  };
  return row;
}

export function render() {
  const all = nights().map((d) => ({ key: d, d, m: dinner(d) }));
  rows($('#week1'), all.slice(0, 7), nightRow, !shell.visible());
  rows($('#week2'), all.slice(7), nightRow, !shell.visible());
  const n = unsent().flatMap(parts).length;
  $('#sendall').hidden = !n;
}
export const planNext = () => edit(nights().find((d) => !dinner(d)) || D.today());

// Dinners you have had before, newest first, ready to pick again.
function before(except) {
  const seen = new Map();
  for (const m of S.every('d').filter((m) => m.t).sort((a, b) => b.id.localeCompare(a.id))) {
    const k = m.t.toLowerCase();
    if (k !== except?.toLowerCase() && (!seen.has(k) || (!seen.get(k).g && m.g))) seen.set(k, { t: m.t, g: m.g });
  }
  return [...seen.values()].slice(0, 12);
}

export function edit(d, back) {
  const old = dinner(d);
  let list = parts(old);
  const name = field({ placeholder: 'What’s for dinner?', 'aria-label': 'Dinner', value: old?.t || '', maxLength: 100, enterkeyhint: 'done' });
  const add = field({ placeholder: 'Add an ingredient', 'aria-label': 'Add an ingredient', maxLength: 200, enterkeyhint: 'done' });
  const night = h('input', { type: 'date', value: d, 'aria-label': 'Night', required: true });
  const chips = h('div.chips');
  const save = h('button.main', { type: 'submit' }, 'Save');
  const both = h('button.plain.soft', { onclick: () => store(true) }, 'Save and add to buy list');
  const ready = () => { save.disabled = both.disabled = !name.input.value.trim(); both.hidden = !list.length && !add.input.value.trim(); };
  const draw = () => {
    chips.hidden = !list.length;
    chips.replaceChildren(...list.map((t) => h('button.chip', { 'aria-label': `Remove ${t}`, onclick: () => { list = list.filter((x) => x !== t); draw(); } }, t, icon('x'))));
    ready();
  };
  const take = () => {
    for (const raw of add.input.value.split(/[,\n]/)) {
      const t = raw.trim().slice(0, 60);
      if (t && list.length < 40 && !list.some((x) => x.toLowerCase() === t.toLowerCase())) list.push(t);
    }
    add.input.value = '';
    add.input.dispatchEvent(new Event('input'));
    draw();
  };
  add.input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); take(); } });
  add.input.addEventListener('input', ready);
  name.input.addEventListener('input', ready);

  const store = (toList) => {
    take();
    const t = name.input.value.trim(), g = list.join('\n');
    if (!t) return;
    const to = night.value || d, there = to !== d ? dinner(to) : null;
    closeSheet();
    S.batch(() => {
      const same = old && g === (old.g || '');
      if (to !== d) {
        // Moving onto a night that is taken swaps the two.
        if (there) S.set(idOf(d), { t: there.t, g: there.g || '', sent: there.sent || 0, del: 0 });
        else if (old) S.remove(idOf(d));
      }
      S.set(idOf(to), { t, g, sent: same ? old.sent || 0 : 0, del: 0 });
    });
    if (toList) send([dinner(to)]);
  };

  const had = before(old?.t);
  const again = !old && had.length > 0 && h('div.chips.strip', { 'aria-label': 'Dinners you have had before' }, had.map((m) => h('button.chip', { onclick: () => {
    name.input.value = m.t;
    name.input.dispatchEvent(new Event('input'));
    list = parts(m);
    draw();
  } }, m.t)));
  draw();
  sheet(D.fmt(d, { weekday: 'long', month: 'short', day: 'numeric' }), h('form.stack', { onsubmit: (e) => { e.preventDefault(); store(false); } },
    name.wrap, again, add.wrap, chips,
    h('div.group', null, h('label.line', null, h('span', null, 'Night'), night)),
    save, both,
    old && h('button.plain.warn', { onclick: () => { closeSheet(); removeWithUndo(idOf(d), old.t); } }, 'Delete')),
  { focus: old ? null : name.input, back });
}

export function setup(hooks) {
  shell = hooks;
  $('#sendall').addEventListener('click', () => send(unsent()));
}
