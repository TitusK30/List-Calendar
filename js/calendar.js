// The calendar page. Four ways to look at the same plans:
// 'month' writes them on each day, 'dots' marks days and lists the picked one below,
// 'week' stacks seven days, and 'day' lays one day out by the hour.
import * as D from './dates.js';
import * as S from './store.js';
import * as P from './photos.js';
import * as Dinners from './dinners.js';
import * as Cats from './cats.js';
import * as Todos from './todos.js';
import * as Weather from './weather.js';
import { $, h, icon, sheet, closeSheet, drag, carry, toast, swipeRow, closeRow, rows, animate, buzz, seg } from './ui.js';
import { cats, colorVar, colorName, dayLabel, removeWithUndo, isLit } from './common.js';

let hooks = { edit() {}, header() {}, photo() {} };
let day = D.today(), lastToday = day;
export const selected = () => day;

/* ---------- What to show, remembered on this phone ---------- */
const KEY = 'ours.view';
let look = { mode: 'month', month: 'month', hide: [] };
try { look = { ...look, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* use the defaults */ }
const keep = () => localStorage.setItem(KEY, JSON.stringify(look));
const isMonth = () => look.mode === 'month' || look.mode === 'dots';

const events = () => S.all('e').filter((e) => e.s && !look.hide.includes(e.c));
const dueOn = (d) => Todos.due(d).filter((k) => !look.hide.includes(k.c));
const taskColor = (k) => (k.c ? colorVar(k.c) : 'var(--dim)');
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

// `tight` is for when there is little room beside it.
export function title(tight) {
  const dim = (t) => h('span', null, t);
  if (isMonth()) return D.year(day) === D.year(D.today()) ? [D.fmt(day, { month: tight ? 'short' : 'long' })] : [D.fmt(day, { month: 'short' }), dim(String(D.year(day)))];
  if (look.mode === 'day') return [D.fmt(day, { weekday: 'short' }), dim(D.fmt(day, { month: 'short', day: 'numeric' }))];
  const a = weekOf(day), b = D.add(a, 6), same = D.month(a) === D.month(b);
  return [D.fmt(a, { month: 'short' }), dim(`${D.dom(a)} – ${same ? '' : D.fmt(b, { month: 'short' }) + ' '}${D.dom(b)}`)];
}

// Today's weather, always beside the title. The day view shows its own day's instead.
export function nowLine(el) {
  const w = Weather.badge(D.today());
  el.hidden = !w || look.mode === 'day';
  if (el.hidden) return;
  el.classList.toggle('ask', !Weather.isOn());
  el.setAttribute('aria-label', w.say);
  el.replaceChildren(...w.show);
  el.onclick = () => (Weather.isOn() ? daySheet(D.today()) : Weather.page());
}

/* ---------- Month with dots ---------- */
const cells = (d) => D.monthCells(D.year(d), D.month(d));
const dayName = (d, n) => `${D.fmt(d, LONG)}${n ? `, ${n} planned` : ''}`;
function dotsPanel(at, evs) {
  const now = D.today(), all = cells(at), week = weekOf(now), first = all.find((d) => d && weekOf(d) === week);
  // The band behind this week spans only the days that belong to the month.
  const from = all.indexOf(first), last = all.findLastIndex((d) => d && weekOf(d) === week);
  return h('div.month', null, first && h('i.band', { style: `grid-row:${Math.floor(from / 7) + 1};grid-column:${from % 7 + 1}/${last % 7 + 2}` }), all.map((d, i) => {
    if (!d) return null;
    const list = D.eventsOn(evs, d);
    const colors = [...new Set(list.map((o) => o.ev.c))].slice(0, 4);
    return h(`button.day${d === now ? '.now' : ''}${d === day ? '.on' : ''}`, { 'data-d': d, 'aria-label': dayName(d, list.length), style: `grid-row:${Math.floor(i / 7) + 1};grid-column:${i % 7 + 1}` },
      h('b', null, String(D.dom(d))), h('span.dots', null, colors.map((c) => h('i', { '--c': colorVar(c) }))));
  }));
}

/* ---------- Month with words ---------- */
const LINE = 19, HEAD = 28; // px for one plan, and for the date above them
// Lays one week out in lines, so a trip runs straight across its days.
function lanes(evs, from) {
  const open = new Map(), segs = [], perDay = [];
  for (let i = 0; i < 7; i++) {
    const list = D.eventsOn(evs, D.add(from, i));
    const tasks = dueOn(D.add(from, i));
    perDay.push(list.length + tasks.length);
    for (const o of [...list, ...tasks.map((k) => ({ ev: k, task: true, start: k.s, n: 0 }))]) {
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
// Long names on one day take a second line wherever that day has room for it.
const pen = document.createElement('canvas').getContext('2d');
function roomy(segs, perDay, fit, wide) {
  pen.font = `600 11.5px ${getComputedStyle(document.body).fontFamily}`;
  const left = perDay.map((n) => fit - n);
  for (const s of segs) {
    s.tall = s.from === s.to && !s.o.task && s.o.ev.t.includes(' ') && left[s.from] > 0 && pen.measureText(s.o.ev.t).width > wide - 10;
    if (s.tall) left[s.from]--;
  }
  const taken = [];
  for (const s of segs) {
    const clear = (l) => !taken[l]?.some((t) => t.from <= s.to && t.to >= s.from);
    let l = 0;
    while (!clear(l) || (s.tall && !clear(l + 1))) l++;
    for (let k = l; k <= l + (s.tall ? 1 : 0); k++) (taken[k] ??= []).push(s);
    s.row = l;
  }
  // If the second lines pushed anything out, every name goes back to one.
  if (segs.some((s) => s.lane < fit && s.row + (s.tall ? 2 : 1) > fit)) for (const s of segs) { s.tall = false; s.row = s.lane; }
}
function monthPanel(at, evs) {
  const first = weekOf(monthOf(at)), weeks = Math.ceil(cells(at).length / 7), now = D.today(), m = D.month(at);
  const week = weekOf(now), pager = $('#pager'), high = (pager.clientHeight || 520) / weeks, fit = Math.max(1, Math.floor((high - HEAD - 2) / LINE));
  return h('div.grid', null, Array.from({ length: weeks }, (_, w) => {
    const from = D.add(first, w * 7), { segs, perDay } = lanes(evs, from);
    roomy(segs, perDay, fit, (pager.clientWidth || 390) / 7);
    const shown = segs.filter((s) => s.row < fit);
    return h(`div.wk${from === week ? '.this' : ''}`, null,
      perDay.map((n, i) => {
        const d = D.add(from, i), more = n - shown.filter((s) => s.from <= i && s.to >= i).length;
        return h(`button.cell${d === now ? '.now' : d < now ? '.past' : ''}${D.month(d) === m ? '' : '.out'}${opened && d === day1 ? '.picked' : ''}`, { 'data-d': d, 'aria-label': dayName(d, n), style: `grid-column:${i + 1}` },
          h('b', null, String(D.dom(d))), more > 0 && h('small', null, `+${more}`));
      }),
      shown.map((s) => h(`span.chipev${s.tall ? '.tall' : ''}${s.o.n ? '.cont' : ''}${s.o.task ? '.todo' : ''}${D.month(D.add(from, s.to)) !== m && D.month(D.add(from, s.from)) !== m ? '.out' : ''}${D.add(from, s.to) < now ? '.past' : ''}${isLit(s.o.ev.id) ? '.glow' : ''}`, {
        'aria-hidden': 'true', 'data-id': s.o.ev.id, style: `grid-column:${s.from + 1}/${s.to + 2};grid-row:${s.row + 2}/span ${s.tall ? 2 : 1}`, '--c': s.o.task ? taskColor(s.o.ev) : colorVar(s.o.ev.c) }, h('span', null, s.o.ev.t))));
  }));
}

/* ---------- Week ---------- */
const clock = ({ ev, n, span }) => (ev.a || (n > 0 && n < span) ? '' : n === 0 ? D.short(ev.st) : `until ${D.short(ev.et)}`);
const taskLine = (k) => h('button.wmeal.wtask', { '--c': taskColor(k), 'data-id': k.id, onclick: () => Todos.edit(S.get(k.id)) }, h('i'), h('span', null, k.t), k.st && h('small', null, D.short(k.st)));
function weekPanel(at, evs) {
  const from = weekOf(at), now = D.today();
  return h('div.weekview.scroll', null, Array.from({ length: 7 }, (_, i) => {
    const d = D.add(from, i), list = D.eventsOn(evs, d), meal = Dinners.dinner(d), tasks = dueOn(d);
    return h(`div.wday${d === now ? '.now' : d < now ? '.past' : ''}`, { 'data-d': d },
      h('button.wdate', { 'aria-label': dayName(d, list.length), onclick: (e) => { day = d; setMode('day', e.currentTarget); } }, h('small', null, D.fmt(d, { weekday: 'short' })), h('b', null, String(D.dom(d))), Weather.small(d)),
      h('div.wlist', null,
        list.map((o) => h(`button.wev${isLit(o.ev.id) ? '.glow' : ''}`, { '--c': colorVar(o.ev.c), 'data-id': o.ev.id, onclick: () => planCard(o) }, h('span', null, o.ev.t), h('small', null, clock(o)))),
        tasks.map(taskLine),
        meal && h('button.wmeal', { onclick: () => Dinners.edit(d) }, icon('fork'), h('span', null, meal.t)),
        h('button.wadd', { 'aria-label': `Add to ${D.fmt(d, LONG)}`, onclick: () => hooks.edit(null, { s: d, e: d }) }, !list.length && !meal && !tasks.length && icon('plus'))));
  }));
}

/* ---------- Day, by the hour ---------- */
const HOUR = 58;
const mins = (t) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
// Seven days with their dots, to hop between.
function weekStrip(at, evs, onpick) {
  const now = D.today();
  return h('div.strip7', null, Array.from({ length: 7 }, (_, i) => {
    const d = D.add(weekOf(at), i), any = D.eventsOn(evs, d);
    return h(`button.day${d === now ? '.now' : ''}${d === at ? '.on' : ''}`, { 'data-d': d, 'aria-label': dayName(d, any.length), onclick: onpick && (() => onpick(d)) },
      onpick && h('small', null, D.fmt(d, { weekday: 'narrow' })), h('b', null, String(D.dom(d))),
      h('span.dots', null, [...new Set(any.map((o) => o.ev.c))].slice(0, 4).map((c) => h('i', { '--c': colorVar(c) }))));
  }));
}
const skyLine = (d) => { const c = Weather.card(d); return c && h('div.skyline', null, c); };
function dayPanel(at, evs) {
  const list = D.eventsOn(evs, at), now = D.today(), meal = Dinners.dinner(at), tasks = dueOn(at);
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
  Array.from({ length: 23 }, (_, i) => h('span.hour', { style: `top:${(i + 1) * HOUR}px` }, D.short(`${String(i + 1).padStart(2, '0')}:00`))),
  blocks.map((b) => h(`button.block${isLit(b.o.ev.id) ? '.glow' : ''}${b.b - b.a < 45 ? '.slim' : ''}`, {
    style: `top:${b.a / 60 * HOUR + 1}px;height:${(b.b - b.a) / 60 * HOUR - 2}px;left:calc(60px + (100% - 60px) * ${b.col / b.cols});width:calc((100% - 60px) / ${b.cols} - 4px)`,
    '--c': colorVar(b.o.ev.c), 'data-id': b.o.ev.id, onclick: () => planCard(b.o),
  }, h('strong', null, b.o.ev.t), h('small', null, when(b.o)))),
  at === now && h('i.nowline', { style: `top:${nowMins() / 60 * HOUR}px` }, h('b', null, D.time(hhmm(nowMins())).replace(/\s?[AP]M$/i, ''))));
  const view = h('div.dayview', null, weekStrip(at, evs), skyLine(at),
    (whole.length > 0 || meal || tasks.length > 0) && h('div.whole', null,
      whole.map((o) => h('button.wev', { '--c': colorVar(o.ev.c), onclick: () => planCard(o) }, h('span', null, o.ev.t), h('small', null, when(o)))),
      tasks.map(taskLine),
      meal && h('button.wmeal', { onclick: () => Dinners.edit(at) }, icon('fork'), h('span', null, meal.t))),
    h('div.scroll.hours', null, board));
  view.start = blocks.length ? Math.max(Math.min(blocks[0].a, at === now ? nowMins() : 1440), at === now ? nowMins() - 2 * 60 : 0) : at === now ? nowMins() : 8 * 60;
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
const aim = (view) => {
  if (view.matches('.weekview')) { const row = $('.now', view); if (row) view.scrollTop = row.offsetTop + row.offsetHeight > view.offsetTop + view.clientHeight - 110 ? row.offsetTop - view.offsetTop : 0; }
  const s = $('.hours', view); if (s) s.scrollTop = Math.max(0, (view.start - 50) / 60 * HOUR); };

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

// `from` is what was tapped, so the new view grows out of it.
function setMode(mode, from) {
  if (mode === look.mode) return;
  finishSlide();
  const box = $('#pager').getBoundingClientRect(), at = from?.getBoundingClientRect();
  look.mode = mode;
  if (isMonth()) look.month = mode;
  keep();
  render(true);
  hooks.header();
  animate($('#pager'), [{ opacity: 0, transform: `scale(${at ? .86 : .97})` }, { opacity: 1, transform: 'none' }], 420);
  $('#pager').style.transformOrigin = at ? `${at.left + at.width / 2 - box.left}px ${at.top + at.height / 2 - box.top}px` : '';
}

/* ---------- The bar above the calendar ---------- */
let modes;
function bar() {
  modes.pick(isMonth() ? 'month' : look.mode);
  const here = look.mode === 'dots' ? day === D.today() : period(day) === period(D.today());
  const today = $('#today');
  if (today.hidden !== here) {
    today.hidden = here;
    if (!here) animate(today, [{ opacity: 0, transform: 'scale(.7)' }, { opacity: 1, transform: 'none' }], 320);
  }
  const flip = $('#flip'), dots = look.mode === 'dots';
  flip.hidden = !isMonth();
  if (flip.dataset.now !== look.mode) {
    flip.dataset.now = look.mode;
    flip.replaceChildren(icon(dots ? 'words' : 'dots'));
    flip.setAttribute('aria-label', dots ? 'Write plans on each day' : 'Show dots with plans below');
  }
  // This week's column of today stands out in the names of the days.
  const names = $('.dow').children, there = isMonth() ? monthOf(day) === monthOf(D.today()) : weekOf(day) === weekOf(D.today());
  for (let i = 0; i < 7; i++) names[i].classList.toggle('now', there && (D.weekday(D.today()) - D.firstWeekday + 7) % 7 === i);
  // One quiet line: a filter that is on, or else the nearest countdown.
  const line = $('#calline'), on = cats().filter(({ c }) => !look.hide.includes(c));
  const next = look.mode === 'month' || look.mode === 'week' ? countdowns(events())[0] : null;
  line.hidden = !look.hide.length && !next;
  if (look.hide.length) {
    line.replaceChildren(h('span', null, on.length ? `Only ${on.map((x) => x.name).join(', ')}` : 'Everything is hidden'), h('b', null, 'Show all'));
    line.onclick = () => { look.hide = []; keep(); render(true); };
  } else if (next) {
    line.replaceChildren(h('i', { '--c': colorVar(next.o.ev.c) }), h('span', null, h('b', null, next.left === 1 ? 'Tomorrow' : `${next.left} days`), next.left === 1 ? ` is ${next.o.ev.t}` : ` until ${next.o.ev.t}`));
    line.onclick = () => planCard(next.o);
  }
}

export function options() {
  const views = [['month', 'Month', 'words'], ['dots', 'Dots', 'dots'], ['week', 'Week', 'week'], ['day', 'Day', 'hours']];
  // A year of months to jump around in.
  let year = D.year(day);
  const months = h('div.months'), now = D.today();
  const draw = () => months.replaceChildren(
    h('div.year', null, h('button.round', { 'aria-label': 'Year before', onclick: () => turn(-1) }, icon('back')), h('b', null, String(year)), h('button.round', { 'aria-label': 'Year after', onclick: () => turn(1) }, icon('next'))),
    h('div.twelve', null, Array.from({ length: 12 }, (_, m) => {
      const d = D.make(year, m, 1);
      return h(`button${d === monthOf(now) ? '.now' : ''}`, { 'aria-label': D.fmt(d, { month: 'long', year: 'numeric' }), 'aria-current': d === monthOf(day) ? 'true' : null, onclick: () => {
        closeSheet();
        if (monthOf(day) !== d) pick(d === monthOf(now) ? now : d);
      } }, D.fmt(d, { month: 'short' }));
    })));
  const turn = (n) => {
    year += n;
    draw();
    buzz(5);
    animate($('.twelve', months), [{ opacity: 0, transform: `translateX(${n * 26}px)` }, { opacity: 1, transform: 'none' }], 320);
  };
  draw();
  const chips = h('div.swatches', { role: 'group', 'aria-label': 'Categories to show' }, cats().map(({ c }) => h('button', { '--c': colorVar(c), role: 'checkbox', 'aria-checked': String(!look.hide.includes(c)), onclick: (e) => {
    const off = !look.hide.includes(c);
    look.hide = off ? [...look.hide, c] : look.hide.filter((x) => x !== c);
    e.currentTarget.setAttribute('aria-checked', String(!off));
    keep();
    buzz(5);
    render(true);
  } }, h('i'), h('span', null, colorName(c)))));
  sheet('Calendar', [
    h('div.views', { role: 'radiogroup', 'aria-label': 'View' }, views.map(([k, name, ic]) => h('button', { role: 'radio', 'aria-checked': String(k === look.mode), onclick: () => { closeSheet(); setMode(k); } }, icon(ic), name))),
    months, h('div.gothead', null, h('h3', null, 'Show'), h('button.pill', { onclick: () => Cats.manage(options) }, 'Edit categories')), chips,
    h('div.group', null, h('button.line', { onclick: () => Weather.page(options) }, h('span', null, 'Weather'), h('span.val', null, Weather.label()), h('span.go2', null, icon('next'))))]);
}

/* ---------- Plans as rows ---------- */
export const REPEAT = { w: 'Every week', m: 'Every month', y: 'Every year' };
function when(o) {
  const { ev } = o, bits = [];
  if (o.span) bits.push(`Day ${o.n + 1} of ${o.span + 1}`);
  if (ev.a) { if (!o.span) bits.push('All day'); }
  else if (!o.span) bits.push(D.range(ev.st, ev.et));
  else if (o.n === 0) bits.push(`from ${D.short(ev.st)}`);
  else if (o.n === o.span) bits.push(`until ${D.short(ev.et)}`);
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
  const face = h('button.face1', { onclick: () => { if (row.classList.contains('open')) closeRow(); else planCard(it.o, opened && day1); } }, h('i'), left, h('div', null, title, sub, note), shot);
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
  Todos.fill($('#daytasks'), day, still);
  $('#dayempty').hidden = !!list.length || !!Todos.due(day).length;
  mealLine($('#daymeal'), day);
  $('#daysky').replaceChildren(...[Weather.card(day)].filter(Boolean));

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

// The week that holds the year's first Thursday is week 1.
function weekNumber(d) {
  const thursday = D.add(weekOf(d), (4 - D.firstWeekday + 7) % 7);
  return Math.floor(D.diff(D.make(D.year(thursday), 0, 1), thursday) / 7) + 1;
}
const mark = (d) => { for (const c of document.querySelectorAll('#track .cell')) c.classList.toggle('picked', c.dataset.d === d); };

// Tapping a day in the written month opens that day.
let opened = null, day1 = '';
function daySheet(d) {
  day1 = d;
  const far = D.diff(D.today(), d), sky = h('div.sky'), list = h('div.rows'), todo = h('div.rows'), none = h('div.calm', null, h('p', null, far < 0 ? 'Nothing was planned.' : 'A free day. Nothing planned yet.')), meal = h('button.mealline');
  const strip = h('div.hop'), to = (n) => { buzz(5); daySheet(D.add(d, n)); animate($('.hop'), [{ opacity: 0, transform: `translateX(${n > 0 ? 40 : -40}px)` }, { opacity: 1, transform: 'none' }], 340); };
  drag(strip, { move: ({ dx }) => { strip.style.transform = `translateX(${dx * .5}px)`; }, end: ({ dx, vx }) => { strip.style.transform = ''; if (Math.abs(dx) > 60 || Math.abs(vx) > .35) to(dx < 0 ? 7 : -7); } });
  const away = far === 0 ? 'Today' : far === 1 ? 'Tomorrow' : far === -1 ? 'Yesterday' : far > 0 ? `In ${far} days` : `${-far} days ago`;
  const mine = (still) => {
    const evs = events(), now = D.eventsOn(evs, d);
    strip.replaceChildren(weekStrip(d, evs, (to) => { if (to !== d) { buzz(5); daySheet(to); } }));
    rows(list, now.map((o) => ({ key: `${o.ev.id}@${d}`, o })), eventRow, still);
    Todos.fill(todo, d, still);
    sky.replaceChildren(...[Weather.card(d, () => daySheet(d))].filter(Boolean));
    none.hidden = !!now.length || !!Todos.due(d).length || !!Dinners.dinner(d);
    mealLine(meal, d);
  };
  sheet(D.fmt(d, { weekday: 'long', month: 'short', day: 'numeric' }), [h('p.away', null, `${away} · Week ${weekNumber(d)}`), strip, sky, meal, list, todo, none,
    h('div.twobtn.wide', null, h('button.main', { onclick: () => hooks.edit(null, { s: d, e: d }, null, () => daySheet(d)) }, 'Add a plan'), h('button.plain.soft', { onclick: () => Todos.edit(null, { s: d }) }, 'Add a to-do')),
    h('button.plain', { onclick: () => { closeSheet(); day = d; setMode('day'); } }, 'See it by the hour')], { closed: () => { if (opened === mine) { opened = null; mark(''); } } });
  opened = mine;
  mark(d);
  opened(true);
}

/* ---------- One plan, to read ---------- */
// The first day from today on that a repeating plan falls on.
export const nextDay = (ev) => { const now = D.today(), on = D.occurrence(ev, now); return on || nextStart(ev, now) || ''; };
// Opens a plan's card from somewhere else, with a way back to it.
export function card(id, back) {
  const ev = S.get(id);
  planCard({ ev, start: nextDay(ev) || ev.s, span: Math.max(0, D.diff(ev.s, ev.e || ev.s)), n: 0 }, back);
}
function planCard(o, from) {
  const ev = S.get(o.ev.id);
  if (!ev || ev.del) return;
  const back = typeof from === 'function' ? from : from ? () => daySheet(from) : null, now = D.today();
  const end = D.add(o.start, o.span), start = o.start > now ? o.start : nextStart(ev, now);
  const left = start ? D.diff(now, start) : 0, photos = (ev.ph || '').split(',').filter(Boolean);
  const fact = (ic, big, small) => h('div.fact', null, icon(ic), h('div', null, h('strong', null, big), small && h('small', null, small)));
  const away = o.start <= now && end >= now ? 'Today' : left && start === o.start ? (left === 1 ? 'Tomorrow' : `In ${left} days`) : '';
  const long = (d) => D.fmt(d, { ...LONG, ...(D.year(d) !== D.year(now) && { year: 'numeric' }) });
  sheet(ev.t, [
    h('div.leafrow', { '--c': colorVar(ev.c) },
      h('div.leaf', { 'aria-hidden': 'true' }, h('small', null, D.fmt(o.start, { month: 'short' })), h('b', null, String(D.dom(o.start)))),
      h('div', null, h('strong', null, o.span ? `${D.fmt(o.start, { weekday: 'short', month: 'short', day: 'numeric' })} – ${D.fmt(end, { weekday: 'short', month: 'short', day: 'numeric' })}` : long(o.start)),
        h('span', null, ev.a ? 'All day' : D.range(ev.st, ev.et)),
        h('small', null, h('i'), [colorName(ev.c), away].filter(Boolean).join(' · ')))),
    end >= now && Weather.on(o.start) && Weather.card(o.start, () => planCard(o, from)),
    (ev.r || ev.n) && h('div.facts', { '--c': colorVar(ev.c) },
      ev.r && fact('again', REPEAT[ev.r]),
      ev.n && fact('note', ev.n)),
    photos.length > 0 && h(`div.shots${photos.length > 1 ? '.many' : ''}`, null, photos.map((id) => h('button', { 'aria-label': 'View photo', onclick: () => hooks.photo(id) }, P.show(h('img', { alt: '' }), id)))),
    h('button.plain.soft', { onclick: () => { const { id, del, cd, ...same } = S.get(ev.id); hooks.edit(null, same, null, () => planCard(o, from)); } }, 'Make a copy'),
  ], { back, foot: [
    h('button.plain.soft.warn', { onclick: () => { closeSheet(); removeWithUndo(ev.id, ev.t); } }, 'Delete'),
    h('button.main', { onclick: () => hooks.edit(S.get(ev.id), null, null, () => planCard(o, from)) }, 'Edit')] });
}

/* ---------- Holding a plan to move it ---------- */
const SNAP = 15; // minutes
const hhmm = (n) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
// The last match wins, because a day's box runs on underneath the weeks below it.
const under = (q, x, y) => [...document.querySelectorAll(`#track > :nth-child(2) ${q}`)].reverse().find((el) => {
  const r = el.getBoundingClientRect();
  return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
});
function save(ev, change, text) {
  const was = Object.fromEntries(Object.keys(change).map((k) => [k, ev[k]]));
  S.set(ev.id, change);
  toast(text, 'Undo', () => S.set(ev.id, was));
}
const moving = {
  grab(target, x, y) {
    const cell = under({ month: '.cell', dots: '.day', week: '.wday', day: '.none' }[look.mode], x, y);
    const el = look.mode === 'dots' ? null : under(look.mode === 'month' ? '.chipev' : look.mode === 'week' ? ':is(.wev, .wtask)' : '.block', x, y);
    if (!el) {
      const d = cell?.dataset.d;
      if (d) hooks.edit(null, { s: d, e: d });
      return null;
    }
    const ev = S.get(el.dataset.id);
    if (ev.r) { toast('This one repeats. Tap it to change it'); return null; }
    finishSlide();
    if (look.mode === 'day') {
      if (ev.e > ev.s) return null;
      const a = mins(ev.st), long = Math.max(0, mins(ev.et || ev.st) - a);
      return { ev, a, long, to: a };
    }
    const ghost = h('div.ghost', { '--c': ev.id[0] === 'k' ? taskColor(ev) : colorVar(ev.c) }, ev.t);
    document.body.append(ghost);
    const load = { ev, ghost, from: cell.dataset.d, to: cell.dataset.d };
    moving.move(load, { x, y });
    animate(ghost, [{ opacity: 0, scale: .7 }, { opacity: 1, scale: 1 }], 260);
    return load;
  },
  move(l, { x, y, dy }) {
    if (!l.ghost) {
      const to = Math.max(0, Math.min(1439 - l.long, Math.round((l.a + dy / HOUR * 60) / SNAP) * SNAP));
      const el = $(`#track > :nth-child(2) .block[data-id="${l.ev.id}"]`);
      if (!el) return;
      if (to !== l.to) buzz(4);
      l.to = to;
      el.classList.add('held');
      el.style.top = `${to / 60 * HOUR + 1}px`;
      $('small', el).textContent = D.range(hhmm(to), hhmm(to + l.long));
      return;
    }
    l.ghost.style.transform = `translate(${Math.max(8, Math.min(innerWidth - l.ghost.offsetWidth - 8, x - l.ghost.offsetWidth / 2))}px, ${y - 62}px)`;
    const cell = under(look.mode === 'month' ? '.cell' : '.wday', x, y);
    if (cell && cell.dataset.d !== l.to) { l.to = cell.dataset.d; buzz(4); }
    for (const c of document.querySelectorAll('#track .cell, #track .wday')) c.classList.toggle('over', c === cell);
  },
  drop(l, at) {
    if (l.ghost) {
      for (const c of document.querySelectorAll('#track .over')) c.classList.remove('over');
      const a = animate(l.ghost, [{ opacity: 1 }, { opacity: 0, scale: .8 }], 180);
      a.onfinish = a.oncancel = () => l.ghost.remove();
      const n = at ? D.diff(l.from, l.to) : 0;
      if (n) save(l.ev, { s: D.add(l.ev.s, n), ...(l.ev.id[0] === 'e' && { e: D.add(l.ev.e || l.ev.s, n) }) }, `Moved to ${dayLabel(D.add(l.ev.s, n))}`);
    } else if (at && l.to !== l.a) save(l.ev, { st: hhmm(l.to), et: hhmm(l.to + l.long) }, `Moved to ${D.short(hhmm(l.to))}`);
    else panels();
  },
};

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
  Weather.setup(() => { if (!$('#app').hidden) { render(true); hooks.header(); } });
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
  carry($('#pager'), moving);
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
