// Everything about the two of you: love notes, the date night jar, memories,
// what's new, color themes, and linking phones.
import * as D from './dates.js';
import * as S from './store.js';
import * as P from './photos.js';
import { THEMES, BACKGROUNDS, ACCENTS, current, apply, tokens, eventColors, nameOf } from './looks.js';
import { $, h, icon, field, toast, sheet, closeSheet, sheetOpen, popup, closePopup, popupOpen, swipeRow, animate, buzz, seg } from './ui.js';
import { COLORS, colorVar, colorName, initial, count, dayLabel, dayOf, removeWithUndo } from './common.js';

let shell = { plan() {}, show() {} };
export const setup = (hooks) => { shell = hooks; };
const partnerName = () => S.partner()?.name || 'your partner';

/* ---------- Main sheet ---------- */
function statusText() {
  const { state, at } = S.status, n = S.pending();
  if (state === 'off') return 'Saved on this phone';
  if (state === 'gone') return 'This phone was unlinked. Enter a new join code.';
  if (state === 'offline') return n ? 'Offline. Your changes will send later.' : 'Offline';
  return at && !n ? 'Up to date' : 'Updating…';
}
const line = (ic, text, val, fn) => h('button.line', { onclick: fn }, ic && icon(ic), h('span', null, text), val && h('span.val', null, val), h('span.go2', null, icon('next')));

export function people() {
  const me = S.me(), other = S.partner(), ideas = jar().length;
  sheet(other ? `${me.name} & ${other.name}` : 'The two of you', [
    h('div.pair', { 'aria-hidden': 'true' }, h('span.face', null, initial(me.name)), other ? h('span.face', null, initial(other.name)) : h('span.face.ghost', null, '?')),
    h('p.center', null, statusText()),
    !other && h('button.main', { onclick: invite }, 'Get a join code'),
    h('div.group.icons', null,
      line('heart', 'Love notes', '', notes),
      line('jar', 'Date night jar', ideas ? String(ideas) : '', dateJar),
      line('photo', 'Memories', '', memories)),
    h('div.group.icons', null,
      line('palette', 'Colors', nameOf(current()), looks),
      line('phones', 'Names and phones', '', phones)),
  ]);
}

function phones() {
  sheet('Names and phones', [
    h('div.group', null,
      line('', 'Your name', S.me().name, rename),
      line('', 'Join code', '', invite),
      line('', 'Enter a code', '', enterCode)),
    leaveButton(),
  ]);
}

/* ---------- Love notes ---------- */
const mine = (n) => n.by === S.me().dev || (n.n || '').toLowerCase() === S.me().name.toLowerCase();
const allNotes = () => S.all('l').filter((n) => n.t).sort((a, b) => b.at - a.at);

export function greet() {
  if (popupOpen() || sheetOpen() || document.hidden || document.activeElement?.matches('input, textarea')) return;
  const n = allNotes().filter((x) => !mine(x) && !x.seen).at(-1);
  if (!n) return;
  const heart = h('div.beat', null, icon('heart'));
  buzz(20);
  popup(`A note from ${n.n}`, [heart, h('p.notetext', null, n.t), h('p.from', null, n.n),
    h('button.main', { onclick: closePopup }, 'Close'),
    h('button.plain', { onclick: () => { closePopup(); notes(); } }, 'Write back')],
  () => { S.set(n.id, { seen: 1 }); setTimeout(greet, 450); });
}

function notes() {
  const f = field({ multi: true, placeholder: `Say something sweet to ${partnerName()}`, 'aria-label': 'Your note', maxLength: 600 }, '.area');
  const btn = h('button.main', { type: 'submit', disabled: true }, 'Leave note');
  f.input.addEventListener('input', () => { btn.disabled = !f.input.value.trim(); });
  const list = allNotes().slice(0, 30);
  sheet('Love notes', [
    h('form.stack', { onsubmit: (e) => {
      e.preventDefault();
      const t = f.input.value.trim();
      if (!t) return;
      S.set(S.newId('l'), { t, by: S.me().dev, n: S.me().name, at: Date.now(), seen: 0 });
      closeSheet();
      toast(`${S.partner()?.name || 'Your partner'} will see it when they open the app`);
    } }, f.wrap, btn),
    list.length > 0 && h('div.rows', null, list.map((n) => {
      const face = h('div.face1', null, h('div', null, h('span', null, n.t), h('small', null, `${mine(n) ? 'You' : n.n} · ${dayLabel(dayOf(n.at))}${mine(n) && n.seen ? ' · Seen' : ''}`)));
      const row = h('div.row.letter' + (mine(n) ? '' : '.theirs'), null, face);
      swipeRow(row, face, () => { S.remove(n.id); row.remove(); });
      return row;
    })),
  ]);
}

/* ---------- Date night jar ---------- */
const jar = () => S.all('j').filter((j) => j.t && !j.used).sort((a, b) => b.id.localeCompare(a.id));

export function dateJar() {
  const f = field({ placeholder: 'Drop in an idea', 'aria-label': 'A date idea', maxLength: 120, enterkeyhint: 'done' });
  const glass = h('div.jar', { 'aria-hidden': 'true' }), slip = h('div.slip', { 'aria-live': 'polite', hidden: true });
  const list = h('div.rows'), pick = h('button.main', { onclick: () => { askMotion(); shake(); } }, 'Pick one');
  let last = null, busy = false;

  const draw = () => {
    const ideas = jar();
    pick.disabled = !ideas.length;
    // One folded slip in the jar for each idea, up to a full jar.
    glass.replaceChildren(h('i.lid'), h('div.glass', null, ideas.slice(0, 18).map((j, i) => {
      const n = [...j.id].reduce((a, c) => a + c.charCodeAt(0), 0);
      return h('i', { style: `left:${8 + (i % 6) * 14.5}%;bottom:${5 + Math.floor(i / 6) * 17 + (n % 5)}%`, '--c': colorVar(COLORS[n % 5][0]), '--r': `${(n * 37) % 70 - 35}deg` });
    })));
    list.replaceChildren(...ideas.map((j) => {
      const face = h('div.face1', null, h('div', null, j.t)), row = h('div.row.letter', null, face);
      swipeRow(row, face, () => { S.remove(j.id); draw(); });
      return row;
    }));
  };
  const shake = async () => {
    const ideas = jar();
    if (busy || !ideas.length) return;
    busy = true;
    slip.hidden = true;
    buzz([15, 60, 15, 60, 15]);
    const a = animate(glass, [0, -13, 11, -10, 9, -6, 4, 0].map((r) => ({ transform: `rotate(${r}deg)` })), 800);
    await a.finished.catch(() => {});
    busy = false;
    if (!glass.isConnected) return;
    const choices = ideas.length > 1 ? ideas.filter((j) => j.id !== last) : ideas;
    const j = choices[Math.floor(Math.random() * choices.length)];
    last = j.id;
    slip.hidden = false;
    slip.replaceChildren(h('strong', null, j.t), h('button.pill', { onclick: () => shell.plan({ t: j.t, c: 'violet' }, () => S.set(j.id, { used: 1 })) }, 'Put it on the calendar'));
    animate(slip, [{ opacity: 0, transform: 'translateY(46px) scale(.6) rotate(-5deg)' }, { opacity: 1, transform: 'none' }], 620);
    pick.textContent = 'Pick again';
    buzz(20);
  };

  /* Shaking the phone works too. iPhones ask first, so that waits for a tap. */
  let hits = 0, since = 0, listening = false;
  const onMotion = (e) => {
    if (!glass.isConnected) return removeEventListener('devicemotion', onMotion);
    const a = e.acceleration, now = performance.now();
    if (!a || Math.hypot(a.x || 0, a.y || 0, a.z || 0) < 14) return;
    if (now - since > 900) hits = 0;
    if (!hits || now - since > 120) { hits++; since = now; }
    if (hits >= 3) { hits = 0; shake(); }
  };
  const listen = () => { if (!listening) { listening = true; addEventListener('devicemotion', onMotion); } };
  const askMotion = () => {
    if (typeof DeviceMotionEvent === 'undefined' || listening) return;
    if (DeviceMotionEvent.requestPermission) DeviceMotionEvent.requestPermission().then((r) => { if (r === 'granted') listen(); }, () => {});
  };
  if (typeof DeviceMotionEvent !== 'undefined' && !DeviceMotionEvent.requestPermission) listen();

  draw();
  sheet('Date night jar', [glass, slip, pick,
    h('form', { onsubmit: (e) => {
      e.preventDefault();
      const t = f.input.value.trim();
      if (!t) return;
      S.set(S.newId('j'), { t });
      f.input.value = '';
      f.input.dispatchEvent(new Event('input'));
      draw();
      animate(glass, [{ transform: 'scale(1,.95)' }, { transform: 'none' }], 300);
    } }, f.wrap),
    !jar().length && h('p.hint', null, 'You both drop in ideas, then let the jar decide.'), list],
  { closed: () => removeEventListener('devicemotion', onMotion) });
}

/* ---------- Memories ---------- */
// Plans with photos turn into the scrapbook once their day has come.
function memories() {
  const past = S.all('e').filter((e) => e.t && e.s && e.ph && e.s <= D.today()).sort((a, b) => b.s.localeCompare(a.s));
  let year = '';
  sheet('Memories', past.length ? h('div.book', null, past.map((e) => {
    const ids = e.ph.split(','), y = String(D.year(e.s));
    const head = y !== year && h('h3', null, (year = y));
    return [head, h('div.memory', null,
      h('div.shots' + (ids.length > 1 ? '.many' : ''), null, ids.map((id) => h('button', { 'aria-label': `Photo from ${e.t}`, onclick: () => viewer(id) }, P.show(h('img', { alt: '', loading: 'lazy' }), id)))),
      h('strong', null, e.t), h('small', null, D.fmt(e.s, { weekday: 'long', month: 'long', day: 'numeric' })), e.n && h('p', null, e.n))];
  })) : h('div.empty.big.short', null, icon('photo'), h('strong', null, 'No memories yet'), h('p', null, 'Add a photo to a plan. Once the day comes, it’s kept here.')));
}

export function viewer(id) {
  const box = $('#viewer'), img = P.show(h('img', { alt: 'Photo' }), id);
  let k = 1, x = 0, y = 0;
  const pts = new Map();
  let from = null, tapped = 0, moved = false;
  const put = () => { img.style.transform = `translate(${x}px, ${y}px) scale(${k})`; };
  const settle = () => {
    img.style.transition = 'transform .35s cubic-bezier(.22,1,.36,1)';
    if (k <= 1.02) { k = 1; x = y = 0; }
    const mx = box.clientWidth * (k - 1) / 2, my = box.clientHeight * (k - 1) / 2;
    x = Math.max(-mx, Math.min(mx, x)); y = Math.max(-my, Math.min(my, y));
    put();
  };
  const close = () => {
    box.classList.remove('in');
    document.removeEventListener('keydown', key, true);
    setTimeout(() => { if (!box.classList.contains('in')) { box.hidden = true; box.replaceChildren(); } }, 300);
  };
  const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  const mark = () => {
    const p = [...pts.values()];
    from = { k, x, y, cx: p.reduce((a, q) => a + q[0], 0) / p.length, cy: p.reduce((a, q) => a + q[1], 0) / p.length, d: p[1] ? Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]) : 0 };
  };
  // Pinch or double tap to zoom, drag to look around, pull down to close.
  box.onpointerdown = (e) => { if (e.target.closest('button')) return; if (!pts.size) moved = false; pts.set(e.pointerId, [e.clientX, e.clientY]); img.style.transition = 'none'; mark(); };
  box.onpointermove = (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    const p = [...pts.values()], cx = p.reduce((a, q) => a + q[0], 0) / p.length, cy = p.reduce((a, q) => a + q[1], 0) / p.length;
    if (from.d && p[1]) k = Math.max(0.7, Math.min(5, from.k * Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]) / from.d));
    if (Math.hypot(cx - from.cx, cy - from.cy) > 8 || from.d) moved = true;
    x = k > 1 || from.d ? from.x + cx - from.cx : 0;
    y = from.y + cy - from.cy;
    put();
    box.style.setProperty('--fade', k <= 1 && !from.d ? Math.max(0.2, 1 - Math.abs(y) / 400) : 1);
  };
  box.onpointerup = box.onpointercancel = (e) => {
    if (!pts.delete(e.pointerId)) return;
    if (pts.size) return mark();
    box.style.setProperty('--fade', 1);
    if (k <= 1.02 && Math.abs(y) > 110 && e.type === 'pointerup') return close();
    if (!moved && e.type === 'pointerup') {
      if (e.timeStamp - tapped < 320) { k = k > 1 ? 1 : 2.5; tapped = 0; } else tapped = e.timeStamp;
    }
    settle();
  };
  box.replaceChildren(img, h('button.round', { 'aria-label': 'Close photo', onclick: close }, icon('x')));
  box.hidden = false;
  box.offsetHeight;
  box.classList.add('in');
  document.addEventListener('keydown', key, true);
}

/* ---------- What's new ---------- */
const VERB = { added: 'Added', removed: 'Removed', got: 'Got', changed: 'Changed' };
const label = (id) => { const r = S.get(id); return r?.t || r?.name || ''; };
export const newsCount = () => S.news().filter((n) => label(n.id)).length;
export function whatsNew() {
  const list = S.news().filter((n) => label(n.id));
  const where = (id) => ({ e: 'Calendar', i: 'Buy list', t: S.get(S.get(id)?.l)?.name || 'Lists', d: 'Dinners', g: 'Lists', j: 'Date night jar' }[id[0]]);
  sheet(`New from ${partnerName()}`, h('div.group', null, list.map((n) =>
    h('button.line', { onclick: () => { closeSheet(); shell.show(n.id); } }, h('span.two', null, h('span', null, n.id[0] === 'j' ? 'Added a date idea' : n.what === 'urgent' ? `Marked ${label(n.id)} urgent` : `${VERB[n.what]} ${label(n.id)}`), h('small', null, where(n.id))), h('span.go2', null, icon('next'))))),
  { closed: S.clearNews });
}

/* ---------- Colors ---------- */
function looks() {
  const themes = h('div.themes', { role: 'radiogroup', 'aria-label': 'Theme' }), own = h('div.stack'), kinds = h('div.group');
  const auto = h('input.switch', { type: 'checkbox', role: 'switch', checked: current().auto, 'aria-label': 'Go dark when my phone does', onchange: () => { apply({ auto: auto.checked }); draw(); } });
  // Choosing a color means wanting to see it now, so it switches off going dark.
  const choose = (change) => { apply({ auto: false, ...change }); auto.checked = current().auto; buzz(5); draw(); };

  // A color well: the round swatch opens the phone's own color picker.
  const well = (value, name, fn) => {
    const input = h('input', { type: 'color', value, 'aria-label': name });
    const box = h('label.well', { '--c': value }, input);
    input.addEventListener('input', () => { box.style.setProperty('--c', input.value); fn(input.value); });
    return box;
  };
  const strip = (title, list, value, key) => {
    const known = list.includes(value);
    const live = (c) => { apply({ auto: false, id: 'own', [key]: c }); auto.checked = false; };
    const mix = well(value, `${title}, any color`, live);
    mix.classList.add('any');
    mix.classList.toggle('on', !known);
    mix.firstChild.addEventListener('change', () => draw());
    return h('div', null, h('h3', null, title), h('div.strip.wells', { role: 'radiogroup', 'aria-label': title }, mix,
      list.map((c) => h('button.dot', { role: 'radio', '--c': c, 'aria-label': `${title} ${c}`, 'aria-checked': String(c === value), onclick: () => choose({ id: 'own', [key]: c }) }))));
  };
  function draw() {
    const now = current(), at = own.querySelectorAll('.wells'), scrolled = [...at].map((x) => x.scrollLeft);
    themes.replaceChildren(...THEMES.map((t) => {
      const { vars } = tokens(t);
      return h('button', { role: 'radio', 'aria-checked': String(t.id === now.id), onclick: () => choose({ id: t.id, bg: t.bg, accent: t.accent, cats: {} }) },
        h('span.mini', { style: `background:${vars.bg};color:${vars.ink}` }, h('b', null, 'Aa'),
          h('i', { style: `background:${vars.accent}` }), h('u', { style: `background:${vars.card}` }, ['sky', 'amber', 'coral', 'violet'].map((k) => h('s', { style: `background:${vars[k]}` })))),
        t.name);
    }));
    own.replaceChildren(strip('Background', BACKGROUNDS, now.bg, 'bg'), strip('Buttons', ACCENTS, now.accent, 'accent'));
    own.querySelectorAll('.wells').forEach((x, i) => { x.scrollLeft = scrolled[i] || 0; });
    const shown = eventColors(now);
    reset.hidden = !Object.keys(now.cats).length;
    kinds.querySelectorAll('.well').forEach((w, i) => { const c = shown[COLORS[i][0]]; w.style.setProperty('--c', c); w.firstChild.value = c; });
  }
  const reset = h('button.plain', { onclick: () => choose({ cats: {}, auto: current().auto }) }, 'Use the theme’s event colors');
  kinds.append(...COLORS.map(([c]) => {
    const f = field({ value: colorName(c), 'aria-label': `Name for ${colorName(c)}`, maxLength: 20, enterkeyhint: 'done' }, '.line.label');
    f.wrap.prepend(well('#888888', `Color for ${colorName(c)}`, (v) => { apply({ cats: { ...current().cats, [c]: v } }); reset.hidden = false; }));
    f.input.addEventListener('change', () => S.set(`c_${c}`, { name: f.input.value.trim() }));
    f.input.addEventListener('keydown', (e) => { if (e.key === 'Enter') f.input.blur(); });
    return f.wrap;
  }));
  draw();
  sheet('Colors', [themes, h('h3.gap', null, 'Make your own'), own,
    h('div.group', null, h('label.line', null, h('span', null, 'Go dark when my phone does'), auto)),
    h('h3', null, 'Event colors'), kinds, reset,
    h('p.hint', null, 'Colors change only this phone. Event names change for both of you.')]);
}

/* ---------- Linking ---------- */
const PROBLEM = {
  off: 'Linking isn’t switched on yet.',
  code: 'That code didn’t work. Check it, or ask for a new one.',
  slow: 'Too many tries. Wait ten minutes, then try again.',
};
const problem = (e) => PROBLEM[e.code] || 'Can’t connect right now. Check your internet and try again.';

function leaveButton() {
  let sure = false;
  return h('button.plain.warn', { onclick: async (e) => {
    if (!sure) { sure = true; e.currentTarget.textContent = 'Tap again to erase this phone’s copy'; return; }
    S.leave();
    await P.clear();
    location.reload();
  } }, 'Unlink this phone');
}

export function invite() {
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

export function codeForm(onjoined) {
  const f = field({ placeholder: 'ABC 234', 'aria-label': 'Join code', maxLength: 9, autocapitalize: 'characters', spellcheck: false, enterkeyhint: 'go' }, '.codein');
  const btn = h('button.main', { type: 'submit', disabled: true }, 'Link us');
  const err = h('p.error.center', { role: 'alert' });
  const clean = () => f.input.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
  f.input.addEventListener('input', () => { btn.disabled = clean().length !== 6; err.textContent = ''; });
  const form = h('form.stack', { onsubmit: async (e) => {
    e.preventDefault();
    if (btn.disabled) return;
    btn.disabled = true;
    btn.textContent = 'Linking…';
    try { await S.join(clean()); P.requeue().catch(() => {}); await onjoined(); }
    catch (x) {
      err.textContent = problem(x);
      animate(f.wrap, [0, -9, 8, -5, 3, 0].map((x) => ({ transform: `translateX(${x}px)` })), 380);
    }
    btn.disabled = false;
    btn.textContent = 'Link us';
  } }, f.wrap, btn, err);
  return { form, input: f.input };
}
export const linked = () => { const o = S.partner(); toast(o ? `You’re linked with ${o.name}` : 'You’re linked'); };

function enterCode() {
  const { form, input } = codeForm(() => { closeSheet(); linked(); });
  sheet('Enter a code', [h('p', null, 'What’s already on this phone comes with you.'), form], { focus: input });
}

function rename() {
  const f = field({ value: S.me().name, 'aria-label': 'Your name', maxLength: 30, enterkeyhint: 'done' });
  sheet('Your name', h('form.stack', { onsubmit: (e) => {
    e.preventDefault();
    if (f.input.value.trim()) S.setName(f.input.value);
    closeSheet();
  } }, f.wrap, h('button.main', { type: 'submit' }, 'Save')), { focus: f.input });
}

