import * as D from './dates.js';
import * as S from './store.js';
import * as P from './photos.js';
import * as Lists from './lists.js';
import * as Dinners from './dinners.js';
import * as Us from './us.js';
import { parse } from './parse.js';
import { apply as applyLook } from './looks.js';
import { $, h, icon, field, toast, sheet, closeSheet, sheetOpen, popupOpen, drag, swipeRow, closeRow, rows, reordering, animate, buzz, seg, setup } from './ui.js';
import { COLORS, colorVar, colorName, initial, count, dayLabel, removeWithUndo, isLit, light } from './common.js';

let tab = 'cal';
let day = D.today(), lastToday = day;
let view = { y: D.year(day), m: D.month(day) };

/* ---------- Header and tabs ---------- */
function header() {
  const t = $('#title');
  if (tab === 'cal') t.replaceChildren(D.fmt(D.make(view.y, view.m, 1), { month: 'long' }) + ' ', h('span', null, String(view.y)));
  else if (tab === 'meals') t.replaceChildren('Dinners');
  else t.replaceChildren(h('span.cut', null, Lists.title()), icon('down'));
  t.setAttribute('aria-label', { cal: 'Go to today', meals: 'Back to top', list: `${Lists.title()}. Change list` }[tab]);
  const away = day !== D.today();
  $('#today').classList.toggle('off', !away);
  $('#today').inert = !away;

  const mine = S.me().name, other = S.partner()?.name;
  $('#people').replaceChildren(
    h('span.face', null, initial(mine)),
    other ? h('span.face', null, initial(other)) : h('span.face.ghost', null, icon('plus')),
  );
}

// One quiet line under the title when the other person has been busy.
function news() {
  const n = Us.newsCount(), bar = $('#news'), other = S.partner();
  const on = n > 0 && !!other;
  if (on) $('#newstext').textContent = `${other.name} changed ${count(n, 'thing')}`;
  bar.classList.toggle('on', on);
  bar.inert = !on;
}
const TABS = ['cal', 'meals', 'list'];
function place() {
  const at = TABS.indexOf(tab);
  TABS.forEach((id, i) => {
    const el = $('#' + id);
    el.classList.toggle('off', i !== at);
    el.style.transform = i === at ? '' : `translateX(${i < at ? -32 : 32}%)`;
    el.inert = i !== at;
  });
  for (const b of document.querySelectorAll('[data-tab]')) b.setAttribute('aria-selected', b.dataset.tab === tab);
  $('#thumb').style.transform = `translateX(${at * 100}%)`;
  $('#plus').setAttribute('aria-label', { cal: 'Add to calendar', meals: 'Plan the next dinner', list: 'Add to the list' }[tab]);
}

function go(next) {
  if (next === tab) return;
  tab = next;
  closeRow();
  document.activeElement?.blur();
  place();
  header();
  animate($('#title'), [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], 360);
}

/* ---------- Calendar ---------- */
const events = () => S.all('e').filter((e) => e.s);
const cellRows = (v) => Math.ceil(D.monthCells(v.y, v.m).length / 7);
const shiftMonth = (v, n) => { const d = D.make(v.y, v.m + n, 1); return { y: D.year(d), m: D.month(d) }; };

function month(v, evs) {
  const now = D.today();
  return h('div.month', null, D.monthCells(v.y, v.m).map((d) => {
    if (!d) return h('span');
    const list = D.eventsOn(evs, d);
    const colors = [...new Set(list.map((o) => o.ev.c))].slice(0, 4);
    return h(`button.day${d === now ? '.now' : ''}${d === day ? '.on' : ''}`, {
      'data-d': d,
      'aria-label': `${D.fmt(d, { weekday: 'long', month: 'long', day: 'numeric' })}${list.length ? `, ${list.length} planned` : ''}`,
    }, h('b', null, String(D.dom(d))), h('span.dots', null, colors.map((c) => h('i', { '--c': colorVar(c) }))));
  }));
}

function months() {
  const evs = events();
  $('#track').replaceChildren(...[-1, 0, 1].map((n) => {
    const el = month(shiftMonth(view, n), evs);
    if (n) el.inert = true;
    return el;
  }));
  fitPager(view);
}
function fitPager(v) {
  const cell = $('.day')?.offsetHeight || 50;
  $('#pager').style.height = cellRows(v) * cell + 9 + 'px';
}

let sliding = null;
function slideMonth(n, from = 0) {
  finishSlide();
  const w = $('#pager').offsetWidth, track = $('#track');
  const next = shiftMonth(view, n);
  if (n) {
    fitPager(next);
    view = next;
    const now = D.today();
    day = D.year(now) === next.y && D.month(now) === next.m ? now : D.make(next.y, next.m, 1);
    header();
    agenda(true);
    animate($('#title'), [{ opacity: 0, transform: `translateX(${n * 18}px)` }, { opacity: 1, transform: 'none' }], 380);
  }
  track.style.transform = '';
  const a = animate(track, [{ transform: `translateX(${-w + from}px)` }, { transform: `translateX(${-w - n * w}px)` }], 440);
  sliding = a;
  a.onfinish = () => { if (sliding === a) { sliding = null; if (n) months(); } };
}
function finishSlide() {
  if (!sliding) return;
  sliding.cancel();
  sliding = null;
  months();
}

function pick(d) {
  if (D.year(d) !== view.y || D.month(d) !== view.m) {
    const n = D.make(view.y, view.m, 1) < d ? 1 : -1;
    // Jump straight there, sliding one page in the right direction.
    view = shiftMonth({ y: D.year(d), m: D.month(d) }, -n);
    months();
    slideMonth(n);
  }
  day = d;
  for (const c of document.querySelectorAll('.day')) c.classList.toggle('on', c.dataset.d === d);
  header();
  agenda(true);
  $('#agenda').scrollTo({ top: 0, behavior: 'smooth' });
}

const REPEAT = { w: 'Every week', m: 'Every month', y: 'Every year' };
function when(o) {
  const { ev } = o, bits = [];
  if (o.span) bits.push(`Day ${o.n + 1} of ${o.span + 1}`);
  if (ev.a) { if (!o.span) bits.push('All day'); }
  else if (!o.span) bits.push(ev.et && ev.et !== ev.st ? `${D.time(ev.st)} – ${D.time(ev.et)}` : D.time(ev.st));
  else if (o.n === 0) bits.push(`from ${D.time(ev.st)}`);
  else if (o.n === o.span) bits.push(`until ${D.time(ev.et)}`);
  if (ev.r) bits.push(REPEAT[ev.r]);
  return bits.join(' · ');
}
function nextStart(ev, from) {
  if (!ev.r) return ev.s > from ? ev.s : null;
  for (let i = 1; i <= 366; i++) { const d = D.add(from, i); if (D.occurrence(ev, d) === d) return d; }
  return null;
}

function eventRow(it) {
  const title = h('strong'), sub = h('small'), note = h('small'), shot = h('img.thumb', { alt: '' }), left = h('span.left');
  const face = h('button.face1', { onclick: () => { if (row.classList.contains('open')) closeRow(); else editEvent(S.get(it.o.ev.id)); } }, h('i'), left, h('div', null, title, sub, note), shot);
  const row = h('div.row.ev', null, face);
  swipeRow(row, face, () => removeWithUndo(it.o.ev.id, it.o.ev.t));
  row.update = (next) => {
    it = next;
    const { ev } = it.o;
    row.style.setProperty('--c', colorVar(ev.c));
    title.textContent = ev.t;
    const n = it.left;
    left.hidden = n == null;
    if (n != null) left.replaceChildren(h('b', null, String(n)), n === 1 ? 'day' : 'days');
    const ph = (ev.ph || '').split(',')[0];
    shot.hidden = !ph;
    if (ph) P.show(shot, ph);
    sub.textContent = n != null ? D.fmt(it.o.start, { weekday: 'long', month: 'long', day: 'numeric' }) : it.far ? `${dayLabel(it.o.start)} · ${when(it.o)}` : when(it.o);
    note.textContent = ev.n || '';
    note.hidden = !ev.n || it.far;
    row.classList.toggle('fresh', isLit(ev.id));
  };
  return row;
}

function agenda(still) {
  const evs = events(), list = D.eventsOn(evs, day);
  $('#dayname').textContent = D.diff(D.today(), day) ? D.fmt(day, { weekday: 'long', month: 'long', day: 'numeric' }) : `Today, ${D.fmt(day, { weekday: 'long' })}`;
  rows($('#dayrows'), list.map((o) => ({ key: `${o.ev.id}@${day}`, o })), eventRow, still);
  $('#dayempty').textContent = list.length ? '' : 'Nothing planned.';
  $('#dayempty').hidden = !!list.length;
  const meal = Dinners.dinner(day), eat = $('#daymeal');
  eat.hidden = !meal;
  if (meal) eat.replaceChildren(icon('fork'), h('span', null, meal.t));

  const seen = new Set(list.map((o) => o.ev.id)), ahead = [], now = D.today();
  // Countdowns sit with today, where they get seen, and stay out of the way elsewhere.
  if (day === now) {
    for (const ev of evs) {
      const start = ev.cd && !seen.has(ev.id) && nextStart(ev, now);
      if (start) ahead.push({ key: `${ev.id}@cd`, left: D.diff(now, start), o: { ev, start, day: start, n: 0, span: 0 } });
    }
    ahead.sort((a, b) => a.left - b.left);
    ahead.length = Math.min(ahead.length, 3);
    for (const a of ahead) seen.add(a.o.ev.id);
  }
  rows($('#countrows'), ahead, eventRow, still);
  $('#countname').hidden = !ahead.length;

  const soon = [];
  for (let i = 1; i <= 60 && soon.length < 4; i++) {
    for (const o of D.eventsOn(evs, D.add(day, i))) {
      if (o.n || seen.has(o.ev.id) || soon.length >= 4) continue;
      seen.add(o.ev.id);
      soon.push({ key: `${o.ev.id}@${o.start}`, o, far: true });
    }
  }
  rows($('#soonrows'), soon, eventRow, still);
  $('#soonname').hidden = !soon.length;
}

// `start` fills in a new plan, and `saved` runs once it is kept.
function editEvent(ev, start, saved) {
  const fresh = !ev;
  const soonHour = `${String(Math.min(20, Math.max(8, new Date().getHours() + 1))).padStart(2, '0')}:00`;
  const v = { t: '', c: 'green', s: day, e: day, a: 1, st: soonHour, et: '', r: '', n: '', cd: 0, ph: '', ...start, ...ev };
  v.et ||= `${String(Math.min(23, +v.st.slice(0, 2) + 1)).padStart(2, '0')}:${v.st.slice(3)}`;

  const title = field({ placeholder: fresh ? 'Dinner with Mom Friday at 6' : 'What’s happening?', 'aria-label': 'Title', value: v.t, maxLength: 200, enterkeyhint: 'done' });
  const note = field({ placeholder: 'Note', 'aria-label': 'Note', value: v.n, maxLength: 500, enterkeyhint: 'done' });
  const save = h('button.main.stick', { type: 'submit' }, fresh ? 'Add to calendar' : 'Save');
  const ready = () => { save.disabled = !title.input.value.trim(); };
  title.input.addEventListener('input', ready);
  ready();

  const swatches = h('div.swatches', { role: 'radiogroup', 'aria-label': 'Color' }, COLORS.map(([c]) =>
    h('button', { role: 'radio', '--c': colorVar(c), 'aria-checked': String(v.c === c), onclick: (e) => {
      v.c = c;
      buzz(5);
      for (const b of swatches.children) b.setAttribute('aria-checked', b === e.currentTarget);
    } }, h('i'), h('span', null, colorName(c)))));

  const sd = h('input', { type: 'date', value: v.s, 'aria-label': 'Start date', required: true });
  const st = h('input', { type: 'time', value: v.st, 'aria-label': 'Start time' });
  const ed = h('input', { type: 'date', value: v.e || v.s, 'aria-label': 'End date', required: true });
  const et = h('input', { type: 'time', value: v.et, 'aria-label': 'End time' });
  const mins = (t) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
  const hm = (n) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
  // Moving the start carries the end along, so the length stays the same.
  sd.addEventListener('change', () => {
    if (!sd.value) sd.value = v.s;
    ed.value = D.add(sd.value, Math.max(0, D.diff(v.s, ed.value)));
    v.s = sd.value;
  });
  ed.addEventListener('change', () => { if (!ed.value || ed.value < sd.value) ed.value = sd.value; });
  st.addEventListener('change', () => {
    if (!st.value) st.value = v.st;
    const len = Math.max(0, mins(et.value || st.value) - mins(v.st));
    if (ed.value === sd.value) et.value = hm(Math.min(1439, mins(st.value) + len));
    v.st = st.value;
  });
  const times = () => { st.hidden = et.hidden = all.checked; };
  const all = h('input.switch', { type: 'checkbox', role: 'switch', checked: !!v.a, onchange: times, 'aria-label': 'All day' });
  times();

  const repeat = seg([['', 'Once'], ['w', 'Weekly'], ['m', 'Monthly'], ['y', 'Yearly']], v.r || '', (r) => { v.r = r; }, 'Repeat');

  /* Just say it: days and times in the title fill in the fields below. */
  let said = null, ignore = '';
  const base = { s: v.s, st: v.st, et: v.et };
  const heard = h('div.heard', { hidden: true });
  const fill = (p) => {
    v.s = sd.value = p.s; ed.value = p.e;
    all.checked = !!p.a;
    if (!p.a) { v.st = st.value = p.st; et.value = p.et; }
    v.r = p.r; repeat.pick(p.r);
    times();
  };
  const listen = () => {
    const text = title.input.value, p = fresh && text !== ignore ? parse(text, D.today(), base.s) : null;
    const was = said;
    said = p?.title ? p : null;
    if (said) {
      if (JSON.stringify({ ...was, title: 0 }) !== JSON.stringify({ ...said, title: 0 })) fill(said);
      const bits = [dayLabel(said.s) + (said.e !== said.s ? ` to ${dayLabel(said.e)}` : ''), !said.a && D.time(said.st), REPEAT[said.r]].filter(Boolean);
      heard.replaceChildren(h('span', null, h('b', null, said.title), bits.join(' · ')),
        h('button.round.small', { 'aria-label': 'Keep the words as typed', onclick: () => { ignore = title.input.value; listen(); } }, icon('x')));
    } else if (was) fill({ s: base.s, e: base.s, a: 1, r: '' });
    heard.hidden = !said;
  };
  title.input.addEventListener('input', listen);

  /* Photos */
  let ids = (v.ph || '').split(',').filter(Boolean), busy = 0;
  const shots = h('div.shotrow');
  const pickPhoto = h('input', { type: 'file', accept: 'image/*', multiple: true, 'aria-label': 'Add a photo', onchange: async () => {
    const files = [...pickPhoto.files].slice(0, 4 - ids.length);
    pickPhoto.value = '';
    for (const f of files) {
      busy++; drawShots();
      try { ids.push(await P.add(f)); } catch { toast('That photo couldn’t be added'); }
      busy--; drawShots();
    }
  } });
  const adder = h('label.addshot', null, icon('photo'), h('span', null, 'Photo'), pickPhoto);
  const drawShots = () => {
    adder.hidden = ids.length + busy >= 4;
    shots.replaceChildren(...ids.map((id) => h('div.shot', null,
      h('button', { 'aria-label': 'View photo', onclick: () => Us.viewer(id) }, P.show(h('img', { alt: '' }), id)),
      h('button.round.small', { 'aria-label': 'Remove photo', onclick: () => { ids = ids.filter((x) => x !== id); drawShots(); } }, icon('x')))),
    ...Array.from({ length: busy }, () => h('div.shot.wait')), adder);
    save.disabled = busy > 0 || !title.input.value.trim();
  };
  drawShots();
  const cd = h('input.switch', { type: 'checkbox', role: 'switch', checked: !!v.cd, 'aria-label': 'Count down' });

  const submit = (e) => {
    e.preventDefault();
    const t = (said?.title || title.input.value).trim();
    if (!t || busy) return;
    const s = sd.value || v.s, end = ed.value && ed.value > s ? ed.value : s;
    let stop = et.value || st.value;
    if (end === s && stop < st.value) stop = st.value;
    const id = ev?.id || S.newId('e');
    closeSheet();
    if (saved) go('cal');
    if (tab === 'cal' && s !== day && !D.occurrence({ ...v, s, e: end }, day)) pick(s);
    S.set(id, { t, c: v.c, s, e: end, a: all.checked ? 1 : 0, st: st.value, et: stop, r: v.r, n: note.input.value.trim(), cd: cd.checked ? 1 : 0, ph: ids.join(',') });
    if (ids.length) P.flush().then((e) => { if (e === 'full') toast('The shared photo space is full'); });
    saved?.();
    buzz();
  };

  sheet(fresh ? 'New plan' : 'Edit plan', h('form.stack', { onsubmit: submit, noValidate: true },
    title.wrap, heard, swatches,
    h('div.group', null,
      h('label.line', null, h('span', null, 'All day'), all),
      h('div.line', null, h('span', null, 'Starts'), sd, st),
      h('div.line', null, h('span', null, 'Ends'), ed, et),
      h('label.line', null, h('span', null, 'Count down'), cd)),
    repeat,
    note.wrap, shots, save,
    !fresh && h('button.plain.warn', { onclick: () => { closeSheet(); removeWithUndo(ev.id, ev.t); } }, 'Delete')),
  { focus: fresh ? title.input : null });
}

/* ---------- Welcome ---------- */
function welcome() {
  const box = $('#welcome');
  box.hidden = false;
  const show = (...kids) => { box.replaceChildren(h('div.step', null, kids)); };
  const art = () => h('img.art', { src: 'icons/192.png', alt: '' });
  const enter = () => { box.classList.add('out'); setTimeout(() => { box.hidden = true; box.replaceChildren(); }, 500); open(); };

  const name = () => {
    const f = field({ placeholder: 'Your name', 'aria-label': 'Your name', maxLength: 30, enterkeyhint: 'next', autocapitalize: 'words' });
    const btn = h('button.main', { type: 'submit', disabled: true }, 'Continue');
    f.input.addEventListener('input', () => { btn.disabled = !f.input.value.trim(); });
    show(art(), h('h1', null, 'One calendar and buy list, for two'), h('form.stack', { onsubmit: (e) => {
      e.preventDefault();
      if (!f.input.value.trim()) return;
      const n = f.input.value.trim();
      f.input.blur();
      link(n);
    } }, f.wrap, btn));
  };
  const link = (n) => show(art(), h('h1', null, `Hi ${n}`), h('p', null, 'Whoever goes first starts it. The other one joins with a code.'),
    h('button.main', { onclick: () => { S.setName(n); enter(); Us.invite(); } }, 'Start ours'),
    h('button.plain.soft', { onclick: () => code(n) }, 'I have a code'));
  const code = (n) => {
    const { form, input } = Us.codeForm(async () => { S.setName(n); await S.sync(); enter(); Us.linked(); });
    show(h('h1', null, 'Enter your code'), form, h('button.plain', { onclick: () => link(n) }, 'Back'));
    input.focus({ preventScroll: true });
  };
  // Safari and the Home Screen app keep separate storage, so set up belongs in the app.
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const installed = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  if (ios && !installed) {
    show(art(), h('h1', null, 'Put it on your Home Screen'), h('ol', null,
      h('li', null, icon('share'), 'Tap Share in Safari'),
      h('li', null, icon('square'), 'Tap Add to Home Screen'),
      h('li', null, icon('check'), 'Open Ours from your Home Screen')),
    h('button.plain', { onclick: name }, 'Use it in Safari instead'));
  } else name();
}

/* ---------- Start ---------- */
function render() {
  if (reordering) return;
  if (!sliding) months();
  agenda();
  Dinners.render();
  Lists.render();
  header();
  news();
}

function open() {
  $('#app').hidden = false;
  if (D.today() !== lastToday) { if (day === lastToday) day = D.today(); lastToday = D.today(); view = { y: D.year(day), m: D.month(day) }; }
  render();
}

setup();
applyLook();
$('.dow').append(...Array.from({ length: 7 }, (_, i) => h('span', null, D.fmt(D.add('2023-01-01', i + D.firstWeekday), { weekday: 'short' }))));
$('[data-tab=cal]').append(icon('cal'), 'Calendar');
$('[data-tab=meals]').append(icon('fork'), 'Dinners');
$('[data-tab=list]').append(icon('bag'), 'Lists');
$('#plus').append(icon('plus'));
$('#newsclear').append(icon('x'));
$('#add .x').append(icon('x'));
$('#add .go').append(icon('plus'));
place();
document.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => go(b.dataset.tab)));
$('#plus').addEventListener('click', () => (tab === 'cal' ? editEvent() : tab === 'meals' ? Dinners.planNext() : $('#additem').focus({ preventScroll: true })));
$('#people').addEventListener('click', Us.people);
$('#today').addEventListener('click', () => pick(D.today()));
$('#title').addEventListener('click', () => (tab === 'cal' ? pick(D.today()) : tab === 'list' ? Lists.picker() : $('#mealscroll').scrollTo({ top: 0, behavior: 'smooth' })));
$('#track').addEventListener('click', (e) => { const b = e.target.closest('.day'); if (b) { buzz(5); pick(b.dataset.d); } });

$('#daymeal').addEventListener('click', () => Dinners.edit(day));
$('#newsopen').addEventListener('click', Us.whatsNew);
$('#newsclear').addEventListener('click', S.clearNews);

// Opens the page a change lives on.
function show(id) {
  const r = S.get(id);
  if (id[0] === 'e') { go('cal'); if (r.s && !r.del) pick(r.r ? D.today() : r.s); }
  else if (id[0] === 'd') go('meals');
  else if (id[0] === 'j') Us.dateJar();
  else { Lists.openFor(id); go('list'); }
}
Lists.setup({ visible: () => tab === 'list', render });
Dinners.setup({ visible: () => tab === 'meals' });
Us.setup({ plan: (start, saved) => editEvent(null, start, saved), show });

let pulled = 0;
drag($('#pager'), {
  start: () => { finishSlide(); pulled = 0; },
  move: ({ dx }) => { pulled = dx; $('#track').style.transform = `translateX(${-$('#pager').offsetWidth + dx}px)`; },
  end: ({ dx, vx }) => {
    const w = $('#pager').offsetWidth;
    const n = dx < -w * .3 || (vx < -.35 && dx < 0) ? 1 : dx > w * .3 || (vx > .35 && dx > 0) ? -1 : 0;
    slideMonth(n, pulled);
  },
});
addEventListener('resize', () => { if (S.me().ready) fitPager(view); });

let hadPartner = !!S.partner();
S.onChange(({ touched, error }) => {
  if (error === 'full') toast('This phone is out of space');
  if (!S.me().ready || $('#app').hidden) return;
  if (touched === undefined) return render();
  P.flush();
  if (touched.size) light(hadPartner ? touched : [], render);
  else { header(); news(); }
  const other = S.partner();
  if (other && !hadPartner && (!sheetOpen() || $('.code'))) { closeSheet(); Us.linked(); }
  else Us.greet();
  hadPartner = !!other;
});

if (S.me().ready) open(); else welcome();
S.start();

document.addEventListener('visibilitychange', () => {
  if (document.hidden || !S.me().ready) return;
  if (D.today() !== lastToday) { if (!sheetOpen()) finishSlide(); open(); }
});

if ('serviceWorker' in navigator && !/^(localhost|127\.)/.test(location.hostname)) {
  let stale = false;
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { stale = had; });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((r) => {
    document.addEventListener('visibilitychange', () => {
      // A new version waits until the app is out of sight, so nothing jumps mid-tap.
      if (document.hidden) { if (stale && !sheetOpen() && !popupOpen()) location.reload(); } else r.update().catch(() => {});
    });
  }).catch(() => {});
}
navigator.storage?.persist?.().catch(() => {});
