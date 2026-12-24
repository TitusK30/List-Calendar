// The calendar page. Four ways to look at the same plans:
// 'month' writes them on each day, 'dots' marks days and lists the picked one below,
// 'week' stacks seven days, and 'day' lays one day out by the hour.
import * as D from './dates.js';
import * as S from './store.js';
import * as P from './photos.js';
import * as Dinners from './dinners.js';
import { $, h, icon, sheet, closeSheet, drag, swipeRow, closeRow, rows, animate, buzz, seg } from './ui.js';
import { COLORS, colorVar, colorName, dayLabel, removeWithUndo, isLit } from './common.js';

let hooks = { edit() {}, header() {} };
let day = D.today(), lastToday = day;
export const selected = () => day;

/* ---------- What to show, remembered on this phone ---------- */
const KEY = 'ours.view';
let look = { mode: 'month', month: 'month', hide: [] };
try { look = { ...look, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* use the defaults */ }
const keep = () => localStorage.setItem(KEY, JSON.stringify(look));
const isMonth = () => look.mode === 'month' || look.mode === 'dots';

const events = () => S.all('e').filter((e) => e.s && !look.hide.includes(e.c));
// A plan just saved in a hidden color would seem to vanish, so its color comes back.
export function reveal(c) {
  if (look.hide.includes(c)) { look.hide = look.hide.filter((x) => x !== c); keep(); }
}

/* ---------- Moving through time ---------- */
const monthOf = (d) => D.make(D.year(d), D.month(d), 1);
const weekOf = (d) => D.add(d, -((D.weekday(d) - D.firstWeekday + 7) % 7));
const period = (d) => (isMonth() ? monthOf(d) : look.mode === 'week' ? weekOf(d) : d);
function shift(d, n) {
  if (!isMonth()) return D.add(d, look.mode === 'week' ? 7 * n : n);
  const to = D.make(D.year(d), D.month(d) + n, 1), now = D.today();
  return monthOf(now) === to ? now : to;
}
const LONG = { weekday: 'long', month: 'long', day: 'numeric' };

export function title() {
  const dim = (t) => h('span', null, t);
  if (isMonth()) return [D.fmt(day, { month: 'long' }), dim(String(D.year(day)))];
  if (look.mode === 'day') return [D.fmt(day, { weekday: 'short' }), dim(D.fmt(day, { month: 'short', day: 'numeric' }))];
  const a = weekOf(day), b = D.add(a, 6), same = D.month(a) === D.month(b);
  return [D.fmt(a, { month: 'short' }), dim(`${D.dom(a)} – ${same ? '' : D.fmt(b, { month: 'short' }) + ' '}${D.dom(b)}`)];
}

/* ---------- Month with dots ---------- */
const cells = (d) => D.monthCells(D.year(d), D.month(d));
const dayName = (d, n) => `${D.fmt(d, LONG)}${n ? `, ${n} planned` : ''}`;
function dotsPanel(at, evs) {
  const now = D.today();
  return h('div.month', null, cells(at).map((d) => {
    if (!d) return h('span');
    const list = D.eventsOn(evs, d);
    const colors = [...new Set(list.map((o) => o.ev.c))].slice(0, 4);
    return h(`button.day${d === now ? '.now' : ''}${d === day ? '.on' : ''}`, { 'data-d': d, 'aria-label': dayName(d, list.length) },
      h('b', null, String(D.dom(d))), h('span.dots', null, colors.map((c) => h('i', { '--c': colorVar(c) }))));
  }));
}

/* ---------- Month with words ---------- */
const LINE = 18, HEAD = 27; // px for one plan, and for the date above them
// Lays one week out in lines, so a trip runs straight across its days.
function lanes(evs, from) {
  const open = new Map(), segs = [], perDay = [];
  for (let i = 0; i < 7; i++) {
    const list = D.eventsOn(evs, D.add(from, i));
    perDay.push(list.length);
    for (const o of list) {
      const key = `${o.ev.id}@${o.start}`, s = open.get(key);
      if (s && s.to === i - 1) s.to = i;
      else { const n = { o, from: i, to: i }; open.set(key, n); segs.push(n); }
    }
  }
  const taken = [];
  // Longer plans go first. The sort is stable, so each day keeps its time order.
  segs.sort((a, b) => a.from - b.from || (b.to - b.from) - (a.to - a.from));
  for (const s of segs) {
    let l = 0;
    while (taken[l]?.some((t) => t.from <= s.to && t.to >= s.from)) l++;
    (taken[l] ??= []).push(s);
    s.lane = l;
  }
  return { segs, perDay };
}
function monthPanel(at, evs) {
  const first = weekOf(monthOf(at)), weeks = Math.ceil(cells(at).length / 7), now = D.today(), m = D.month(at);
  const high = ($('#pager').clientHeight || 520) / weeks, fit = Math.max(1, Math.floor((high - HEAD - 2) / LINE));
  return h('div.grid', null, Array.from({ length: weeks }, (_, w) => {
    const from = D.add(first, w * 7), { segs, perDay } = lanes(evs, from);
    const shown = segs.filter((s) => s.lane < fit);
    return h('div.wk', null,
      perDay.map((n, i) => {
        const d = D.add(from, i), more = n - shown.filter((s) => s.from <= i && s.to >= i).length;
        return h(`button.cell${d === now ? '.now' : ''}${D.month(d) === m ? '' : '.out'}`, { 'data-d': d, 'aria-label': dayName(d, n), style: `grid-column:${i + 1}` },
          h('b', null, String(D.dom(d))), more > 0 && h('small', null, `+${more}`));
      }),
      shown.map((s) => h(`span.chipev${s.o.n ? '.cont' : ''}${isLit(s.o.ev.id) ? '.glow' : ''}`, { 'aria-hidden': 'true', style: `grid-column:${s.from + 1}/${s.to + 2};grid-row:${s.lane + 2}`, '--c': colorVar(s.o.ev.c) }, s.o.ev.t)));
  }));
}

/* ---------- Week ---------- */
const clock = ({ ev, n, span }) => (ev.a || (n > 0 && n < span) ? '' : n === 0 ? D.time(ev.st) : `until ${D.time(ev.et)}`);
function weekPanel(at, evs) {
  const from = weekOf(at), now = D.today();
  return h('div.weekview.scroll', null, Array.from({ length: 7 }, (_, i) => {
    const d = D.add(from, i), list = D.eventsOn(evs, d), meal = Dinners.dinner(d);
    return h(`div.wday${d === now ? '.now' : ''}`, null,
      h('button.wdate', { 'aria-label': dayName(d, list.length), onclick: () => { day = d; setMode('day'); } }, h('small', null, D.fmt(d, { weekday: 'short' })), h('b', null, String(D.dom(d)))),
      h('div.wlist', null,
        list.map((o) => h(`button.wev${isLit(o.ev.id) ? '.glow' : ''}`, { '--c': colorVar(o.ev.c), onclick: () => hooks.edit(S.get(o.ev.id)) }, h('span', null, o.ev.t), h('small', null, clock(o)))),
        meal && h('button.wmeal', { onclick: () => Dinners.edit(d) }, icon('fork'), h('span', null, meal.t)),
        h('button.wadd', { 'aria-label': `Add to ${D.fmt(d, LONG)}`, onclick: () => hooks.edit(null, { s: d, e: d }) }, !list.length && !meal && icon('plus'))));
  }));
}

/* ---------- Day, by the hour ---------- */
const HOUR = 58;
const mins = (t) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
function dayPanel(at, evs) {
  const list = D.eventsOn(evs, at), now = D.today(), meal = Dinners.dinner(at);
  const whole = list.filter((o) => o.ev.a || (o.n > 0 && o.n < o.span)), timed = list.filter((o) => !whole.includes(o));
  const blocks = timed.map((o) => {
    const a = o.n > 0 ? 0 : mins(o.ev.st), b = o.n < o.span ? 1440 : mins(o.ev.et || o.ev.st);
    return { o, a: Math.min(a, 1412), b: Math.min(1440, Math.max(b, a + 28)) };
  }).sort((x, y) => x.a - y.a || y.b - x.b);
  // Plans that overlap share the width.
  let group = [], end = -1;
  const close = () => { const n = Math.max(0, ...group.map((g) => g.col)) + 1; group.forEach((g) => { g.cols = n; }); group = []; };
  for (const b of blocks) {
    if (b.a >= end) { close(); end = -1; }
    b.col = 0;
    while (group.some((g) => g.col === b.col && g.b > b.a)) b.col++;
    group.push(b);
    end = Math.max(end, b.b);
  }
  close();
  const board = h('div.board', { style: `height:${24 * HOUR}px`, onclick: (e) => {
    if (e.target.closest('.block')) return;
    const m = Math.min(1410, Math.max(0, Math.floor((e.clientY - board.getBoundingClientRect().top) / HOUR * 2) * 30));
    const hm = (n) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
    hooks.edit(null, { s: at, e: at, a: 0, st: hm(m), et: hm(Math.min(1439, m + 60)) });
  } },
  Array.from({ length: 23 }, (_, i) => h('span.hour', { style: `top:${(i + 1) * HOUR}px` }, D.time(`${String(i + 1).padStart(2, '0')}:00`).replace(':00', ''))),
  blocks.map((b) => h(`button.block${isLit(b.o.ev.id) ? '.glow' : ''}${b.b - b.a < 45 ? '.slim' : ''}`, {
    style: `top:${b.a / 60 * HOUR + 1}px;height:${(b.b - b.a) / 60 * HOUR - 2}px;left:calc(60px + (100% - 60px) * ${b.col / b.cols});width:calc((100% - 60px) / ${b.cols} - 4px)`,
    '--c': colorVar(b.o.ev.c), onclick: () => hooks.edit(S.get(b.o.ev.id)),
  }, h('strong', null, b.o.ev.t), h('small', null, when(b.o)))),
  at === now && h('i.nowline', { style: `top:${nowMins() / 60 * HOUR}px` }));
  const strip = Array.from({ length: 7 }, (_, i) => {
    const d = D.add(weekOf(at), i), any = D.eventsOn(evs, d);
    return h(`button.day${d === now ? '.now' : ''}${d === at ? '.on' : ''}`, { 'data-d': d, 'aria-label': dayName(d, any.length) }, h('b', null, String(D.dom(d))),
      h('span.dots', null, [...new Set(any.map((o) => o.ev.c))].slice(0, 4).map((c) => h('i', { '--c': colorVar(c) }))));
  });
  const view = h('div.dayview', null, h('div.strip7', null, strip),
    (whole.length > 0 || meal) && h('div.whole', null,
      whole.map((o) => h('button.wev', { '--c': colorVar(o.ev.c), onclick: () => hooks.edit(S.get(o.ev.id)) }, h('span', null, o.ev.t), h('small', null, when(o)))),
      meal && h('button.wmeal', { onclick: () => Dinners.edit(at) }, icon('fork'), h('span', null, meal.t))),
    h('div.scroll.hours', null, board));
  view.start = blocks.length ? Math.min(blocks[0].a, at === now ? nowMins() : 1440) : at === now ? nowMins() : 8 * 60;
  return view;
}
const nowMins = () => { const n = new Date(); return n.getHours() * 60 + n.getMinutes(); };
// Scrolls only the list of days. scrollIntoView would also move the page sideways mid-slide.
function showToday(smooth = true) {
  const view = $('#track > :nth-child(2)'), row = view && $('.wday.now', view);
  if (!row) return;
  const v = view.getBoundingClientRect(), r = row.getBoundingClientRect();
  if (r.top < v.top || r.bottom > v.bottom - 110) view.scrollTo({ top: view.scrollTop + r.top - v.top - 8, behavior: smooth ? 'smooth' : 'auto' });
}
const aim = (view) => { const s = $('.hours', view); if (s) s.scrollTop = Math.max(0, (view.start - 50) / 60 * HOUR); };

/* ---------- Pages side by side ---------- */
const panel = (d, evs) => ({ month: monthPanel, dots: dotsPanel, week: weekPanel, day: dayPanel }[look.mode](d, evs));
let drawn = '';
const scroller = (el) => (!el ? null : el.matches('.scroll') ? el : $('.scroll', el));
function panels() {
  const evs = events(), track = $('#track'), key = `${look.mode}|${period(day)}`;
  const top = drawn === key ? scroller(track.children[1])?.scrollTop : null;
  fit(day);
  track.replaceChildren(...[-1, 0, 1].map((n) => { const el = panel(n ? shift(day, n) : day, evs); if (n) el.inert = true; return el; }));
  for (const el of track.children) aim(el);
  if (top != null) scroller(track.children[1]).scrollTop = top;
  drawn = key;
}
function fit(d) {
  $('#pager').style.height = look.mode === 'dots' ? Math.ceil(cells(d).length / 7) * ($('.dayprobe').offsetHeight || 50) + 9 + 'px' : '';
}

let sliding = null;
function slide(n, from = 0, to = n ? shift(day, n) : day) {
  finishSlide();
  const w = $('#pager').offsetWidth, track = $('#track');
  if (n) {
    // The page coming in may be further away than the next one over.
    if (period(to) !== period(shift(day, n)) || look.mode === 'dots') { const el = panel(to, events()); track.children[1 + n].replaceWith(el); aim(el); }
    day = to;
    fit(day);
    if (look.mode === 'dots') for (const c of track.children[1 + n].querySelectorAll('.day')) c.classList.toggle('on', c.dataset.d === day);
    hooks.header();
    bar();
    if (look.mode === 'dots') agenda(true);
    animate($('#title'), [{ opacity: 0, transform: `translateX(${n * 18}px)` }, { opacity: 1, transform: 'none' }], 380);
  }
  track.style.transform = '';
  const a = animate(track, [{ transform: `translateX(${-w + from}px)` }, { transform: `translateX(${-w - n * w}px)` }], 440);
  sliding = a;
  a.onfinish = () => { if (sliding === a) { sliding = null; if (n) panels(); } };
}
export function finishSlide() {
  if (!sliding) return;
  sliding.cancel();
  sliding = null;
  panels();
}

export function pick(d) {
  if (period(d) !== period(day)) slide(period(d) > period(day) ? 1 : -1, 0, d);
  else {
    day = d;
    if (look.mode === 'dots') { for (const c of document.querySelectorAll('#track .day')) c.classList.toggle('on', c.dataset.d === d); }
    else if (look.mode === 'week') showToday();
    hooks.header();
    bar();
  }
  if (look.mode === 'dots') { agenda(true); $('#agenda').scrollTo({ top: 0, behavior: 'smooth' }); }
}

function setMode(mode) {
  if (mode === look.mode) return;
  finishSlide();
  look.mode = mode;
  if (isMonth()) look.month = mode;
  keep();
  render(true);
  hooks.header();
  animate($('#pager'), [{ opacity: 0, transform: 'scale(.98)' }, { opacity: 1, transform: 'none' }], 380);
}

/* ---------- The bar above the calendar ---------- */
let modes;
function bar() {
  modes.pick(isMonth() ? 'month' : look.mode);
  const here = look.mode === 'dots' ? day === D.today() : period(day) === period(D.today());
  $('#today').disabled = here;
  const flip = $('#flip'), dots = look.mode === 'dots';
  flip.hidden = !isMonth();
  if (flip.dataset.now !== look.mode) {
    flip.dataset.now = look.mode;
    flip.replaceChildren(icon(dots ? 'words' : 'dots'));
    flip.setAttribute('aria-label', dots ? 'Write plans on each day' : 'Show dots with plans below');
  }
  // One quiet line: a filter that is on, or else the nearest countdown.
  const line = $('#calline'), on = COLORS.filter(([c]) => !look.hide.includes(c));
  const next = look.mode === 'month' || look.mode === 'week' ? countdowns(events())[0] : null;
  line.hidden = !look.hide.length && !next;
  if (look.hide.length) {
    line.replaceChildren(h('span', null, on.length ? `Only ${on.map(([c]) => colorName(c)).join(', ')}` : 'All colors are hidden'), h('b', null, 'Show all'));
    line.onclick = () => { look.hide = []; keep(); render(true); };
  } else if (next) {
    line.replaceChildren(h('i', { '--c': colorVar(next.o.ev.c) }), h('span', null, h('b', null, next.left === 1 ? 'Tomorrow' : `${next.left} days`), next.left === 1 ? ` is ${next.o.ev.t}` : ` until ${next.o.ev.t}`));
    line.onclick = () => hooks.edit(S.get(next.o.ev.id));
  }
}

export function options() {
  const views = [['month', 'Month', 'words'], ['dots', 'Month with dots', 'dots'], ['week', 'Week', 'week'], ['day', 'Day', 'hours']];
  const jump = h('input', { type: 'date', value: day, 'aria-label': 'Go to a date', onchange: () => { if (jump.value) { closeSheet(); pick(jump.value); } } });
  const chips = h('div.swatches', { role: 'group', 'aria-label': 'Colors to show' }, COLORS.map(([c]) => h('button', { '--c': colorVar(c), role: 'checkbox', 'aria-checked': String(!look.hide.includes(c)), onclick: (e) => {
    const off = !look.hide.includes(c);
    look.hide = off ? [...look.hide, c] : look.hide.filter((x) => x !== c);
    e.currentTarget.setAttribute('aria-checked', String(!off));
    keep();
    buzz(5);
    render(true);
  } }, h('i'), h('span', null, colorName(c)))));
  sheet('Calendar', [
    h('div.views', { role: 'radiogroup', 'aria-label': 'View' }, views.map(([k, name, ic]) => h('button', { role: 'radio', 'aria-checked': String(k === look.mode), onclick: () => { closeSheet(); setMode(k); } }, icon(ic), name))),
    h('div.group', null, h('label.line', null, h('span', null, 'Go to a date'), jump)),
    h('h3', null, 'Show'), chips]);
}

/* ---------- Plans as rows ---------- */
export const REPEAT = { w: 'Every week', m: 'Every month', y: 'Every year' };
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
function countdowns(evs, skip = new Set()) {
  const now = D.today(), out = [];
  for (const ev of evs) {
    const start = ev.cd && !skip.has(ev.id) && nextStart(ev, now);
    if (start) out.push({ key: `${ev.id}@cd`, left: D.diff(now, start), o: { ev, start, day: start, n: 0, span: 0 } });
  }
  return out.sort((a, b) => a.left - b.left).slice(0, 3);
}

function eventRow(it) {
  const title = h('strong'), sub = h('small'), note = h('small'), shot = h('img.thumb', { alt: '' }), left = h('span.left');
  const face = h('button.face1', { onclick: () => { if (row.classList.contains('open')) closeRow(); else hooks.edit(S.get(it.o.ev.id)); } }, h('i'), left, h('div', null, title, sub, note), shot);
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
    sub.textContent = n != null ? D.fmt(it.o.start, LONG) : it.far ? `${dayLabel(it.o.start)} · ${when(it.o)}` : when(it.o);
    note.textContent = ev.n || '';
    note.hidden = !ev.n || it.far;
    row.classList.toggle('fresh', isLit(ev.id));
  };
  return row;
}
function mealLine(el, d) {
  const meal = Dinners.dinner(d);
  el.hidden = !meal;
  el.onclick = () => Dinners.edit(d);
  if (meal) el.replaceChildren(icon('fork'), h('span', null, meal.t));
}

// Below the dots: the picked day, countdowns, and what is coming up.
function agenda(still) {
  const evs = events(), list = D.eventsOn(evs, day), now = D.today();
  $('#dayname').textContent = day === now ? `Today, ${D.fmt(day, { weekday: 'long' })}` : D.fmt(day, LONG);
  rows($('#dayrows'), list.map((o) => ({ key: `${o.ev.id}@${day}`, o })), eventRow, still);
  $('#dayempty').hidden = !!list.length;
  mealLine($('#daymeal'), day);

  const seen = new Set(list.map((o) => o.ev.id));
  // Countdowns sit with today, where they get seen, and stay out of the way elsewhere.
  const ahead = day === now ? countdowns(evs, seen) : [];
  for (const a of ahead) seen.add(a.o.ev.id);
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

// Tapping a day in the written month opens that day.
let opened = null;
function daySheet(d) {
  const list = h('div.rows'), none = h('p', null, 'Nothing planned.'), meal = h('button.mealline');
  opened = (still) => {
    const now = D.eventsOn(events(), d);
    rows(list, now.map((o) => ({ key: `${o.ev.id}@${d}`, o })), eventRow, still);
    none.hidden = !!now.length;
    mealLine(meal, d);
  };
  sheet(D.fmt(d, { weekday: 'long', month: 'short', day: 'numeric' }), [meal, list, none,
    h('button.main', { onclick: () => hooks.edit(null, { s: d, e: d }) }, 'Add a plan'),
    h('button.plain', { onclick: () => { closeSheet(); day = d; setMode('day'); } }, 'See the whole day')], { closed: () => { opened = null; } });
  opened?.(true);
}

/* ---------- Drawing and touch ---------- */
export function render(still) {
  const cal = $('#cal');
  if (cal.dataset.mode !== look.mode) cal.dataset.mode = look.mode;
  bar();
  if (!sliding) panels();
  if (look.mode === 'dots') agenda(still);
  opened?.();
}
export function refreshDay() {
  if (D.today() === lastToday) return false;
  if (day === lastToday) day = D.today();
  lastToday = D.today();
  return true;
}

export function setup(given) {
  hooks = given;
  $('.dow').append(...Array.from({ length: 7 }, (_, i) => h('span', null, D.fmt(D.add('2023-01-01', i + D.firstWeekday), { weekday: 'short' }))));
  modes = seg([['day', 'Day'], ['week', 'Week'], ['month', 'Month']], 'month', (k) => {
    // From this month, week and day open on today.
    if (isMonth() && look.mode === 'month' && monthOf(day) === monthOf(D.today())) day = D.today();
    setMode(k === 'month' ? look.month : k);
  }, 'Calendar view');
  $('#calbar').prepend(modes);
  $('#today').addEventListener('click', () => pick(D.today()));
  $('#flip').addEventListener('click', () => { buzz(5); setMode(look.mode === 'dots' ? 'month' : 'dots'); });
  $('#track').addEventListener('click', (e) => {
    const b = e.target.closest('[data-d]');
    if (!b) return;
    buzz(5);
    if (b.classList.contains('cell')) daySheet(b.dataset.d); else pick(b.dataset.d);
  });
  // Older phones may scroll a clipped box to show what has focus, so undo that.
  $('#pager').addEventListener('scroll', (e) => { if (e.target === e.currentTarget) e.target.scrollLeft = e.target.scrollTop = 0; });
  let pulled = 0;
  drag($('#pager'), {
    start: () => { finishSlide(); pulled = 0; },
    move: ({ dx }) => { pulled = dx; $('#track').style.transform = `translateX(${-$('#pager').offsetWidth + dx}px)`; },
    end: ({ dx, vx }) => {
      const w = $('#pager').offsetWidth;
      slide(dx < -w * .3 || (vx < -.35 && dx < 0) ? 1 : dx > w * .3 || (vx > .35 && dx > 0) ? -1 : 0, pulled);
    },
  });
  // The written month fits as many plans as there is room for.
let tall = 0;
  new ResizeObserver(() => {
    const now = $('#pager').clientHeight;
    if (now === tall || sliding || look.mode !== 'month' || $('#app').hidden) return;
    tall = now;
    panels();
  }).observe($('#pager'));
}
