// Small pieces every page uses.
import * as D from './dates.js';
import * as S from './store.js';
import { toast } from './ui.js';

export const COLORS = [['green', 'Us'], ['sky', 'Work'], ['amber', 'Home'], ['coral', 'Health'], ['violet', 'Fun'], ['slate', 'Other']];
export const colorVar = (c) => `var(--${COLORS.some(([k]) => k === c) ? c : 'slate'})`;
export const colorName = (c) => S.get(`c_${c}`)?.name || COLORS.find(([k]) => k === c)[1];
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
