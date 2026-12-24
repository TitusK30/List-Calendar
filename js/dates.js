// Dates are plain 'YYYY-MM-DD' strings in local calendar terms. Arithmetic runs
// in UTC so daylight saving changes can never shift a day.
const DAY = 864e5;
const p2 = (n) => String(n).padStart(2, '0');
const toMs = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
const fromMs = (ms) => new Date(ms).toISOString().slice(0, 10);

export const make = (y, m, d) => fromMs(Date.UTC(y, m, d));
export const today = (now = new Date()) => `${now.getFullYear()}-${p2(now.getMonth() + 1)}-${p2(now.getDate())}`;
export const add = (s, n) => fromMs(toMs(s) + n * DAY);
export const diff = (a, b) => Math.round((toMs(b) - toMs(a)) / DAY);
export const weekday = (s) => new Date(toMs(s)).getUTCDay();
export const year = (s) => +s.slice(0, 4);
export const month = (s) => +s.slice(5, 7) - 1;
export const dom = (s) => +s.slice(8, 10);
export const daysIn = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
export const fmt = (s, opts) => new Intl.DateTimeFormat(undefined, { ...opts, timeZone: 'UTC' }).format(toMs(s));

export const time = (hm) =>
  new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' })
    .format(Date.UTC(2020, 0, 1, +hm.slice(0, 2), +hm.slice(3, 5)));

// Easy to scan: "6 PM", and "10 – 11:30 AM" when both ends share it.
export const short = (hm) => time(hm).replace(/^(\d+):00(?=\s?[AP]M$)/i, '$1');
export function range(from, to) {
  const a = short(from);
  if (!to || to === from) return a;
  const b = short(to), half = /\s?[AP]M$/i;
  return `${a.match(half)?.[0] === b.match(half)?.[0] ? a.replace(half, '') : a} – ${b}`;
}

// Does a repeat of `ev` begin on `day`? The 31st falls back to a short month's last day.
function beginsOn(ev, day) {
  if (day < ev.s) return false;
  if (day === ev.s) return true;
  if (!ev.r) return false;
  if (ev.r === 'w') return diff(ev.s, day) % 7 === 0;
  if (ev.r === 'y' && month(day) !== month(ev.s)) return false;
  return dom(day) === Math.min(dom(ev.s), daysIn(year(day), month(day)));
}

// Start date of the occurrence of `ev` that covers `day`, or null.
export function occurrence(ev, day) {
  if (!ev.s) return null;
  const end = ev.e && ev.e > ev.s ? ev.e : ev.s;
  if (!ev.r) return ev.s <= day && day <= end ? ev.s : null;
  const span = Math.min(diff(ev.s, end), 366);
  for (let k = 0; k <= span; k++) {
    const start = add(day, -k);
    if (start < ev.s) break;
    if (beginsOn(ev, start)) return start;
  }
  return null;
}

// Everything on `day`: all-day first, then by start time.
export function eventsOn(events, day) {
  const out = [];
  for (const ev of events) {
    const start = occurrence(ev, day);
    if (start) out.push({ ev, start, day, n: diff(start, day), span: Math.max(0, diff(ev.s, ev.e || ev.s)) });
  }
  const key = (o) => (o.ev.a || o.n > 0 ? '' : o.ev.st || '');
  return out.sort((a, b) => key(a).localeCompare(key(b)) || (a.ev.t || '').localeCompare(b.ev.t || ''));
}

export const firstWeekday = (() => {
  try {
    const l = new Intl.Locale(navigator.language);
    return ((l.getWeekInfo?.() ?? l.weekInfo)?.firstDay ?? 7) % 7;
  } catch { return 0; }
})();

export function monthCells(y, m, first = firstWeekday) {
  const lead = (weekday(make(y, m, 1)) - first + 7) % 7;
  return [...Array(lead).fill(null), ...Array.from({ length: daysIn(y, m) }, (_, i) => make(y, m, i + 1))];
}
