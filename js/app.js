import * as D from './dates.js';
import * as S from './store.js';
import * as P from './photos.js';
import * as Lists from './lists.js';
import * as Todos from './todos.js';
import * as Cats from './cats.js';
import * as Backup from './backup.js';
import * as Notify from './notify.js';
import * as Weather from './weather.js';
import * as Dinners from './dinners.js';
import * as Us from './us.js';
import * as Cal from './calendar.js';
import { parse } from './parse.js';
import { apply as applyLook } from './looks.js';
import { $, h, icon, field, toast, sheet, closeSheet, closePopup, sheetOpen, popupOpen, closeRow, reordering, animate, buzz, seg, setup } from './ui.js';
import { cats, datePill, initial, count, dayLabel, removeWithUndo, light } from './common.js';

let tab = 'cal';

/* ---------- Header and tabs ---------- */
function header() {
  const t = $('#title');
  if (tab === 'cal') t.replaceChildren(...Cal.title(), icon('down'));
  else t.replaceChildren(...{ tasks: ['To do'], meals: ['Dinners'], list: ['Lists', icon('down')] }[tab]);
  t.setAttribute('aria-label', tab === 'cal' ? `${t.textContent}. Change view` : tab === 'list' ? 'All your lists' : 'Back to top');

  $('#now').replaceWith(h('button', { id: 'now', hidden: true }));
  if (tab === 'cal') Cal.nowLine($('#now'));

  const mine = S.me().name, other = S.partner()?.name;
  $('#people').replaceChildren(
    h('span.face', null, initial(mine)),
    other ? h('span.face', null, initial(other)) : h('span.face.ghost', null, icon('plus')),
  );
  fitTitle();
}
// Long dates get smaller letters rather than running into what is beside them.
function fitTitle() {
  const t = $('#title');
  t.style.fontSize = '';
  const room = t.parentNode.clientWidth, need = t.scrollWidth;
  if (room && need > room) t.style.fontSize = `${Math.floor(parseFloat(getComputedStyle(t).fontSize) * room / need * 2) / 2}px`;
}
addEventListener('resize', fitTitle);
// New lettering is a new width, so what was measured is measured again.
let restyled;
addEventListener('restyle', () => { cancelAnimationFrame(restyled); restyled = requestAnimationFrame(() => { if (!$('#app').hidden) { Cal.render(true); fitTitle(); } }); });

// One quiet line under the title when the other person has been busy.
function news() {
  const n = Us.newsCount(), bar = $('#news'), other = S.partner();
  const on = n > 0 && !!other;
  if (on) $('#newstext').textContent = `${other.name} changed ${count(n, 'thing')}`;
  bar.classList.toggle('on', on);
  bar.inert = !on;
}
const TABS = ['cal', 'tasks', 'meals', 'list'];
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
  $('#plus').setAttribute('aria-label', { cal: 'Add to calendar', tasks: 'Add a to-do', meals: 'Plan the next dinner', list: 'Add to the list' }[tab]);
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

/* ---------- Adding and editing plans ---------- */
// `start` fills in a new plan, and `saved` runs once it is kept.
function editEvent(ev, start, saved, back) {
  const fresh = !ev;
  const soonHour = `${String(Math.min(20, Math.max(8, new Date().getHours() + 1))).padStart(2, '0')}:00`;
  const v = { t: '', c: cats()[0].c, s: Cal.selected(), e: Cal.selected(), a: 1, st: soonHour, et: '', r: '', n: '', cd: 0, ph: '', ...start, ...ev };
  // A plan with no end is kept as ending the moment it starts.
  let open = (!fresh || !!start?.t) && !v.a && (v.e || v.s) === v.s && (!v.et || v.et === v.st);
  if (open) v.et = '';
  v.et ||= `${String(Math.min(23, +v.st.slice(0, 2) + 1)).padStart(2, '0')}:${v.st.slice(3)}`;

  const title = field({ placeholder: fresh ? 'Dinner with Mom Friday at 6' : 'What’s happening?', 'aria-label': 'Title', value: v.t, maxLength: 200, enterkeyhint: 'done' });
  const note = field({ placeholder: 'Add a note', 'aria-label': 'Note', value: v.n, maxLength: 500, enterkeyhint: 'done' });
  const save = h('button.main', { type: 'submit', form: 'planform' }, fresh ? 'Add to calendar' : 'Save');
  const ready = () => { save.disabled = !title.input.value.trim(); };
  title.input.addEventListener('input', ready);
  ready();

  const swatches = Cats.picker(v.c, (c) => { v.c = c; });

  const sd = h('input', { type: 'date', value: v.s, 'aria-label': 'Start date', required: true });
  const st = h('input', { type: 'time', value: v.st, 'aria-label': 'Start time' });
  const ed = h('input', { type: 'date', value: v.e || v.s, 'aria-label': 'End date', required: true });
  const et = h('input', { type: 'time', value: v.et, 'aria-label': 'End time' });
  const readDay = (d) => (d === D.today() ? 'Today' : d === D.add(D.today(), 1) ? 'Tomorrow' : D.fmt(d, { month: 'short', day: 'numeric', ...(D.year(d) === D.year(D.today()) ? { weekday: 'short' } : { year: 'numeric' }) }));
  const time = (t) => (t ? D.short(t) : '');
  const pills = [datePill(sd, (d) => (d ? readDay(d) : '')), datePill(st, time), datePill(ed, (d) => (d ? readDay(d) : '')), datePill(et, time)];
  const mins = (t) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
  const hm = (n) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
  // Moving the start carries the end along, so the length stays the same.
  sd.addEventListener('change', () => {
    if (!sd.value) sd.value = v.s;
    ed.value = D.add(sd.value, Math.max(0, D.diff(v.s, ed.value)));
    v.s = sd.value;
    refresh();
  });
  ed.addEventListener('change', () => { if (!ed.value || ed.value < sd.value) ed.value = sd.value; refresh(); });
  st.addEventListener('change', () => {
    if (!st.value) st.value = v.st;
    const len = Math.max(0, mins(et.value || st.value) - mins(v.st));
    if (ed.value === sd.value) et.value = hm(Math.min(1439, mins(st.value) + len));
    v.st = st.value;
    refresh();
  });
  // How long it lasts, in one tap.
  const lasts = h('div.lasts', { role: 'group', 'aria-label': 'How long' });
  const long = () => {
    lasts.hidden = all.checked || ed.value !== sd.value;
    const now = open ? 0 : mins(et.value || st.value) - mins(st.value);
    lasts.replaceChildren(...[[30, '30 min'], [60, '1 hr'], [90, '1½ hr'], [120, '2 hr'], [180, '3 hr']].filter(([n]) => mins(st.value) + n < 1440).map(([n, name]) => h('button.chip', { 'aria-pressed': String(n === now), onclick: () => {
      open = false;
      et.value = hm(mins(st.value) + n);
      times();
      buzz(5);
    } }, name)));
  };
  et.addEventListener('change', () => long());
  const refresh = () => { pills.forEach((p) => p.show()); long(); };
  const noEnd = h('button.round.small', { 'aria-label': 'Remove the end time', onclick: () => { open = true; times(); buzz(5); } }, icon('x'));
  const ends = h('div.line.whenline', null, h('span', null, 'Ends'), pills[2], pills[3], noEnd);
  const addEnd = h('button.line.addend', { onclick: () => {
    open = false;
    ed.value = sd.value;
    et.value = hm(Math.min(1439, mins(st.value) + 60));
    refresh();
    times();
    buzz(5);
    animate(ends, [{ opacity: 0 }, { opacity: 1 }], 260);
  } }, h('span', null, 'Add an end time'), icon('plus'));
  const times = () => {
    pills[1].hidden = pills[3].hidden = noEnd.hidden = all.checked;
    ends.hidden = open && !all.checked;
    addEnd.hidden = !ends.hidden;
    refresh();
  };
  const all = h('input.switch', { type: 'checkbox', role: 'switch', checked: !!v.a, onchange: () => { times(); buzz(5); }, 'aria-label': 'All day' });
  times();

  const repeat = seg([['', 'Once'], ['w', 'Weekly'], ['m', 'Monthly'], ['y', 'Yearly']], v.r || '', (r) => { v.r = r; }, 'Repeat');

  /* Just say it: days and times in the title fill in the fields below. */
  let said = null, ignore = '';
  const base = { s: v.s, e: v.e, a: v.a, r: v.r, st: v.st, et: v.et };
  const heard = h('div.heard', { hidden: true });
  const fill = (p) => {
    v.s = sd.value = p.s; ed.value = p.e;
    all.checked = !!p.a;
    open = false;
    if (!p.a) { v.st = st.value = p.st; et.value = p.et; }
    v.r = p.r; repeat.pick(p.r);
    times();
    refresh();
  };
  const listen = () => {
    const text = title.input.value, p = fresh && text !== ignore ? parse(text, D.today(), base.s) : null;
    const was = said;
    said = p?.title ? p : null;
    if (said) {
      if (JSON.stringify({ ...was, title: 0 }) !== JSON.stringify({ ...said, title: 0 })) fill(said);
      const bits = [dayLabel(said.s) + (said.e !== said.s ? ` to ${dayLabel(said.e)}` : ''), !said.a && D.time(said.st), Cal.REPEAT[said.r]].filter(Boolean);
      heard.replaceChildren(h('span', null, h('b', null, said.title), bits.join(' · ')),
        h('button.round.small', { 'aria-label': 'Keep the words as typed', onclick: () => { ignore = title.input.value; listen(); } }, icon('x')));
    } else if (was) fill(base);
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
    const none = open && !all.checked, s = sd.value || v.s, end = !none && ed.value > s ? ed.value : s;
    let stop = (!none && et.value) || st.value;
    if (end === s && stop < st.value) stop = st.value;
    const id = ev?.id || S.newId('e');
    closeSheet();
    if (saved) go('cal');
    Cal.reveal(v.c);
    if (tab === 'cal' && s !== Cal.selected() && !D.occurrence({ ...v, s, e: end }, Cal.selected())) Cal.pick(s);
    S.set(id, { t, c: v.c, s, e: end, a: all.checked ? 1 : 0, st: st.value, et: stop, r: v.r, n: note.input.value.trim(), cd: cd.checked ? 1 : 0, ph: ids.join(',') });
    if (ids.length) P.flush().then((e) => { if (e === 'full') toast('The shared photo space is full'); });
    saved?.();
    buzz();
  };

  // What most plans don't need stays folded away until it is used.
  const extra = h('div.stack', { hidden: !(v.r || v.cd || v.n || v.ph) },
    repeat, h('div.group', null, h('label.line', null, icon('flag'), h('span', null, 'Count down to it'), cd)), note.wrap, shots);
  const more = h('button.plain.soft.unfold', { 'aria-expanded': String(!extra.hidden), onclick: () => {
    const open = extra.hidden;
    buzz(5);
    more.setAttribute('aria-expanded', String(open));
    extra.hidden = !open;
    if (!open) return;
    animate(extra, [{ opacity: 0, transform: 'translateY(-10px)' }, { opacity: 1, transform: 'none' }], 340);
    const body = more.closest('.body');
    body.scrollBy({ top: more.getBoundingClientRect().top - body.getBoundingClientRect().top - 8, behavior: 'smooth' });
  } }, 'Repeat, note, photo', icon('down'));

  sheet(fresh ? 'New plan' : 'Edit plan', h('form.stack', { id: 'planform', onsubmit: submit, noValidate: true },
    title.wrap, heard, swatches,
    h('div.group', null,
      h('label.line', null, h('span', null, 'All day'), all),
      h('div.line.whenline', null, h('span', null, 'Starts'), pills[0], pills[1]),
      ends, addEnd, lasts),
    more, extra),
  {
    focus: fresh && !v.t ? title.input : null, back,
    foot: [!fresh && h('button.plain.soft.warn', { onclick: () => { closeSheet(); removeWithUndo(ev.id, ev.t); } }, 'Delete'), save],
  });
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
    } }, f.wrap, btn), h('button.plain', { onclick: () => Backup.welcomeStep(show, name) }, 'Restore a backup'));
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
  Cal.render();
  Todos.render();
  Dinners.render();
  Lists.render();
  header();
  news();
}

function open() {
  $('#app').hidden = false;
  render();
}

setup();
applyLook();
$('[data-tab=cal]').append(icon('cal'), 'Calendar');
$('[data-tab=tasks]').append(icon('todo'), 'To do');
$('[data-tab=meals]').append(icon('fork'), 'Dinners');
$('[data-tab=list]').append(icon('bag'), 'Lists');
$('#plus').append(icon('plus'));
$('#newsclear').append(icon('x'));
$('#add .x').append(icon('x'));
$('#add .go').append(icon('plus'));
place();
document.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => go(b.dataset.tab)));
$('#plus').addEventListener('click', () => (tab === 'cal' ? editEvent() : tab === 'meals' ? Dinners.planNext() : $(tab === 'tasks' ? '#newtask' : '#additem').focus({ preventScroll: true })));
$('#people').addEventListener('click', Us.people);
$('#title').addEventListener('click', () => (tab === 'cal' ? Cal.options() : tab === 'list' ? Lists.overview() : $({ tasks: '#taskscroll', meals: '#mealscroll' }[tab]).scrollTo({ top: 0, behavior: 'smooth' })));
$('#newsopen').addEventListener('click', Us.whatsNew);
$('#newsclear').addEventListener('click', S.clearNews);

// Opens the page a change lives on.
function show(id) {
  const r = S.get(id);
  if (id[0] === 'e') { go('cal'); if (r?.s && !r.del) Cal.pick(r.r ? D.today() : r.s); }
  else if (id[0] === 'k') go('tasks');
  else if (id[0] === 'd') go('meals');
  else if (id[0] === 'j') Us.dateJar();
  else { Lists.openFor(id); go('list'); }
}
Lists.setup({ visible: () => tab === 'list', render });
Todos.setup({ visible: () => tab === 'tasks', render });
Dinners.setup({ visible: () => tab === 'meals' });
Us.setup({ plan: (start, saved) => editEvent(null, start, saved), show });

Cal.setup({ edit: editEvent, header, photo: Us.viewer });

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
Backup.welcomeBack();
if (S.me().ready) { Weather.follow(); Notify.refresh(); setTimeout(Notify.askAgain, 1200); }

// A tapped notification opens what it is about, once it has reached this phone.
let going = '';
function follow(id) {
  if (!id || !S.me().ready) return;
  going = '';
  closePopup();
  closeSheet();
  if (id === 'today') { go('cal'); Cal.pick(D.today()); }
  else if (!/^[eikl]_[a-z0-9]+$/.test(id)) return;
  else if (!S.get(id)) { going = id; S.sync(); }
  else if (id[0] === 'l') Us.greet();
  else show(id);
}
S.onChange(({ touched }) => { if (going && touched) { const id = going; going = ''; if (S.get(id)) follow(id); } });
const asked = new URLSearchParams(location.search).get('go');
if (asked) { history.replaceState(null, '', location.pathname); follow(asked); }
navigator.serviceWorker?.addEventListener('message', (e) => follow(e.data?.go));
navigator.serviceWorker?.startMessages?.();
S.start();

document.addEventListener('visibilitychange', () => {
  if (document.hidden || !S.me().ready) return;
  Notify.refresh();
  Weather.follow();
  if (Cal.refreshDay()) { if (!sheetOpen()) Cal.finishSlide(); open(); }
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
