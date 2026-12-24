// Notifications: the page with a switch for each kind, and this phone's address for them.
// The choices stay on this phone and are sent to the service, which does the sending.
import * as S from './store.js';
import { PUSH_KEY } from './config.js';
import { h, toast, sheet, popup, closePopup, sheetOpen, popupOpen, seg, animate, buzz } from './ui.js';
import { datePill } from './common.js';
import * as D from './dates.js';

const KEY = 'ours.push';
const DEFAULTS = { on: false, plans: true, lead: 30, tasks: true, morning: true, at: '08:00', love: true, added: true, given: true, urgent: true };
const prefs = () => {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { ...DEFAULTS }; }
};
const keep = (p) => localStorage.setItem(KEY, JSON.stringify(p));

const able = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const allowed = () => able() && Notification.permission === 'granted';
export const isOn = () => prefs().on && allowed();

const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
async function register() {
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(PUSH_KEY) });
  const { endpoint, keys } = sub.toJSON(), { on, ...wants } = prefs();
  await S.api('/push/save', { dev: S.me().dev, endpoint, ...keys, tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', prefs: wants });
}

// One at a time, so the last choice is the one that sticks.
let line = Promise.resolve();
const send = () => (line = line.catch(() => {}).then(register));

// Has to run from a tap, or the phone won't ask.
async function turnOn() {
  if (Notification.permission !== 'granted' && await Notification.requestPermission() !== 'granted') return 'blocked';
  keep({ ...prefs(), on: true });
  try { await send(); return ''; } catch (e) {
    console.error(e);
    keep({ ...prefs(), on: false });
    return 'failed';
  }
}
export async function turnOff() {
  keep({ ...prefs(), on: false });
  await S.api('/push/off', {}).catch(() => {});
  if (able()) await navigator.serviceWorker.getRegistration().then((r) => r?.pushManager.getSubscription()).then((s) => s?.unsubscribe()).catch(() => {});
}

// Each opening tells the service this phone's current address and time zone.
export const refresh = () => { if (isOn()) send().catch(() => {}); };

// After the app is added again, the phone has to be asked again.
export function askAgain() {
  if (!prefs().on || !able() || Notification.permission !== 'default' || popupOpen() || sheetOpen()) return;
  popup('Notifications', h('div.stack', null, h('h2', null, 'Turn notifications back on?'), h('p', null, 'Your choices came back, but your phone has to allow them again.'),
    h('button.main', { onclick: async () => { closePopup(); const why = await turnOn(); toast(why ? 'Notifications are off' : 'Notifications are on'); } }, 'Turn on'),
    h('button.plain', { onclick: () => { keep({ ...prefs(), on: false }); closePopup(); } }, 'Not now')));
}

export function page(back) {
  const err = h('p.error', { role: 'alert' });
  if (!able()) {
    return sheet('Notifications', [h('p', null, 'Notifications work once Ours is on your Home Screen and opened from there. An iPhone needs iOS 16.4 or newer.')], { back });
  }
  const p = prefs(), name = S.partner()?.name || 'Your partner';
  const change = (more) => {
    Object.assign(p, more);
    keep({ ...prefs(), ...more });
    send().then(() => { err.textContent = ''; }, () => { err.textContent = 'That will be saved the next time you’re online.'; });
  };
  const toggle = (key, title, sub, shown) => {
    const input = h('input.switch', { type: 'checkbox', role: 'switch', checked: p[key], 'aria-label': title, onchange: () => { buzz(5); if (shown) shown.hidden = !input.checked; change({ [key]: input.checked }); } });
    if (shown) shown.hidden = !p[key];
    return h('label.line.kind', null, h('span', null, title, h('small', null, sub)), input);
  };
  const lead = h('div.under', null, seg([[0, 'At start'], [10, '10 min'], [30, '30 min'], [60, '1 hour']], p.lead, (n) => change({ lead: n }), 'How early'));
  const clock = h('input', { type: 'time', value: p.at, 'aria-label': 'Morning time' });
  clock.addEventListener('change', () => { if (clock.value) change({ at: clock.value }); });
  const hour = h('div.line', null, h('span', null, 'Time'), datePill(clock, (t) => D.short(t || p.at)));

  const test = h('button.plain.soft', { onclick: async () => {
    test.disabled = true;
    try {
      const { status } = await S.api('/push/test', {});
      if (status < 200 || status > 299) throw new Error(String(status));
      err.textContent = '';
      toast('Sent. It should show in a few seconds.');
    } catch (e) { console.error(e); err.textContent = 'The test couldn’t be sent. Turn notifications off and on, then try again.'; }
    test.disabled = false;
  } }, 'Send a test');
  const rest = h('div.stack', { hidden: !isOn() },
    h('h3', null, 'Reminders'),
    h('div.group', null, toggle('plans', 'Plans', 'Before a plan starts', lead), lead),
    h('div.group', null, toggle('tasks', 'To-dos', 'When one with a time is due'),
      toggle('morning', 'Today at a glance', 'Plans, to-dos and dinner', hour), hour),
    h('h3', null, `From ${name}`),
    h('div.group', null, toggle('love', 'Love notes', 'When one is left for you'),
      toggle('added', 'New plans', 'Added to the calendar'),
      toggle('given', 'New to-dos', 'For you, or for either of you'),
      toggle('urgent', 'Urgent items', 'Marked urgent on the buy list')),
    test);
  const master = h('input.switch', { type: 'checkbox', role: 'switch', checked: isOn(), 'aria-label': 'Notifications', onchange: async () => {
    buzz();
    err.textContent = '';
    if (!master.checked) { rest.hidden = true; return turnOff(); }
    master.disabled = true;
    const why = await turnOn();
    master.disabled = false;
    master.checked = !why;
    rest.hidden = !!why;
    if (why === 'blocked') err.textContent = 'Your phone is blocking them. Open the Settings app, tap Notifications, then Ours, and turn on Allow Notifications.';
    else if (why) err.textContent = 'Couldn’t turn them on. Check your internet and try again.';
    else animate(rest, [{ opacity: 0, transform: 'translateY(-10px)' }, { opacity: 1, transform: 'none' }], 340);
  } });
  sheet('Notifications', [h('div.group', null, h('label.line', null, h('span', null, 'Allow notifications'), master)), err, rest,
    h('p.hint', null, 'These choices are only for this phone.')], { back });
}
