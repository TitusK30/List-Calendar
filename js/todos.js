// The to-do planner. A 'k' record is one thing to do: `s` is its day, if it has one,
// `st` its time, `w` who does it, `r` how it repeats, and `c` its category.
import * as D from './dates.js';
import * as S from './store.js';
import { parse } from './parse.js';
import { $, h, icon, field, clearable, toast, sheet, closeSheet, swipeRow, closeRow, hold, rows, reorder, party, animate, buzz, seg } from './ui.js';
import { colorVar, colorName, count, dayLabel, initial, datePill, removeWithUndo, isLit, light } from './common.js';
import { picker } from './cats.js';

let shell = { visible: () => false, render() {} };
let whose = '', showDone = false;

const REPEAT = { d: 'Every day', w: 'Every week', m: 'Every month', y: 'Every year' };
const all = () => S.all('k').filter((k) => k.t);
// A new phone gives someone a new id, so people are told apart by name.
const isMine = (k) => k.w && (k.w === `m_${S.me().dev}` || S.get(k.w)?.name?.toLowerCase() === S.me().name.toLowerCase());
const fits = (k) => !whose || !k.w || (whose === 'me') === !!isMine(k);
const order = (a, b) => (a.s || '9').localeCompare(b.s || '9') || (b.u || 0) - (a.u || 0) || (a.st || '99').localeCompare(b.st || '99') || a.ord - b.ord || a.id.localeCompare(b.id);
export const due = (d) => all().filter((k) => !k.got && k.s === d).sort(order);

// Steps are kept as one short text: [{ t: 'Clothes', g: 1 }, …].
function stepsOf(k) { try { return k?.sub ? JSON.parse(k.sub) : []; } catch { return []; } }
const packed = (steps) => (steps.length ? JSON.stringify(steps) : '');
const unfolded = new Set(); // to-dos showing their steps

function after(k) {
  const now = D.today(), from = k.s > now ? k.s : now;
  if (k.r === 'd') return D.add(from, 1);
  for (let i = 1; i <= 366; i++) { const d = D.add(from, i); if (D.occurrence({ s: k.s, e: k.s, r: k.r }, d) === d) return d; }
  return D.add(from, 1);
}
export function finish(id) {
  const k = S.get(id);
  if (!k.r) return S.set(id, { got: 1, at: Date.now() });
  // A repeating one moves on, and leaves a finished copy behind.
  const copy = S.newId('k'), next = after(k);
  S.batch(() => {
    S.set(copy, { t: k.t, c: k.c || '', w: k.w || '', s: k.s, ord: k.ord, got: 1, at: Date.now(), ...(k.sub && { sub: k.sub }) });
    S.set(id, { s: next, ...(k.sub && { sub: packed(stepsOf(k).map((x) => ({ ...x, g: 0 }))) }) });
  });
  const says = dayLabel(next);
  toast(`Done. Next one ${says === 'Tomorrow' ? 'tomorrow' : says}`, 'Undo', () => S.batch(() => { S.remove(copy); S.set(id, { s: k.s, ...(k.sub && { sub: k.sub }) }); }));
}
// Puts a to-do on another day, and offers the way back.
function shift(id, s) {
  const was = S.get(id).s;
  S.set(id, { s });
  buzz();
  const says = dayLabel(s);
  toast(`Moved to ${/^T/.test(says) && s <= D.add(D.today(), 1) ? says.toLowerCase() : says}`, 'Undo', () => S.set(id, { s: was }));
}

/* ---------- Rows ---------- */
function headRow(it) {
  const name = h('span'), n = h('small'), act = h('button', { onpointerdown: (e) => { if (!it.does) e.preventDefault(); }, onclick: () => it.act() });
  const row = h('div.shop.when', { role: 'heading', 'aria-level': '2' }, h('div', null, name, n), act);
  row.update = (next) => {
    it = next;
    row.classList.toggle('late', it.key === 'h:late');
    name.textContent = it.head;
    n.textContent = it.sub || '';
    act.hidden = !it.act;
    if (it.does) act.textContent = it.does;
    else if (!act.firstElementChild) act.replaceChildren(icon('plus'));
    act.classList.toggle('more', !it.does);
    act.setAttribute('aria-label', it.does || `Add to ${it.head}`);
  };
  return row;
}
function taskRow(it) {
  const text = h('span'), sub = h('small'), flag = h('i.urgent', { role: 'img', 'aria-label': 'Urgent' }, '!'), who = h('i.who');
  const tick = h('button.tick', { role: 'checkbox', onclick: toggle }, h('i', null, icon('check')));
  const name = h('button.name', { onclick: () => { if (row.classList.contains('open')) closeRow(); else edit(S.get(it.key)); } }, text, sub);
  const part = h('button.part', { onclick: () => { if (unfolded.has(it.key)) unfolded.delete(it.key); else unfolded.add(it.key); buzz(5); showSteps(true); } });
  const steps = h('div.steps');
  const face = h('div.face1', null, tick, name, part, flag, who, steps);
  const row = h('div.row.it.task', null, face);
  let wait;
  function toggle() {
    if (row.classList.contains('open')) return closeRow();
    if (wait) return;
    const on = !it.got, id = it.key, now = D.today();
    buzz();
    row.classList.toggle('got', on);
    // The last one for today is worth a little cheer.
    if (on && it.s && it.s <= now && !all().some((k) => k.id !== id && !k.got && k.s && k.s <= now && fits(k))) party(tick);
    wait = setTimeout(() => { wait = 0; if (on) finish(id); else S.set(id, { got: 0 }); row.classList.toggle('got', !!S.get(id).got); }, 420);
  }
  function showSteps(moving) {
    const list = stepsOf(it), open = unfolded.has(it.key) && !!list.length && !it.got;
    part.hidden = !list.length;
    part.replaceChildren(`${list.filter((x) => x.g).length}/${list.length}`, icon('down'));
    part.setAttribute('aria-expanded', String(open));
    part.setAttribute('aria-label', `${list.filter((x) => x.g).length} of ${list.length} steps done`);
    const from = steps.offsetHeight;
    steps.replaceChildren(...(open ? list.map((x, i) => h(`button.bit${x.g ? '.got' : ''}`, { role: 'checkbox', 'aria-checked': String(!!x.g), onclick: () => {
      buzz(5);
      S.set(it.key, { sub: packed(list.map((y, j) => (i === j ? { ...y, g: y.g ? 0 : 1 } : y))) });
    } }, h('i', null, icon('check')), h('span', null, x.t))) : []));
    steps.classList.toggle('on', open);
    if (moving) animate(steps, [{ height: `${from}px`, opacity: open ? 0 : 1 }, { height: `${steps.offsetHeight}px`, opacity: 1 }], 320);
  }
  const free = (e) => !e.target.closest('.del, .later') && !row.classList.contains('open'), listed = () => !!row.closest('#tasklist');
  const goes = () => (it.s && it.s <= D.today() ? D.add(D.today(), 1) : D.today());
  swipeRow(row, face, () => removeWithUndo(it.key, it.t), () => true, { right: { run: toggle }, ...(!it.got && { later: { label: () => dayLabel(goes()), run: () => shift(it.key, goes()) } }) });
  const open = () => edit(S.get(it.key));
  hold(row, open, (e) => free(e) && !listed());
  reorder(row, $('#taskscroll'), { accept: (e) => free(e) && listed(), tap: open, drop: (before, after, moved) => (moved ? dropped(it, before, after) : shell.render()) });
  row.update = (next) => {
    it = next;
    const late = !it.got && it.s && it.s < D.today(), sam = S.get(it.w)?.name;
    row.style.setProperty('--c', it.c ? colorVar(it.c) : 'color-mix(in srgb, var(--dim) 60%, transparent)');
    text.textContent = it.t;
    const date = it.got ? '' : it.hide && !late ? '' : it.s && dayLabel(it.s), time = !it.got && it.s && it.st && D.short(it.st);
    sub.replaceChildren(...[
      (date || time) && h(`span${late ? '.late' : ''}`, null, [date, time].filter(Boolean).join(', ')),
      it.c && h('span.cat', null, h('i'), colorName(it.c)),
      it.r && !it.got && h('span', null, REPEAT[it.r]),
      it.n && h('span.noted', null, it.n),
    ].filter(Boolean));
    sub.hidden = !sub.childNodes.length;
    flag.hidden = !it.u || !!it.got;
    who.hidden = !sam;
    who.textContent = initial(sam);
    who.classList.toggle('them', !!sam && !isMine(it));
    if (sam) who.title = sam;
    if (!wait) row.classList.toggle('got', !!it.got);
    tick.setAttribute('aria-checked', String(!!it.got));
    tick.setAttribute('aria-label', it.t);
    row.classList.toggle('fresh', isLit(it.key));
    showSteps();
  };
  return row;
}
// What is due on one day, for the calendar.
export const fill = (box, d, still) => rows(box, due(d).map((k) => ({ ...k, key: k.id, hide: true })), taskRow, still);

// Dropped under another heading, a to-do takes on that day.
let placed = new Map(), aimAt = () => {};
function dropped(it, before, after) {
  const part = (k) => (k?.startsWith('h:') ? k.slice(2) : placed.get(k)), near = (k) => (k && !k.startsWith('h:') ? S.get(k) : null);
  const to = part(before) || part(after), from = placed.get(it.key), now = D.today();
  let a = near(before), b = near(after);
  if (a && placed.get(a.id) !== to) a = null;
  if (b && placed.get(b.id) !== to) b = null;
  const s = to === from && !['week', 'later'].includes(to) ? it.s : { now, next: D.add(now, 1), any: '' }[to] ?? (a || b)?.s ?? it.s;
  if (it.r && !s) { toast('This one repeats, so it needs a day'); return shell.render(); }
  // Its place among the others counts only where nothing else decides it.
  const like = (k) => k && k.s === s && !!k.u === !!it.u && (k.st || '') === (it.st || '') && k;
  const change = {}, x = like(a), y = like(b);
  if (x || y) change.ord = !x ? y.ord - 1 : !y ? x.ord + 1 : (x.ord + y.ord) / 2;
  if (s === it.s) { if (x || y) S.set(it.key, change); else shell.render(); return; }
  const was = { s: it.s, ord: it.ord };
  S.set(it.key, { ...change, s });
  toast(s ? `Moved to ${dayLabel(s)}` : 'Moved to Anytime', 'Undo', () => S.set(it.key, was));
}

/* ---------- The page ---------- */
export function render() {
  const now = D.today(), still = !shell.visible(), list = all(), other = S.partner();
  const shared = !!other && list.some((k) => k.w && !k.got);
  if (!shared) whose = '';
  $('#whose').hidden = !shared;
  if (shared) $('#whose').name(other.name);
  const open = list.filter((k) => !k.got && fits(k)).sort(order);
  const done = list.filter((k) => k.got && fits(k)).sort((a, b) => b.at - a.at);
  const plus = (n) => D.add(now, n), fmt = (d) => D.fmt(d, { weekday: 'long', month: 'short', day: 'numeric' });
  const late = open.filter((k) => k.s && k.s < now);
  const parts = [
    ['late', 'Overdue', '', late, 'Move to today', () => move(late, now)],
    ['now', 'Today', fmt(now), open.filter((k) => k.s === now), '', () => aimAt(now)],
    ['next', 'Tomorrow', fmt(plus(1)), open.filter((k) => k.s === plus(1)), '', () => aimAt(plus(1))],
    ['week', 'Next 7 days', '', open.filter((k) => k.s > plus(1) && k.s <= plus(7))],
    ['later', 'Later', '', open.filter((k) => k.s > plus(7))],
    ['any', 'Anytime', '', open.filter((k) => !k.s), '', () => aimAt('')],
  ];
  const out = [];
  placed = new Map();
  for (const [id, head, sub, some, does, act] of parts) {
    if (!some.length) continue;
    out.push({ key: `h:${id}`, head, sub, does, act });
    for (const k of some) { placed.set(k.id, id); out.push({ ...k, key: k.id, hide: id === 'now' || id === 'next' }); }
  }
  rows($('#tasklist'), out, (it) => (it.head ? headRow(it) : taskRow(it)), still);

  const today = done.filter((k) => D.today(new Date(k.at)) === now).length, total = today + late.length + parts[1][3].length;
  $('#progress').hidden = !total;
  $('#progress span').textContent = today === total ? 'All done for today' : `${today} of ${total} done today`;
  $('#progress b').style.transform = `scaleX(${total ? today / total : 0})`;

  $('#taskempty').hidden = open.length > 0;
  $('#taskempty').classList.toggle('short', done.length > 0);
  $('#taskempty strong').textContent = done.length ? 'All done' : 'Nothing to do';
  $('#donehead').hidden = !done.length;
  $('#donehead b').textContent = String(done.length);
  $('#donehead').classList.toggle('on', showDone);
  $('#doneopen').setAttribute('aria-expanded', String(showDone));
  $('#cleartasks').hidden = !showDone;
  rows($('#taskdone'), showDone ? done.slice(0, 40).map((k) => ({ ...k, key: k.id })) : [], taskRow, still);
}
function move(some, to) {
  const was = some.map((k) => [k.id, k.s]);
  buzz();
  S.batch(() => { for (const [id] of was) S.set(id, { s: to }); });
  toast(`Moved ${count(was.length, 'to-do', 'to-dos')} to today`, 'Undo', () => S.batch(() => { for (const [id, s] of was) S.set(id, { s }); }));
}

/* ---------- One to-do ---------- */
export function edit(k, start = {}, back) {
  const v = { t: '', s: '', st: '', c: '', w: '', r: '', n: '', u: 0, ...start, ...k };
  const me = S.me(), other = S.partner();
  const title = field({ placeholder: 'What needs doing?', 'aria-label': 'To-do', value: v.t, maxLength: 200, enterkeyhint: 'done' });
  const note = field({ placeholder: 'Add a note', 'aria-label': 'Note', value: v.n, maxLength: 500, enterkeyhint: 'done' });
  const day = h('input', { type: 'date', value: v.s, 'aria-label': 'Day' }), time = h('input', { type: 'time', value: v.st, 'aria-label': 'Time' });
  const dayPill = datePill(day, (d) => (d ? dayLabel(d) : 'Pick a day')), timePill = datePill(time, (t) => (t ? D.short(t) : 'Pick a time'));
  const clear = (input, name) => h('button.round.small', { 'aria-label': name, onclick: () => { input.value = ''; input.dispatchEvent(new Event('change')); buzz(5); } }, icon('x'));
  const noDay = clear(day, 'Remove the day'), noTime = clear(time, 'Remove the time');
  const chips = h('div.chips.strip');
  const timeLine = h('div.line', null, h('span', null, 'Time'), timePill, noTime);
  const show = () => {
    noDay.hidden = !day.value;
    noTime.hidden = !time.value;
    timeLine.hidden = !day.value;
    chips.replaceChildren(...quick().slice(1).map(([d, name]) => h('button.chip', { 'aria-pressed': String(d === day.value), onclick: () => { day.value = d; day.dispatchEvent(new Event('change')); buzz(5); } }, name)));
  };
  day.addEventListener('change', show);
  time.addEventListener('change', show);
  show();
  const urgent = h('input.switch', { type: 'checkbox', role: 'switch', checked: !!v.u, 'aria-label': 'Urgent', onchange: () => buzz(5) });
  const mineNow = isMine(v) ? 'me' : v.w ? 'them' : '';
  let w = mineNow;
  const people = other && seg([['', 'Either'], ['me', me.name], ['them', other.name]], w, (x) => { w = x; }, 'Who');
  const repeat = seg([['', 'Once'], ['d', 'Daily'], ['w', 'Weekly'], ['m', 'Monthly']], v.r || '', (r) => {
    v.r = r;
    if (r && !day.value) { day.value = D.today(); day.dispatchEvent(new Event('change')); }
  }, 'Repeat');
  // Smaller things inside this one.
  let steps = stepsOf(v);
  const stepBox = h('div.steplist'), more = field({ placeholder: steps.length ? 'Add another step' : 'Add steps', 'aria-label': 'Add a step', maxLength: 80, enterkeyhint: 'next', autocapitalize: 'sentences' });
  const addStep = () => { const t = more.input.value.trim(); if (!t) return false; if (steps.length < 25) steps.push({ t, g: 0 }); more.input.value = ''; more.input.dispatchEvent(new Event('input')); drawSteps(); return true; };
  const drawSteps = () => stepBox.replaceChildren(...steps.map((x, i) => h('div.line', null,
    h(`button.bit${x.g ? '.got' : ''}`, { role: 'checkbox', 'aria-checked': String(!!x.g), onclick: () => { x.g = x.g ? 0 : 1; buzz(5); drawSteps(); } }, h('i', null, icon('check')), h('span', null, x.t)),
    h('button.round.small', { 'aria-label': `Remove ${x.t}`, onclick: () => { steps.splice(i, 1); buzz(5); drawSteps(); } }, icon('x')))));
  more.input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && addStep()) e.preventDefault(); });
  drawSteps();
  const save = h('button.main', { type: 'submit', form: 'taskform' }, 'Save');
  const ready = () => { save.disabled = !title.input.value.trim(); };
  title.input.addEventListener('input', ready);
  ready();
  sheet(k ? 'Edit to-do' : 'New to-do', h('form.stack', { id: 'taskform', onsubmit: (e) => {
    e.preventDefault();
    const t = title.input.value.trim();
    if (!t) return;
    addStep();
    closeSheet();
    const id = k?.id || S.newId('k');
    const who = w === mineNow ? v.w : w === 'me' ? `m_${me.dev}` : w ? other.id : '';
    S.set(id, { t, s: day.value, st: day.value ? time.value : '', c: v.c, w: who, r: day.value ? v.r : '', n: note.input.value.trim(), u: urgent.checked ? 1 : 0, sub: packed(steps), ...(!k && { got: 0, ord: Date.now() }) });
    buzz();
  } }, title.wrap, chips,
  h('div.group', null, h('div.line', null, h('span', null, 'Day'), dayPill, noDay), timeLine,
    h('label.line', null, h('i.urgent', { 'aria-hidden': 'true' }, '!'), h('span', null, 'Urgent'), urgent)),
  h('div.group.stepgroup', null, stepBox, more.wrap),
  picker(v.c, (c) => { v.c = c; }, true),
  people, repeat, note.wrap),
  { foot: [k && h('button.plain.soft.warn', { onclick: () => { closeSheet(); removeWithUndo(k.id, k.t); } }, 'Delete'), save], back });
}

/* ---------- Adding quickly ---------- */
// The days people reach for most.
function quick() {
  const now = D.today(), on = (w) => D.add(now, (w - D.weekday(now) + 7) % 7 || 7);
  const days = [['', 'Anytime'], [now, 'Today'], [D.add(now, 1), 'Tomorrow']];
  for (const d of [on(6), on(1)].sort()) if (!days.some(([x]) => x === d)) days.push([d, D.diff(now, d) < 7 ? D.fmt(d, { weekday: 'long' }) : dayLabel(d)]);
  return days;
}
function read(text) {
  const daily = /(^|\s)(every ?day|daily)(?=\s|$)/i, now = D.today(), often = daily.test(text), plain = often ? text.replace(daily, ' ').replace(/\s+/g, ' ').trim() : text;
  const p = parse(plain, now, now);
  if (!plain || (p && !p.title)) return null;
  if (!p) return often ? { t: plain, s: now, st: '', r: 'd' } : null;
  return { t: p.title, s: p.s, st: p.st || '', r: often ? 'd' : p.r };
}

export function setup(hooks) {
  shell = hooks;
  const form = $('#addtask'), box = $('#newtask'), strip = $('#whenstrip');
  $('.x', form).append(icon('x'));
  $('.go', form).append(icon('plus'));
  const showX = clearable(form, box);
  let s = '', ignore = '';
  const heard = () => (box.value && box.value !== ignore ? read(box.value.trim()) : null);
  const stay = (e) => e.preventDefault(); // keeps the keyboard up
  const draw = () => {
    strip.classList.toggle('on', document.activeElement === box || !!box.value);
    const p = heard();
    strip.firstChild.replaceChildren(
      ...(p ? [h('button.chip', { 'aria-pressed': 'true', 'aria-label': 'Keep the words as typed', onpointerdown: stay, onclick: () => { ignore = box.value; draw(); } }, [dayLabel(p.s), p.st && D.short(p.st), REPEAT[p.r]].filter(Boolean).join(', '), icon('x'))] : []),
      ...quick().map(([d, name]) => h('button.chip', { 'aria-pressed': String(!p && d === s), onpointerdown: stay, onclick: () => { if (p) ignore = box.value; s = d; buzz(5); draw(); } }, name)));
  };
  aimAt = (d) => { s = d; box.focus({ preventScroll: true }); draw(); };
  box.addEventListener('focus', draw);
  box.addEventListener('blur', () => { if (!box.value) s = ''; draw(); });
  box.addEventListener('input', draw);
  $('.go', form).addEventListener('pointerdown', stay);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = box.value.trim();
    if (!text) return box.blur();
    const p = heard(), id = S.newId('k');
    S.batch(() => S.set(id, { t: text, s, st: '', r: '', c: '', w: '', n: '', u: 0, got: 0, ord: Date.now(), ...p }), true);
    box.value = ignore = '';
    showX();
    draw();
    buzz(5);
    light([id], shell.render);
    setTimeout(() => $(`#tasklist [data-key="${id}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 80);
  });
  $('#taskscroll').addEventListener('pointerdown', (e) => { if (!e.target.closest('.more')) box.blur(); });

  const people = seg([['', 'Everyone'], ['me', 'Mine'], ['them', 'Theirs']], '', (x) => { whose = x; render(); animate($('#tasklist'), [{ opacity: 0 }, { opacity: 1 }], 260); }, 'Whose');
  $('#whose').append(people);
  $('#whose').name = (n) => { people.lastChild.textContent = n; };
  $('#taskempty').prepend(icon('todo'));
  $('#doneopen').append(icon('next'));
  $('#doneopen').addEventListener('click', () => { showDone = !showDone; render(); });
  $('#cleartasks').addEventListener('click', () => {
    const ids = all().filter((k) => k.got && fits(k)).map((k) => k.id);
    S.batch(() => ids.forEach(S.remove));
    toast(`Cleared ${count(ids.length, 'to-do', 'to-dos')}`, 'Undo', () => S.batch(() => ids.forEach(S.restore)));
  });
  draw();
}
