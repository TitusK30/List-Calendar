// "Dinner with Mom Friday at 6" -> { title, s, e, st, et, a, r }. Only fields it is
// sure about are filled in. Returns null when there is no day or time in the text.
import * as D from './dates.js';

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const DAY_RE = '(sun(?:day)?|mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:rs?(?:day)?)?|fri(?:day)?|sat(?:urday)?)';
const MONTH_RE = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
const NUM = '(\\d{1,2})(?:st|nd|rd|th)?';
const TIME = '(\\d{1,2})(?::([0-5]\\d))?\\s*(am|pm|a\\.m\\.|p\\.m\\.|a|p)?';
const which = (list, w) => list.findIndex((x) => x.startsWith(w.toLowerCase().slice(0, 3)));
const p2 = (n) => String(n).padStart(2, '0');

export function parse(text, today, base = today) {
  let rest = ` ${text} `;
  const got = {};
  // Match a phrase, remember what it means, and take it out of the title.
  const take = (re, fn) => {
    const m = rest.match(new RegExp(`(?<=[\\s,])${re}(?=[\\s,.!?])`, 'i'));
    if (!m || fn(m) === false) return false;
    rest = rest.slice(0, m.index) + ' ' + rest.slice(m.index + m[0].length);
    return true;
  };
  const nextDay = (w, extra = 0) => D.add(today, ((w - D.weekday(today) + 7) % 7) + extra);
  const monthDay = (m, d, y) => {
    if (d < 1 || d > 31 || m < 0 || m > 11) return null;
    const yy = y ? (y < 100 ? 2000 + y : y) : D.year(today);
    if (d > D.daysIn(yy, m)) return null;
    const s = D.make(yy, m, d);
    return !y && s < D.add(today, -31) ? D.make(yy + 1, m, d) : s;
  };
  const day = (s) => { if (!s) return false; got.s = s; };

  /* Repeats */
  take(`(?:every|each)\\s+${DAY_RE}s?`, (m) => { got.r = 'w'; got.s = nextDay(which(DAYS, m[1])); })
    || take('(?:every|each)\\s+(week|month|year)', (m) => { got.r = m[1][0].toLowerCase(); })
    || take('(weekly|monthly|yearly|annually)', (m) => { got.r = { w: 'w', m: 'm', y: 'y', a: 'y' }[m[1][0].toLowerCase()]; });

  /* Days */
  const thru = '\\s*(?:-|–|to|through|thru|until)\\s*';
  let evening = false;
  take(`(?:on\\s+|from\\s+)?${MONTH_RE}\\s+${NUM}${thru}(?:${MONTH_RE}\\s+)?${NUM}`, (m) => {
    const a = monthDay(which(MONTHS, m[1]), +m[2]);
    if (!a) return false;
    const b = monthDay(which(MONTHS, m[3] || m[1]), +m[4]);
    if (!b) return false;
    got.s = a; got.e = b < a ? D.make(D.year(b) + 1, D.month(b), D.dom(b)) : b;
  })
    || take(`(?:on\\s+)?(?:the\\s+)?${MONTH_RE}\\s+${NUM}(?:,?\\s+(\\d{4}))?`, (m) => day(monthDay(which(MONTHS, m[1]), +m[2], +m[3])))
    || take(`(?:on\\s+)?(?:the\\s+)?${NUM}\\s+(?:of\\s+)?${MONTH_RE}(?:,?\\s+(\\d{4}))?`, (m) => day(monthDay(which(MONTHS, m[2]), +m[1], +m[3])))
    || take('(?:on\\s+)?(\\d{1,2})/(\\d{1,2})(?:/(\\d{2}|\\d{4}))?', (m) => day(monthDay(+m[1] - 1, +m[2], +m[3])))
    || take('(?:the\\s+)?day after tomorrow', () => day(D.add(today, 2)))
    || take('(tomorrow|tmrw)(?:\\s+(morning|afternoon|evening|night))?', (m) => { evening = /even|night/i.test(m[2] || ''); day(D.add(today, 1)); })
    || take('(tonight|this evening)', () => { evening = true; day(today); })
    || take('today', () => day(today))
    || take('in\\s+(\\d{1,3}|a|two|three)\\s+(day|week|month)s?', (m) => {
      const n = { a: 1, two: 2, three: 3 }[m[1].toLowerCase()] || +m[1], u = m[2].toLowerCase();
      if (u === 'month') {
        const t = D.make(D.year(today), D.month(today) + n, 1);
        day(D.make(D.year(t), D.month(t), Math.min(D.dom(today), D.daysIn(D.year(t), D.month(t)))));
      } else day(D.add(today, n * (u === 'week' ? 7 : 1)));
    })
    || (!got.r && take(`(?:on\\s+)?${DAY_RE}${thru}${DAY_RE}`, (m) => {
      got.s = nextDay(which(DAYS, m[1]));
      got.e = D.add(got.s, (which(DAYS, m[2]) - which(DAYS, m[1]) + 7) % 7);
    }))
    // "Next Friday" is the one in the week after this one.
    || (!got.r && take(`next\\s+${DAY_RE}`, (m) => {
      const w = which(DAYS, m[1]), s = nextDay(w);
      day(D.weekday(today) < w || D.weekday(today) === w ? D.add(s, 7) : s);
    }))
    // Short names like "sat" and "sun" are also words, so those need "on" or "this".
    || (!got.r && take(`(?:on\\s+|this\\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)(?:\\s+(morning|afternoon|evening|night))?`, (m) => { evening = /even|night/i.test(m[2] || ''); day(nextDay(which(DAYS, m[1]))); }))
    || (!got.r && take(`(?:on\\s+|this\\s+)${DAY_RE}`, (m) => day(nextDay(which(DAYS, m[1])))))
    || take('on\\s+the\\s+(\\d{1,2})(?:st|nd|rd|th)', (m) => {
      let y = D.year(today), mo = D.month(today);
      if (+m[1] < D.dom(today)) mo++;
      const first = D.make(y, mo, 1);
      return day(monthDay(D.month(first), +m[1], D.year(first)));
    });

  /* Times */
  const evenish = evening || /\b(dinner|supper|movie|date night|drinks|party|concert)\b/i.test(text);
  const clock = (h, min, ap, hint) => {
    h = +h;
    if (h > 23) return null;
    ap = (ap || hint || '')[0]?.toLowerCase();
    if (ap && (h < 1 || h > 12)) return null;
    if (ap === 'p') h = h % 12 + 12;
    else if (ap === 'a') h %= 12;
    else if (h >= 1 && h <= (evenish ? 11 : 7)) h += 12; // "at 6" means the evening
    return `${p2(h)}:${min || '00'}`;
  };
  const range = (m) => {
    // A lone "6-8" could be anything, so it needs "from", "at", minutes or am/pm.
    if (!/^\s*(from|at)\b/i.test(m[0]) && !m[2] && !m[3] && !m[5] && !m[6]) return false;
    let a = clock(m[1], m[2], m[3], m[3] ? '' : m[6]);
    const b = clock(m[4], m[5], m[6], m[6] ? '' : m[3]);
    if (!a || !b) return false;
    if (a > b && !m[3] && m[6]) a = clock(m[1], m[2], 'a') < b ? clock(m[1], m[2], 'a') : a; // "11-1pm"
    got.st = a; got.et = b > a ? b : a;
  };
  const single = (m) => { const t = clock(m[1], m[2], m[3]); if (!t) return false; got.st = t; };
  take(`(?:from\\s+|at\\s+)?${TIME}\\s*(?:-|–|to|until|til)\\s*${TIME}`, range)
    || take(`(?:at|@)\\s*${TIME}`, single)
    || take('(?:at\\s+)?(noon|midday)', () => { got.st = '12:00'; })
    || take('(\\d{1,2})(?::([0-5]\\d))?\\s*(am|pm|a\\.m\\.|p\\.m\\.)', single)
    || take('(\\d{1,2}):([0-5]\\d)', single);

  if (!got.s && !got.st && !got.r) return null;
  const title = rest.replace(/\s+/g, ' ').replace(/\s+([,.!?])/g, '$1').replace(/^[\s,.-]+|[\s,-]+$/g, '').replace(/\s+(on|at|from|for|this)$/i, '');
  const s = got.s || base;
  const out = { title: title ? title[0].toUpperCase() + title.slice(1) : '', s, e: got.e || s, r: got.r || '', a: got.st ? 0 : 1 };
  if (got.st) {
    const [h, m] = got.st.split(':').map(Number);
    out.st = got.st;
    out.et = got.et || (h >= 23 ? '23:59' : `${p2(h + 1)}:${p2(m)}`);
  }
  return out;
}
