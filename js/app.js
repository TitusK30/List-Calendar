import * as D from './dates.js';
import * as S from './store.js';
import { $, h, icon, field, clearable, toast, sheet, closeSheet, sheetOpen, drag, swipeRow, closeRow, rows, reorder, reordering, animate, buzz, setup } from './ui.js';

const COLORS = [['green', 'Us'], ['sky', 'Work'], ['amber', 'Home'], ['coral', 'Health'], ['violet', 'Fun'], ['slate', 'Other']];
const colorVar = (c) => `var(--${COLORS.some(([k]) => k === c) ? c : 'slate'})`;
const colorName = (c) => S.get(`c_${c}`)?.name || COLORS.find(([k]) => k === c)[1];

let tab = 'cal';
let day = D.today(), lastToday = day;
let view = { y: D.year(day), m: D.month(day) };
let glow = new Set();

/* ---------- Header and tabs ---------- */
function header() {
  const t = $('#title');
  if (tab === 'cal') t.replaceChildren(D.fmt(D.make(view.y, view.m, 1), { month: 'long' }) + ' ', h('span', null, String(view.y)));
  else t.replaceChildren('Buy list');
  const away = day !== D.today();
  $('#today').classList.toggle('off', !away);
  $('#today').inert = !away;

  const mine = S.me().name, other = S.partner()?.name;
  $('#people').replaceChildren(
    h('span.face', null, initial(mine)),
    other ? h('span.face', null, initial(other)) : h('span.face.ghost', null, icon('plus')),
  );
}
const initial = (n) => ([...(n || '').trim()][0] || '♥').toUpperCase();

function go(next) {
  if (next === tab) return;
  tab = next;
  closeRow();
  document.activeElement?.blur();
  for (const id of ['cal', 'list']) { $('#' + id).classList.toggle('off', id !== tab); $('#' + id).inert = id !== tab; }
  for (const b of document.querySelectorAll('[data-tab]')) b.setAttribute('aria-selected', b.dataset.tab === tab);
  $('#thumb').style.transform = tab === 'list' ? 'translateX(100%)' : '';
  $('#plus').setAttribute('aria-label', tab === 'cal' ? 'Add to calendar' : 'Add to buy list');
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
function dayLabel(d) {
  const n = D.diff(D.today(), d);
  if (n === 0) return 'Today';
  if (n === 1) return 'Tomorrow';
  if (n === -1) return 'Yesterday';
  return D.fmt(d, { weekday: n > 0 && n < 7 ? 'long' : 'short', ...(n > 0 && n < 7 ? {} : { month: 'short', day: 'numeric' }) });
}

function eventRow(it) {
  const title = h('strong'), sub = h('small'), note = h('small');
  const face = h('button.face1', { onclick: () => { if (row.classList.contains('open')) closeRow(); else editEvent(S.get(it.o.ev.id)); } }, h('i'), h('div', null, title, sub, note));
  const row = h('div.row.ev', null, face);
  swipeRow(row, face, () => removeWithUndo(it.o.ev.id, it.o.ev.t));
  row.update = (next) => {
    it = next;
    const { ev } = it.o;
    row.style.setProperty('--c', colorVar(ev.c));
    title.textContent = ev.t;
    sub.textContent = it.far ? `${dayLabel(it.o.start)} · ${when(it.o)}` : when(it.o);
    note.textContent = ev.n || '';
    note.hidden = !ev.n || it.far;
    row.classList.toggle('fresh', glow.has(ev.id));
  };
  return row;
}

function agenda(still) {
  const evs = events(), list = D.eventsOn(evs, day);
  $('#dayname').textContent = D.diff(D.today(), day) ? D.fmt(day, { weekday: 'long', month: 'long', day: 'numeric' }) : `Today, ${D.fmt(day, { weekday: 'long' })}`;
  rows($('#dayrows'), list.map((o) => ({ key: `${o.ev.id}@${day}`, o })), eventRow, still);
  $('#dayempty').textContent = list.length ? '' : 'Nothing planned.';
  $('#dayempty').hidden = !!list.length;

  const soon = [], seen = new Set(list.map((o) => o.ev.id));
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

function seg(options, value, onpick, label) {
  const thumb = h('i');
  const el = h('div.seg', { '--n': options.length, role: 'radiogroup', 'aria-label': label }, thumb);
  const show = (v) => {
    thumb.style.transform = `translateX(${options.findIndex(([k]) => k === v) * 100}%)`;
    el.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-checked', options[i][0] === v));
  };
  el.append(...options.map(([k, text]) => h('button', { role: 'radio', onclick: () => { show(k); onpick(k); buzz(5); } }, text)));
  show(value);
  return el;
}

function editEvent(ev) {
  const fresh = !ev;
  const soonHour = `${String(Math.min(20, Math.max(8, new Date().getHours() + 1))).padStart(2, '0')}:00`;
  const v = { t: '', c: 'green', s: day, e: day, a: 1, st: soonHour, et: '', r: '', n: '', ...ev };
  v.et ||= `${String(Math.min(23, +v.st.slice(0, 2) + 1)).padStart(2, '0')}:${v.st.slice(3)}`;

  const title = field({ placeholder: 'What’s happening?', 'aria-label': 'Title', value: v.t, maxLength: 200, enterkeyhint: 'done' });
  const note = field({ placeholder: 'Note', 'aria-label': 'Note', value: v.n, maxLength: 500, enterkeyhint: 'done' });
  const save = h('button.main', { type: 'submit' }, fresh ? 'Add to calendar' : 'Save');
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

  const submit = (e) => {
    e.preventDefault();
    const t = title.input.value.trim();
    if (!t) return;
    const s = sd.value || v.s, end = ed.value && ed.value > s ? ed.value : s;
    let stop = et.value || st.value;
    if (end === s && stop < st.value) stop = st.value;
    const id = ev?.id || S.newId('e');
    closeSheet();
    if (tab === 'cal' && s !== day && !D.occurrence({ ...v, s, e: end }, day)) pick(s);
    S.set(id, { t, c: v.c, s, e: end, a: all.checked ? 1 : 0, st: st.value, et: stop, r: v.r, n: note.input.value.trim() });
    buzz();
  };

  sheet(fresh ? 'New plan' : 'Edit plan', h('form', { onsubmit: submit, noValidate: true, style: 'display:grid;gap:14px' },
    title.wrap, swatches,
    h('div.group', null,
      h('label.line', null, h('span', null, 'All day'), all),
      h('div.line', null, h('span', null, 'Starts'), sd, st),
      h('div.line', null, h('span', null, 'Ends'), ed, et)),
    seg([['', 'Once'], ['w', 'Weekly'], ['m', 'Monthly'], ['y', 'Yearly']], v.r || '', (r) => { v.r = r; }, 'Repeat'),
    note.wrap, save,
    !fresh && h('button.plain.warn', { onclick: () => { closeSheet(); removeWithUndo(ev.id, ev.t); } }, 'Delete')),
  { focus: fresh ? title.input : null });
}

function removeWithUndo(id, name) {
  S.remove(id);
  toast(`Deleted ${name}`, 'Undo', () => S.restore(id));
}

/* ---------- Buy list ---------- */
const items = () => S.all('i').filter((i) => i.t);
const todo = () => items().filter((i) => !i.got).sort((a, b) => a.ord - b.ord || a.id.localeCompare(b.id));
const done = () => items().filter((i) => i.got).sort((a, b) => b.at - a.at || a.id.localeCompare(b.id));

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
    const got = !it.got;
    buzz();
    // Let the tick land before the row moves away.
    row.classList.toggle('got', got);
    wait = setTimeout(() => {
      wait = 0;
      const top = todo()[0];
      S.set(it.key, got ? { got: 1, at: Date.now() } : { got: 0, ord: top ? top.ord - 1 : 0 });
    }, 380);
  }
  swipeRow(row, face, () => removeWithUndo(it.key, it.t));
  reorder(row, grip, $('#listscroll'), (before, after, moved) => {
    if (moved) {
      const a = S.get(before)?.ord, b = S.get(after)?.ord;
      S.set(it.key, { ord: a == null ? b - 1 : b == null ? a + 1 : (a + b) / 2 });
    } else render();
  });
  row.update = (next) => {
    it = next;
    text.textContent = it.t;
    if (!wait) row.classList.toggle('got', !!it.got);
    tick.setAttribute('aria-checked', !!it.got);
    tick.setAttribute('aria-label', it.t);
    row.classList.toggle('fresh', glow.has(it.key));
  };
  return row;
}

function list() {
  const a = todo(), b = done();
  const hidden = tab !== 'list';
  rows($('#todo'), a.map((i) => ({ ...i, key: i.id })), itemRow, hidden);
  rows($('#done'), b.map((i) => ({ ...i, key: i.id })), itemRow, hidden);
  $('#gothead').hidden = !b.length;
  const none = $('#listempty');
  none.hidden = a.length > 0;
  none.replaceChildren(icon(b.length ? 'check' : 'bag'), h('strong', null, b.length ? 'All done' : 'Nothing to buy'));
}

function addItem(text) {
  const t = text.trim();
  if (!t) return;
  const top = todo()[0], ord = top ? top.ord - 1 : 0;
  const same = items().find((i) => i.t.toLowerCase() === t.toLowerCase());
  if (same && !same.got) toast(`${same.t} is already on the list`);
  else if (same) S.set(same.id, { got: 0, ord });
  else S.set(S.newId('i'), { t, ord, got: 0 });
  buzz(5);
  $('#listscroll').scrollTo({ top: 0, behavior: 'smooth' });
}

function editItem(it) {
  const f = field({ value: it.t, 'aria-label': 'Item', maxLength: 200, enterkeyhint: 'done' });
  sheet('Edit item', h('form', { style: 'display:grid;gap:14px', onsubmit: (e) => {
    e.preventDefault();
    const t = f.input.value.trim();
    closeSheet();
    if (t) S.set(it.id, { t });
  } }, f.wrap, h('button.main', { type: 'submit' }, 'Save'),
  h('button.plain.warn', { onclick: () => { closeSheet(); removeWithUndo(it.id, it.t); } }, 'Delete')), { focus: f.input });
}

/* ---------- The two of you ---------- */
const PROBLEM = {
  off: 'Linking isn’t switched on yet. It’s coming very soon.',
  code: 'That code didn’t work. Check it, or ask for a new one.',
  slow: 'Too many tries. Wait ten minutes, then try again.',
};
const problem = (e) => PROBLEM[e.code] || 'Can’t connect right now. Check your internet and try again.';

function statusText() {
  const { state, at } = S.status, n = S.pending();
  if (state === 'off') return 'Saved on this phone';
  if (state === 'gone') return 'This phone was unlinked. Enter a new join code.';
  if (state === 'offline') return n ? 'Offline. Your changes will send later.' : 'Offline';
  return at && !n ? 'Up to date' : 'Updating…';
}

function people() {
  const me = S.me(), other = S.partner();
  const line = (text, val, fn) => h('button.line', { onclick: fn }, h('span', null, text), val && h('span.val', null, val), icon('next'));
  sheet(other ? `${me.name} & ${other.name}` : 'The two of you', [
    h('div.pair', { 'aria-hidden': 'true' }, h('span.face', null, initial(me.name)), other ? h('span.face', null, initial(other.name)) : h('span.face.ghost', null, '?')),
    h('p.center', null, statusText()),
    !other && h('button.main', { onclick: invite }, 'Get a join code'),
    h('div.group', null,
      other && line('Join code', '', invite),
      line('Enter a code', '', () => enterCode()),
      line('Color names', '', colorNames),
      line('Your name', me.name, rename)),
    leaveButton(),
  ]);
}

function leaveButton() {
  let sure = false;
  return h('button.plain.warn', { onclick: (e) => {
    if (!sure) { sure = true; e.currentTarget.textContent = 'Tap again to erase this phone’s copy'; return; }
    S.leave();
    location.reload();
  } }, 'Unlink this phone');
}

function invite() {
  const box = h('button.code', { 'aria-live': 'polite' }, '······', h('small', null, 'Getting your code'));
  const share = h('button.main', { disabled: true }, 'Send it');
  const err = h('p.error.center');
  sheet('Join code', [h('p', null, 'Your partner opens the app on their phone, taps “I have a code” and types this in.'), box, share, err]);
  S.inviteCode().then(({ code, expires }) => {
    const pretty = `${code.slice(0, 3)} ${code.slice(3)}`;
    const until = new Date(expires);
    const clock = until.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    box.replaceChildren(pretty, h('small', null, `Works until ${until.toDateString() === new Date().toDateString() ? 'today' : 'tomorrow'}, ${clock}`));
    animate(box, [{ transform: 'scale(.95)' }, { transform: 'none' }]);
    const copy = () => navigator.clipboard?.writeText(code).then(() => toast('Code copied'), () => {});
    box.onclick = copy;
    share.disabled = false;
    const url = location.origin + location.pathname;
    const text = `Our shared calendar and buy list:\n${url}\n\n1. Open it in Safari, tap Share, then Add to Home Screen.\n2. Open the new app and enter this code: ${code}`;
    share.onclick = () => (navigator.share ? navigator.share({ text }).catch(() => {}) : copy());
  }, (e) => { box.hidden = share.hidden = true; err.textContent = problem(e); });
}

function codeForm(onjoined) {
  const f = field({ placeholder: 'ABC 234', 'aria-label': 'Join code', maxLength: 9, autocapitalize: 'characters', spellcheck: false, enterkeyhint: 'go' }, '.codein');
  const btn = h('button.main', { type: 'submit', disabled: true }, 'Link us');
  const err = h('p.error.center', { role: 'alert' });
  const clean = () => f.input.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
  f.input.addEventListener('input', () => { btn.disabled = clean().length !== 6; err.textContent = ''; });
  const form = h('form', { style: 'display:grid;gap:14px', onsubmit: async (e) => {
    e.preventDefault();
    if (btn.disabled) return;
    btn.disabled = true;
    btn.textContent = 'Linking…';
    try { await S.join(clean()); await onjoined(); }
    catch (x) {
      err.textContent = problem(x);
      animate(f.wrap, [0, -9, 8, -5, 3, 0].map((x) => ({ transform: `translateX(${x}px)` })), 380);
    }
    btn.disabled = false;
    btn.textContent = 'Link us';
  } }, f.wrap, btn, err);
  return { form, input: f.input };
}
const linked = () => { const o = S.partner(); toast(o ? `You’re linked with ${o.name}` : 'You’re linked'); };

function enterCode() {
  const { form, input } = codeForm(() => { closeSheet(); linked(); });
  sheet('Enter a code', [h('p', null, 'What’s already on this phone comes with you.'), form], { focus: input });
}

function colorNames() {
  sheet('Color names', [h('div.group', null, COLORS.map(([c]) => {
    const f = field({ value: colorName(c), 'aria-label': `${c} name`, maxLength: 20, enterkeyhint: 'done' }, '.line.label');
    f.wrap.prepend(h('i', { '--c': colorVar(c) }));
    f.input.addEventListener('change', () => S.set(`c_${c}`, { name: f.input.value.trim() }));
    f.input.addEventListener('keydown', (e) => { if (e.key === 'Enter') f.input.blur(); });
    return f.wrap;
  })), h('button.main', { onclick: closeSheet }, 'Done')]);
}

function rename() {
  const f = field({ value: S.me().name, 'aria-label': 'Your name', maxLength: 30, enterkeyhint: 'done' });
  sheet('Your name', h('form', { style: 'display:grid;gap:14px', onsubmit: (e) => {
    e.preventDefault();
    if (f.input.value.trim()) S.setName(f.input.value);
    closeSheet();
  } }, f.wrap, h('button.main', { type: 'submit' }, 'Save')), { focus: f.input });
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
    show(art(), h('h1', null, 'One calendar and buy list, for two'), h('form', { style: 'display:grid;gap:14px', onsubmit: (e) => {
      e.preventDefault();
      if (!f.input.value.trim()) return;
      const n = f.input.value.trim();
      f.input.blur();
      link(n);
    } }, f.wrap, btn));
  };
  const link = (n) => show(art(), h('h1', null, `Hi ${n}`), h('p', null, 'Whoever goes first starts it. The other one joins with a code.'),
    h('button.main', { onclick: () => { S.setName(n); enter(); invite(); } }, 'Start ours'),
    h('button.plain.soft', { onclick: () => code(n) }, 'I have a code'));
  const code = (n) => {
    const { form, input } = codeForm(async () => { S.setName(n); await S.sync(); enter(); linked(); });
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
  list();
  header();
}

function open() {
  $('#app').hidden = false;
  if (D.today() !== lastToday) { if (day === lastToday) day = D.today(); lastToday = D.today(); view = { y: D.year(day), m: D.month(day) }; }
  render();
}

setup();
$('.dow').append(...Array.from({ length: 7 }, (_, i) => h('span', null, D.fmt(D.add('2023-01-01', i + D.firstWeekday), { weekday: 'short' }))));
$('[data-tab=cal]').append(icon('cal'), 'Calendar');
$('[data-tab=list]').append(icon('bag'), 'Buy list');
$('#plus').append(icon('plus'));
$('#add .x').append(icon('x'));
$('#add .go').append(icon('plus'));
$('#list').classList.add('off');
$('#list').inert = true;
$('[data-tab=cal]').setAttribute('aria-selected', 'true');
$('[data-tab=list]').setAttribute('aria-selected', 'false');
document.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => go(b.dataset.tab)));
$('#plus').setAttribute('aria-label', 'Add to calendar');
$('#plus').addEventListener('click', () => (tab === 'cal' ? editEvent() : $('#additem').focus({ preventScroll: true })));
$('#people').addEventListener('click', people);
$('#today').addEventListener('click', () => pick(D.today()));
$('#title').addEventListener('click', () => (tab === 'cal' ? pick(D.today()) : $('#listscroll').scrollTo({ top: 0, behavior: 'smooth' })));
$('#track').addEventListener('click', (e) => { const b = e.target.closest('.day'); if (b) { buzz(5); pick(b.dataset.d); } });

const showX = clearable($('#add'), $('#additem'));
$('#add .go').addEventListener('pointerdown', (e) => e.preventDefault());
$('#add').addEventListener('submit', (e) => {
  e.preventDefault();
  const box = $('#additem');
  if (!box.value.trim()) return box.blur();
  addItem(box.value);
  box.value = '';
  showX();
});
$('#listscroll').addEventListener('pointerdown', () => $('#additem').blur());
$('#clear').addEventListener('click', () => {
  const ids = done().map((i) => i.id);
  ids.forEach(S.remove);
  toast(`Cleared ${ids.length} ${ids.length === 1 ? 'item' : 'items'}`, 'Undo', () => ids.forEach(S.restore));
});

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
S.onChange(({ touched, first, error }) => {
  if (error === 'full') toast('This phone is out of space');
  if (!S.me().ready || $('#app').hidden) return;
  if (touched === undefined) return render();
  if (!touched.size) return header();
  const other = S.partner();
  const news = [...touched].filter((id) => /^[ie]_/.test(id));
  if (hadPartner) glow = new Set(news);
  render();
  glow = new Set();
  if (other && !hadPartner) { if (!sheetOpen() || $('.code')) { closeSheet(); linked(); } }
  else if (first && news.length && other && !sheetOpen()) toast(`${other.name} made ${news.length} ${news.length === 1 ? 'change' : 'changes'}`);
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
      if (document.hidden) { if (stale && !sheetOpen()) location.reload(); } else r.update().catch(() => {});
    });
  }).catch(() => {});
}
navigator.storage?.persist?.().catch(() => {});
