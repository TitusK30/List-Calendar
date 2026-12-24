// Small pieces every page uses.
import * as D from './dates.js';
import * as S from './store.js';
import { h, toast } from './ui.js';

export const COLORS = [['green', 'Us'], ['sky', 'Work'], ['amber', 'Home'], ['coral', 'Health'], ['violet', 'Fun'], ['slate', 'Other']];
// Every category in order: the built-in ones that are still wanted, then people's own.
export function cats() {
  const own = S.all('c').filter((r) => r.name && !COLORS.some(([c]) => r.id === `c_${c}`)).map((r) => ({ c: r.id.slice(2), name: r.name, ord: r.ord || 0 }));
  const first = COLORS.filter(([c]) => !S.get(`c_${c}`)?.del).map(([c]) => ({ c, name: colorName(c), ord: -1 }));
  return [...first, ...own.sort((a, b) => a.ord - b.ord || a.c.localeCompare(b.c))];
}
export function colorVar(c) {
  const x = S.get(`c_${c}`)?.x;
  if (/^#[0-9a-f]{6}$/i.test(x)) return x;
  return `var(--${COLORS.some(([k]) => k === c) ? c : 'slate'})`;
}
export const colorName = (c) => S.get(`c_${c}`)?.name || COLORS.find(([k]) => k === c)?.[1] || 'Other';
export const initial = (n) => ([...(n || '').trim()][0] || '♥').toUpperCase();
export const count = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;

export function dayLabel(d) {
  const n = D.diff(D.today(), d);
  if (n === 0) return 'Today';
  if (n === 1) return 'Tomorrow';
  if (n === -1) return 'Yesterday';
  if (n > 0 && n < 7) return D.fmt(d, { weekday: 'long' });
  return D.fmt(d, { weekday: 'short', month: 'short', day: 'numeric' });
}
export const dayOf = (ms) => D.today(new Date(ms));

export function removeWithUndo(id, name) {
  S.remove(id);
  toast(`Deleted ${name}`, 'Undo', () => S.restore(id));
}

// Rows to light up for a moment: what just came in, or was just added.
let lit = new Set();
export const isLit = (id) => lit.has(id);
export function light(ids, fn) {
  lit = new Set(ids);
  try { fn(); } finally { lit = new Set(); }
}

// The phone's own date or time picker, under text that is easier to read.
export function datePill(input, read) {
  const text = h('span'), show = () => { text.textContent = read(input.value); };
  input.addEventListener('change', show);
  input.addEventListener('click', () => { try { input.showPicker?.(); } catch { /* the phone opens it by itself */ } });
  show();
  return Object.assign(h('label.datepill', null, text, input), { show });
}
