// Color themes. Each phone keeps its own, so this never syncs.
const KEY = 'ours.look';
export const LOOKS = [
  ['evergreen', 'Evergreen', '#2f7567'], ['ocean', 'Ocean', '#2d6c9e'], ['rose', 'Rose', '#b04a6b'],
  ['lavender', 'Lavender', '#7059a8'], ['clay', 'Clay', '#a8593a'], ['ink', 'Ink', '#3c4650'],
];
export const MODES = [['', 'Auto'], ['light', 'Light'], ['dark', 'Dark']];

export function current() {
  try { return { look: 'evergreen', mode: '', ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { look: 'evergreen', mode: '' }; }
}
export function apply(next) {
  const v = { ...current(), ...next };
  if (next) localStorage.setItem(KEY, JSON.stringify(v));
  const root = document.documentElement;
  root.dataset.look = v.look;
  root.dataset.mode = v.mode;
  // The strip behind the clock follows the page.
  const bg = getComputedStyle(document.body).backgroundColor;
  for (const m of document.querySelectorAll('meta[name=theme-color]')) m.content = bg;
}
