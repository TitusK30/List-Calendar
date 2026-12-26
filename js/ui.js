// Touch and motion building blocks: elements, sheets, swipes, drags, toasts.
export const $ = (q, root = document) => root.querySelector(q);

// h('button.main', { onclick }, 'text', child) -> element. Strings are always text, never markup.
export function h(spec, props, ...kids) {
  const [tag, ...cls] = spec.split('.');
  const el = document.createElement(tag || 'div');
  if (cls.length) el.className = cls.join(' ');
  if (tag === 'button') el.type = 'button';
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('--')) el.style.setProperty(k, v);
    else if (k in el && k !== 'role' && k !== 'form') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(Infinity).filter((x) => x != null && x !== false));
  return el;
}

const PATHS = {
  x: 'M5 5l14 14M19 5L5 19',
  plus: 'M12 4v16M4 12h16',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  grip: 'M5 8.5h14M5 15.5h14',
  cal: 'M4 9.5h16M8 3v4M16 3v4M6.5 5h11A2.5 2.5 0 0 1 20 7.5v10a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5v-10A2.5 2.5 0 0 1 6.5 5z',
  bag: 'M5.5 8h13l1 10.5a2 2 0 0 1-2 2.2h-11a2 2 0 0 1-2-2.2zM8.5 10.5V7a3.5 3.5 0 0 1 7 0v3.5',
  next: 'M9 5l7 7-7 7',
  down: 'M6 9.5l6 6 6-6',
  dots: 'M4.5 5.5h15M4.5 11h15M7 17.5h.01M12 17.5h.01M17 17.5h.01',
  words: 'M4 5.5h16v13H4zM4 12h16M7 8.8h5M7 15.3h8',
  week: 'M5 6h14M5 12h14M5 18h14',
  hours: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v4.3l2.8 1.7',
  heart: 'M12 20.2S3.6 15.3 3.6 9.2A4.6 4.6 0 0 1 12 6.7a4.6 4.6 0 0 1 8.4 2.5c0 6.1-8.4 11-8.4 11z',
  jar: 'M7.5 3.5h9M8.5 3.5v3L6.3 9A3 3 0 0 0 5.5 11v6.5a3 3 0 0 0 3 3h7a3 3 0 0 0 3-3V11a3 3 0 0 0-.8-2l-2.2-2.5v-3M9 14.5h.01M12.5 16.5h.01M14.5 13h.01',
  photo: 'M6.5 4.5h11a2.5 2.5 0 0 1 2.5 2.5v10a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17V7a2.5 2.5 0 0 1 2.5-2.5zM4.5 16l4.5-4.5 4 4 2.5-2.5 4 4M15 8.8h.01',
  pen: 'M5 19l1-4L16 5l3 3L9 18z',
  palette: 'M12 3.5S5.5 10 5.5 14.5a6.5 6.5 0 0 0 13 0C18.5 10 12 3.5 12 3.5z',
  phones: 'M5.5 4h6v13h-6zM14 8h4.5v12h-6v-3',
  shop: 'M5 10.5V20h14v-9.5M4 4.5h16l1 4.2a2.6 2.6 0 0 1-4.6 1.4 2.8 2.8 0 0 1-4.4 0 2.8 2.8 0 0 1-4.4 0A2.6 2.6 0 0 1 3 8.7zM10 20v-5h4v5',
  back: 'M15 5l-7 7 7 7',
  again: 'M5 11.5A6 6 0 0 1 11 6h7.5M16 3l3 3-3 3M19 12.5A6 6 0 0 1 13 18H5.5M8 21l-3-3 3-3',
  flag: 'M6 21V4M6 4.5h11.5l-2.5 4 2.5 4H6',
  note: 'M5 6h14M5 11h14M5 16h8',
  todo: 'M4 7l1.8 1.8L9 5.5M4 16.5l1.8 1.8L9 15M13 7.5h7M13 17h7',
  safe: 'M12 3.5v11M8 10.5l4 4 4-4M4.5 15v3a2.5 2.5 0 0 0 2.5 2.5h10a2.5 2.5 0 0 0 2.5-2.5v-3',
  bell: 'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15zM10 20.5a2.2 2.2 0 0 0 4 0',
  star: 'M12 4l2.4 5.1 5.6.7-4.1 3.8 1.1 5.5-5-2.8-5 2.8 1.1-5.5L4 9.8l5.6-.7z',
  share: 'M12 15V3.5M8 7l4-4 4 4M7 11H5.5v9.5h13V11H17',
  minus: 'M5 12h14',
  list: 'M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01',
  smile: 'M12 3.8a8.2 8.2 0 1 0 0 16.4 8.2 8.2 0 0 0 0-16.4zM8.5 14a4.2 4.2 0 0 0 7 0M9.2 9.6h.01M14.8 9.6h.01',
  search: 'M10.8 4.5a6.3 6.3 0 1 0 0 12.6 6.3 6.3 0 0 0 0-12.6zM15.4 15.4l4.6 4.6',
  square: 'M7 4h10a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3zM12 8.5v7M8.5 12h7',
};
export function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', PATHS[name]);
  svg.append(p);
  return svg;
}

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const SPRING = 'cubic-bezier(.22,1,.36,1)';
export const buzz = (ms = 8) => navigator.vibrate?.(ms);
export const animate = (el, frames, ms = 420) => el.animate(frames, { duration: calm.matches ? 1 : ms, easing: SPRING });
const gone = (a) => a.finished.catch(() => {});

// A text box with an x that empties it in one tap.
export function field(props, cls = '') {
  const { multi, ...rest } = props;
  const input = multi ? h('textarea', { rows: 4, ...rest }) : h('input', { type: 'text', autocomplete: 'off', ...rest });
  const wrap = h('div.field' + cls, null, input, h('button.x', { 'aria-label': 'Clear text' }, icon('x')));
  clearable(wrap, input);
  return { wrap, input };
}
export function clearable(wrap, input) {
  const x = $('.x', wrap);
  const show = () => { wrap.classList.toggle('has', !!input.value); x.tabIndex = input.value ? 0 : -1; };
  // Holding on to the press keeps the keyboard up while the text clears.
  x.addEventListener('pointerdown', (e) => e.preventDefault());
  x.addEventListener('click', () => { input.value = ''; input.dispatchEvent(new Event('input', { bubbles: true })); input.focus({ preventScroll: true }); });
  input.addEventListener('input', show);
  show();
  return show;
}

// A row of choices with a sliding thumb.
export function seg(options, value, onpick, label) {
  const thumb = h('i');
  const el = h('div.seg', { '--n': options.length, role: 'radiogroup', 'aria-label': label }, thumb);
  const show = (v) => {
    thumb.style.transform = `translateX(${options.findIndex(([k]) => k === v) * 100}%)`;
    el.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-checked', options[i][0] === v));
  };
  el.append(...options.map(([k, text]) => h('button', { role: 'radio', onclick: () => { show(k); onpick(k); buzz(5); } }, text)));
  show(value);
  el.pick = show;
  return el;
}

/* Toast */
let toastTimer;
export function toast(text, action, fn) {
  const el = $('#toast');
  el.replaceChildren(h('span', null, text), ...(action ? [h('button', { onclick: () => { hideToast(); fn(); } }, action)] : []));
  el.classList.add('in');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, action ? 5000 : 2800);
}
export const hideToast = () => $('#toast').classList.remove('in');

/* Sheet */
let closing, onClose, opener;
export const sheetOpen = () => document.body.classList.contains('behind');

// `foot` stays put under the contents, however long they are.
export function sheet(title, content, { focus, closed, back, foot } = {}) {
  const el = $('#sheet'), was = sheetOpen() ? el.offsetHeight : 0;
  if (sheetOpen()) onClose?.();
  else opener = document.activeElement;
  clearTimeout(closing);
  onClose = closed;
  el.hidden = false;
  el.setAttribute('aria-label', title);
  const body = h('div.body', null, content);
  el.replaceChildren(
    h('div.grab', null, h('div', null, back && h('button.round.back', { 'aria-label': 'Back', onclick: back }, icon('back')), h('h2', null, title), h('button.round', { 'aria-label': 'Close', onclick: closeSheet }, icon('x')))),
    body,
    foot ? h('div.foot', null, foot) : '',
  );
  el.classList.toggle('footed', !!foot);
  el.style.cssText = '';
  if (was) {
    // One popup turning into another glides to its new height.
    animate(body, [{ opacity: 0 }, { opacity: 1 }], 260);
    animate(el, [{ transform: `translateY(${el.offsetHeight - was}px)` }, { transform: 'none' }], 420);
  }
  el.offsetHeight; // settle the starting position so the slide runs
  el.classList.add('in');
  document.body.classList.add('behind');
  $('#app').inert = true;
  hideToast();
  el.tabIndex = -1;
  (focus || el).focus({ preventScroll: true });
}

export function closeSheet() {
  if (!sheetOpen()) return;
  const el = $('#sheet');
  // Leaving with the keyboard up, it keeps its shape and drops in one move.
  const kb = getComputedStyle(document.documentElement).getPropertyValue('--kb');
  el.style.cssText = `bottom:${kb};max-height:${el.offsetHeight}px;--out:${kb}`;
  document.activeElement?.blur();
  el.classList.remove('in', 'drag');
  document.body.classList.remove('behind');
  $('#shade').style.opacity = '';
  $('#app').inert = false;
  closing = setTimeout(() => { el.hidden = true; el.replaceChildren(); }, 450);
  const f = onClose;
  onClose = null;
  f?.();
  if (opener?.isConnected && !opener.matches('input, textarea')) opener.focus({ preventScroll: true });
}

function setupSheet() {
  const el = $('#sheet'), shade = $('#shade');
  const back = () => (popped ? closePopup() : closeSheet());
  shade.addEventListener('click', back);
  addEventListener('keydown', (e) => { if (e.key === 'Escape') back(); });
  // Pull down on the top of the sheet to put it away.
  const pull = {
    axis: 'y',
    start: () => { el.classList.add('drag'); shade.style.transition = 'none'; },
    move: ({ dy }) => {
      el.style.transform = `translateY(${dy > 0 ? dy : dy / 6}px)`;
      shade.style.opacity = Math.max(0, 1 - Math.max(0, dy) / el.offsetHeight);
    },
    end: ({ dy, vy }) => {
      shade.style.transition = '';
      el.classList.remove('drag');
      if (dy > el.offsetHeight * .35 || vy > .5) closeSheet();
      else { el.style.transform = ''; shade.style.opacity = ''; }
    },
  };
  drag(el, { ...pull, accept: (e) => e.target.closest('.grab') && !e.target.closest('button') });
  // From the top of its contents, a pull down anywhere does the same.
  let t0 = null, on = false, trail = [];
  const stop = (e) => {
    t0 = null;
    if (!on) return;
    on = false;
    swallow = performance.now() + 60;
    const a = trail[0], b = trail.at(-1);
    pull.end({ dy: e.type === 'touchcancel' ? 0 : b[1], vy: e.type === 'touchcancel' ? 0 : (b[1] - a[1]) / Math.max(16, e.timeStamp - a[0]) });
  };
  el.addEventListener('touchstart', (e) => {
    const body = e.target.closest('.body');
    t0 = body && e.touches.length === 1 && body.scrollTop <= 0 && !(e.target.closest('.picks')?.scrollTop > 0) && !e.target.closest('textarea, input:focus') ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
    on = false;
  }, { passive: true });
  el.addEventListener('touchmove', (e) => {
    if (!t0) return;
    const dx = e.touches[0].clientX - t0.x, dy = e.touches[0].clientY - t0.y;
    if (!on) {
      if (held || reordering || dy < -4 || Math.abs(dx) > 8) { t0 = null; return; }
      if (dy < Math.max(5, Math.abs(dx))) return;
      if (!e.cancelable) { t0 = null; return; }
      on = true;
      t0.y = e.touches[0].clientY;
      trail = [];
      pull.start();
    }
    e.preventDefault();
    const y = e.touches[0].clientY - t0.y;
    trail.push([e.timeStamp, y]);
    while (trail.length > 2 && e.timeStamp - trail[0][0] > 90) trail.shift();
    pull.move({ dy: y });
  }, { passive: false });
  el.addEventListener('touchend', stop);
  el.addEventListener('touchcancel', stop);
}

/* A small card in the middle of the screen */
let popped = null;
export const popupOpen = () => !!popped;
export function popup(label, content, closed) {
  const el = $('#pop');
  popped = { closed };
  clearTimeout(popup.timer);
  el.hidden = false;
  el.setAttribute('aria-label', label);
  el.replaceChildren(...[content].flat());
  el.offsetHeight;
  el.classList.add('in');
  document.body.classList.add('popped');
  $('#app').inert = $('#sheet').inert = true;
  hideToast();
  el.tabIndex = -1;
  el.focus({ preventScroll: true });
}
export function closePopup() {
  if (!popped) return;
  const { closed } = popped;
  popped = null;
  const el = $('#pop');
  el.classList.remove('in');
  document.body.classList.remove('popped');
  $('#sheet').inert = false;
  if (!sheetOpen()) $('#app').inert = false;
  popup.timer = setTimeout(() => { el.hidden = true; el.replaceChildren(); }, 350);
  closed?.();
}

/* Press and hold */
let held = false;
export function hold(el, fn, accept = () => true) {
  let timer, x, y;
  const stop = () => { clearTimeout(timer); el.classList.remove('pressing'); };
  el.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button || !accept(e)) return;
    x = e.clientX; y = e.clientY;
    el.classList.add('pressing');
    timer = setTimeout(() => {
      stop();
      held = true;
      swallow = Infinity; // lifting the finger must not press anything
      const up = () => {
        held = false;
        swallow = performance.now() + 80;
        removeEventListener('pointerup', up, true);
        removeEventListener('pointercancel', up, true);
      };
      addEventListener('pointerup', up, true);
      addEventListener('pointercancel', up, true);
      buzz(15);
      fn();
    }, 450);
  });
  el.addEventListener('pointermove', (e) => { if (Math.hypot(e.clientX - x, e.clientY - y) > 8) stop(); });
  for (const t of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(t, stop);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}

// Hold something, then carry it. `grab` returns what was picked up, or nothing.
export function carry(el, { grab, move, drop }) {
  let timer, x, y, id, load = null;
  const stop = () => clearTimeout(timer);
  el.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button || load) return;
    x = e.clientX; y = e.clientY; id = e.pointerId;
    stop();
    timer = setTimeout(() => {
      held = true;
      swallow = Infinity;
      buzz(15);
      load = grab(e.target, x, y) || null;
      const up = (u) => {
        if (u.pointerId !== id) return;
        held = false;
        swallow = performance.now() + 80;
        removeEventListener('pointerup', up, true);
        removeEventListener('pointercancel', up, true);
        const l = load;
        load = null;
        if (l) drop(l, u.type === 'pointerup' ? { x: u.clientX, y: u.clientY, dx: u.clientX - x, dy: u.clientY - y } : null);
      };
      addEventListener('pointerup', up, true);
      addEventListener('pointercancel', up, true);
    }, 400);
  });
  addEventListener('pointermove', (e) => {
    if (e.pointerId !== id) return;
    if (load) move(load, { x: e.clientX, y: e.clientY, dx: e.clientX - x, dy: e.clientY - y });
    else if (Math.hypot(e.clientX - x, e.clientY - y) > 8) stop();
  });
  addEventListener('pointerup', stop, true);
  addEventListener('pointercancel', stop, true);
  // While something is in hand, the page under it must not scroll.
  el.addEventListener('touchmove', (e) => { if (held && e.cancelable) e.preventDefault(); }, { passive: false });
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}

/* Dragging */
// One finger, one direction: the gesture starts only after a clear move along its axis.
let swallow = 0;
export function drag(el, { accept = () => true, axis = 'x', start, move, end }) {
  let id = null, x0, y0, on, trail;
  el.addEventListener('pointerdown', (e) => {
    if (id !== null || !e.isPrimary || e.button || !accept(e)) return;
    id = e.pointerId; x0 = e.clientX; y0 = e.clientY; on = false; trail = [];
  });
  el.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id) return;
    if ((reordering || held) && !on) { id = null; return; }
    let dx = e.clientX - x0, dy = e.clientY - y0;
    if (!on) {
      const along = Math.abs(axis === 'x' ? dx : dy), across = Math.abs(axis === 'x' ? dy : dx);
      if (across > 10 && across > along) { id = null; return; }
      if (along < 8) return;
      on = true;
      x0 = e.clientX; y0 = e.clientY; dx = dy = 0;
      try { el.setPointerCapture(id); } catch { /* the finger already lifted */ }
      start?.(e);
    }
    trail.push([e.timeStamp, dx, dy]);
    while (trail.length > 2 && e.timeStamp - trail[0][0] > 90) trail.shift();
    move({ dx, dy, x: e.clientX, y: e.clientY });
  });
  const stop = (e) => {
    if (e.pointerId !== id) return;
    id = null;
    if (!on) return;
    swallow = performance.now() + 60;
    const a = trail[0], b = trail.at(-1), ms = Math.max(16, e.timeStamp - a[0]);
    const cancelled = e.type === 'pointercancel';
    end({ dx: cancelled ? 0 : b[1], dy: cancelled ? 0 : b[2], vx: cancelled ? 0 : (b[1] - a[1]) / ms, vy: cancelled ? 0 : (b[2] - a[2]) / ms, cancelled });
  };
  el.addEventListener('pointerup', stop);
  el.addEventListener('pointercancel', stop);
}

/* Swipe to delete, and the other way to finish */
let openRow = null;
export function closeRow() {
  if (!openRow) return;
  const { row, face } = openRow;
  openRow = null;
  slide(face, 0).then(() => { if (openRow?.row !== row) row.classList.remove('open', 'far'); });
}
const xOf = (el) => new DOMMatrixReadOnly(getComputedStyle(el).transform).m41;
function slide(face, x, ms = 420) {
  const from = xOf(face);
  face.getAnimations().forEach((a) => a.id === 'slide' && a.cancel());
  face.style.transform = x ? `translateX(${x}px)` : '';
  const a = animate(face, [{ transform: `translateX(${from}px)` }, { transform: `translateX(${x}px)` }], ms);
  a.id = 'slide';
  return gone(a);
}

// `right` is { run, icon } for a swipe to the right. `later` is { label(), run } for a second button beside Delete.
export function swipeRow(row, face, onDelete, can = () => true, { right, later } = {}) {
  let base = 0, reach = false;
  const wide = later ? 168 : 84;
  if (right) row.prepend(h('div.yes', { 'aria-hidden': 'true' }, icon('check')));
  const next = later && h('button.later', { tabIndex: -1, onclick: () => { closeRow(); later.run(); } });
  if (later) row.prepend(next);
  const run = async () => {
    openRow = null;
    row.classList.add('open');
    buzz(12);
    await slide(face, -row.offsetWidth - 20, 240);
    onDelete();
    // A row that stays slides back into view.
    if (row.isConnected && !row.dataset.leaving) slide(face, 0).then(() => row.classList.remove('open', 'far'));
  };
  row.prepend(h('button.del', { 'aria-label': 'Delete', tabIndex: -1, onclick: run }, h('span', null, 'Delete')));
  drag(row, {
    accept: (e) => can() && !e.target.closest('.still'),
    start: () => {
      if (openRow && openRow.row !== row) closeRow();
      base = xOf(face);
      face.getAnimations().forEach((a) => a.id === 'slide' && a.cancel());
      row.classList.add('moving');
      reach = false;
      if (later) next.textContent = later.label();
    },
    move: ({ dx }) => {
      let x = base + dx;
      const go = right && x > 0;
      row.classList.toggle('right', !!go);
      if (go) {
        if (x > 110) x = 110 + (x - 110) / 4;
        if (x > 78 !== reach) { reach = x > 78; row.classList.toggle('reach', reach); if (reach) buzz(); }
      } else if (x > 0) x /= 8;
      face.style.transform = `translateX(${x}px)`;
      const far = -x > row.offsetWidth * .5;
      if (far !== row.classList.contains('far')) { row.classList.toggle('far', far); if (far) buzz(); }
    },
    end: ({ dx, vx, cancelled }) => {
      row.classList.remove('moving');
      const x = cancelled ? 0 : base + dx;
      if (right && x > 0) {
        const yes = !cancelled && (reach || (vx > .7 && x > 40));
        openRow = null;
        slide(face, 0, 320).then(() => row.classList.remove('right', 'reach', 'open'));
        if (yes) right.run();
        return;
      }
      if (!cancelled && (-x > row.offsetWidth * .5 || (vx < -.9 && -x > wide + 6))) return run();
      if (-x > 40 && vx < .3) { row.classList.add('open'); openRow = { row, face }; slide(face, -wide); }
      else { openRow = null; row.classList.add('open'); slide(face, 0).then(() => { if (openRow?.row !== row) row.classList.remove('open', 'far'); }); }
    },
  });
}

/* Keep rows in step with data, moving them smoothly instead of redrawing */
export function rows(box, items, make, still) {
  const old = new Map([...box.children].filter((c) => !c.dataset.leaving).map((c) => [c.dataset.key, c]));
  const before = new Map([...old].map(([k, c]) => [k, c.getBoundingClientRect().top]));
  const top = box.getBoundingClientRect().top;
  let at = null;
  const fresh = [], gap = (el) => getComputedStyle(el).marginBottom;
  for (const it of items) {
    let el = old.get(it.key);
    if (!el) { el = make(it); el.dataset.key = it.key; fresh.push(el); }
    old.delete(it.key);
    el.update(it);
    const want = at ? at.nextSibling : box.firstChild;
    if (want !== el) box.insertBefore(el, want);
    at = el;
  }
  for (const el of old.values()) {
    if (still) { el.remove(); continue; }
    // Leaving rows fold away in place.
    el.dataset.leaving = 1;
    el.style.pointerEvents = 'none';
    gone(animate(el, [{ height: el.offsetHeight + 'px', opacity: 1, marginBottom: gap(el) }, { height: 0, opacity: 0, marginBottom: 0 }], 320)).then(() => el.remove());
  }
  if (still) return;
  for (const el of fresh) {
    animate(el, [{ height: 0, opacity: 0, marginBottom: 0 }, { height: el.offsetHeight + 'px', opacity: 1, marginBottom: gap(el) }], 380);
  }
  if (fresh.length || old.size) return; // folding already moves the neighbours
  const shift = box.getBoundingClientRect().top - top;
  for (const [k, y] of before) {
    const el = [...box.children].find((c) => c.dataset.key === k);
    const d = el ? y + shift - el.getBoundingClientRect().top : 0;
    if (Math.abs(d) > 1) animate(el, [{ transform: `translateY(${d}px)` }, { transform: 'none' }]);
  }
}

/* Hold a row anywhere to pick it up. Letting go without moving it is a tap that opens it. */
export let reordering = false;
export function reorder(row, scroller, { accept, tap, drop }) {
  let sibs, from, to, step, y0, scroll0, raf, last, timer;
  const place = () => {
    const box = scroller.getBoundingClientRect();
    if (last < box.top + 60) scroller.scrollTop -= 7;
    else if (last > box.bottom - 150) scroller.scrollTop += 7;
    const dy = last - y0 + scroller.scrollTop - scroll0;
    row.style.transform = `translateY(${dy}px)`;
    const mid = sibs[from].top + sibs[from].h / 2 + dy;
    let n = sibs.filter((s, i) => i !== from && s.top + s.h / 2 < mid).length;
    if (n !== to) {
      to = n;
      buzz(5);
      sibs.forEach((s, i) => {
        if (i === from) return;
        const d = i > from && i <= to ? -step : i < from && i >= to ? step : 0;
        s.el.style.transform = d ? `translateY(${d}px)` : '';
      });
    }
    raf = requestAnimationFrame(place);
  };
  const wait = () => { clearTimeout(timer); row.classList.remove('pressing'); };
  let x, y;
  row.addEventListener('pointerdown', (e) => {
    if (e.button || reordering || !e.isPrimary || !accept(e)) return;
    x = e.clientX; y = e.clientY;
    row.classList.add('pressing');
    timer = setTimeout(() => { wait(); begin(e.pointerId, y); }, 340);
  });
  row.addEventListener('pointermove', (e) => { if (Math.hypot(e.clientX - x, e.clientY - y) > 8) wait(); });
  for (const t of ['pointerup', 'pointercancel', 'pointerleave']) row.addEventListener(t, wait);
  // With a row in hand, the page under it stays put.
  row.addEventListener('touchmove', (e) => { if (reordering && e.cancelable) e.preventDefault(); }, { passive: false });
  row.addEventListener('contextmenu', (e) => e.preventDefault());
  const begin = (pointer, y) => {
    closeRow();
    reordering = true;
    try { row.setPointerCapture(pointer); } catch { /* the finger already lifted */ }
    const list = [...row.parentNode.children].filter((c) => !c.dataset.leaving);
    sibs = list.map((el) => ({ el, top: el.offsetTop, h: el.offsetHeight }));
    from = to = list.indexOf(row);
    step = row.offsetHeight + parseFloat(getComputedStyle(row).marginBottom);
    y0 = last = y;
    scroll0 = scroller.scrollTop;
    sibs.forEach((s, i) => { if (i !== from) s.el.style.transition = `transform .32s ${SPRING}`; });
    row.classList.add('lift');
    buzz(10);
    raf = requestAnimationFrame(place);
    swallow = Infinity; // lifting the finger must not press anything
    let moved = false;
    const move = (ev) => { last = ev.clientY; if (Math.abs(last - y) > 6) moved = true; };
    const up = async (ev) => {
      swallow = performance.now() + 80;
      row.removeEventListener('pointermove', move);
      row.removeEventListener('pointerup', up);
      row.removeEventListener('pointercancel', up);
      cancelAnimationFrame(raf);
      const others = sibs.filter((_, i) => i !== from);
      const rest = to > from ? sibs[to].top + sibs[to].h - sibs[from].h - sibs[from].top : sibs[to].top - sibs[from].top;
      const now = row.style.transform || 'none';
      row.classList.remove('lift');
      row.style.transform = `translateY(${rest}px)`;
      await gone(animate(row, [{ transform: now }, { transform: `translateY(${rest}px)` }], 260));
      sibs.forEach((s) => { s.el.style.transition = 'none'; s.el.style.transform = ''; });
      if (to !== from) row.parentNode.insertBefore(row, others[to]?.el || null);
      row.offsetHeight;
      sibs.forEach((s) => { s.el.style.transition = ''; });
      reordering = false;
      drop(others[to - 1]?.el.dataset.key, others[to]?.el.dataset.key, to !== from);
      if (!moved && ev.type === 'pointerup') tap();
    };
    row.addEventListener('pointermove', move);
    row.addEventListener('pointerup', up);
    row.addEventListener('pointercancel', up);
  };
}

// A small burst for finishing the last thing.
export function party(at) {
  buzz(20);
  if (calm.matches) return;
  const r = at?.getBoundingClientRect(), x = r ? r.left + r.width / 2 : innerWidth / 2, y = r ? r.top + r.height / 2 : innerHeight / 3;
  const box = h('div.party', { 'aria-hidden': 'true' });
  document.body.append(box);
  const colors = ['accent', 'mate', 'amber', 'sky', 'coral', 'violet'];
  for (let i = 0; i < 34; i++) {
    const bit = h('i', { '--c': `var(--${colors[i % 6]})` }), a = Math.random() * Math.PI * 2, far = 70 + Math.random() * 150, dx = Math.cos(a) * far, dy = Math.sin(a) * far - 90;
    box.append(bit);
    bit.animate([
      { transform: `translate(${x}px, ${y}px) scale(.3)`, opacity: 1 },
      { transform: `translate(${x + dx}px, ${y + dy}px) rotate(${a * 200}deg)`, opacity: 1, offset: .45, easing: 'ease-in' },
      { transform: `translate(${x + dx * 1.25}px, ${y + dy + 260}px) rotate(${a * 460}deg)`, opacity: 0 },
    ], { duration: 1100 + Math.random() * 500, easing: 'cubic-bezier(.15,.8,.4,1)', fill: 'both' });
  }
  setTimeout(() => box.remove(), 1700);
}

export function setup() {
  setupSheet();
  // Lets iOS show pressed states on touch.
  document.addEventListener('touchstart', () => {}, { passive: true });
  // The tap that ends a drag must not also press what is under it.
  document.addEventListener('click', (e) => { if (performance.now() < swallow) { e.stopPropagation(); e.preventDefault(); } }, true);
  document.addEventListener('pointerdown', (e) => { if (openRow && !openRow.row.contains(e.target)) closeRow(); }, true);
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  // Keep sheets sitting on top of the keyboard, and the page itself still.
  const vv = window.visualViewport;
  if (vv) {
    let blind = false, wait, last = 0, gliding;
    const typing = () => document.activeElement?.matches('textarea, input:not([type=checkbox], [type=date], [type=time], [type=color], [type=file])');
    const fit = () => {
      // iPhones shrink innerHeight together with the visible part, so compare with the page itself.
      const full = document.body.offsetHeight;
      let kb = Math.max(0, Math.round(full - vv.height));
      if (kb <= 80) kb = 0;
      // Some versions never report the keyboard. Then leave the usual room for one.
      if (!kb && blind && typing()) kb = Math.round(full * .46);
      const el = $('#sheet'), moved = kb !== last && sheetOpen(), from = moved && el.getBoundingClientRect().top;
      last = kb;
      document.documentElement.style.setProperty('--kb', kb + 'px');
      document.body.classList.toggle('kb', kb > 0);
      // The popup changes size and place at once, then glides there from where it was.
      if (moved) {
        gliding?.cancel();
        gliding = animate(el, [{ transform: `translateY(${from - el.offsetTop}px)` }, { transform: 'none' }], 440);
      }
      if (scrollY || vv.offsetTop) scrollTo(0, 0);
      if (kb && sheetOpen() && typing()) requestAnimationFrame(show);
    };
    // Keeps the box being typed in clear of the keyboard and the bar that floats above it.
    const show = () => {
      const body = $('#sheet .body'), at = document.activeElement;
      if (!body?.contains(at)) return;
      const a = at.getBoundingClientRect(), b = body.getBoundingClientRect(), low = b.bottom - ($('#sheet .foot') ? 10 : 56);
      if (a.bottom > low) body.scrollTop += a.bottom - low;
      else if (a.top < b.top) body.scrollTop -= b.top - a.top + 8;
    };
    const phone = /iPhone|iPod/.test(navigator.userAgent);
    document.addEventListener('focusin', () => {
      clearTimeout(wait);
      fit();
      if (typing()) wait = setTimeout(() => { blind = phone && document.body.offsetHeight - vv.height <= 80; fit(); }, 600);
    });
    document.addEventListener('focusout', () => { clearTimeout(wait); wait = setTimeout(fit, 60); });
    vv.addEventListener('resize', () => { if (document.body.offsetHeight - vv.height > 80) blind = false; fit(); });
    vv.addEventListener('scroll', fit);
  }
}
