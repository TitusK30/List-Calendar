// Themes. A theme is a background, a button color and six event colors. Every other
// color is worked out from those, so any mix stays readable. Each phone keeps its own.
const KEY = 'ours.look';
export const THEMES = [
  ['blush', 'Blush', '#fbdde5', '#b5305e'], ['bubblegum', 'Bubblegum', '#ffc2d6', '#a01c55'], ['peach', 'Peach', '#ffdfcd', '#b0451f'],
  ['butter', 'Butter', '#fff0be', '#8a5a00'], ['mint', 'Mint', '#d2f0e1', '#1d6b55'], ['sky', 'Sky', '#d2e8fc', '#1f5f9e'],
  ['lilac', 'Lilac', '#e6dcfb', '#6a45b0'], ['sand', 'Sand', '#f0e4d3', '#8b5a34'], ['cloud', 'Cloud', '#f8fafc', '#3b6fb6'],
  ['evergreen', 'Evergreen', '#fbfcfb', '#2f7567'], ['midnight', 'Midnight', '#121b2e', '#8db8ff'], ['forest', 'Forest', '#10211b', '#7cc9b7'],
  ['plum', 'Plum', '#27172f', '#dfa6f2'], ['wine', 'Wine', '#2d131b', '#ff9fb3'], ['cocoa', 'Cocoa', '#251b15', '#f0b48a'], ['black', 'Black', '#000000', '#f2f2f2'],
].map(([id, name, bg, accent]) => ({ id, name, bg, accent }));
export const BACKGROUNDS = ['#ffffff', '#fbdde5', '#ffb3cc', '#ffcdb2', '#ffe9a8', '#cdeccf', '#bfe9e4', '#c9e2fb', '#dccff8', '#e9dccb', '#3a2140', '#16213a', '#12261f', '#000000'];
export const ACCENTS = ['#d6336c', '#b5305e', '#d9480f', '#b7791f', '#5c8a1e', '#2f7567', '#1489a6', '#2563c9', '#6a45b0', '#a33bb8', '#7a4a2b', '#3c4650'];
const KINDS = ['green', 'sky', 'amber', 'coral', 'violet', 'slate'];

/* ---------- Color math, in OKLCH so steps look even ---------- */
const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const gam = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
const rgb = (hex) => [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16) / 255));
export function toLch(hex) {
  const [r, g, b] = rgb(hex);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(A, B), (Math.atan2(B, A) * 180 / Math.PI + 360) % 360];
}
export function toHex([L, C, H]) {
  L = Math.max(0, Math.min(1, L));
  for (;; C -= 0.004) { // drain color until the screen can show it
    const a = Math.max(0, C) * Math.cos(H * Math.PI / 180), b = Math.max(0, C) * Math.sin(H * Math.PI / 180);
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    const out = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
    if (C <= 0 || out.every((v) => v > -0.0005 && v < 1.0005)) return '#' + out.map((v) => Math.round(gam(Math.max(0, Math.min(1, v))) * 255).toString(16).padStart(2, '0')).join('');
  }
}
const lum = (hex) => { const [r, g, b] = rgb(hex); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const mix = (a, b, k) => { const x = rgb(a).map(gam), y = rgb(b).map(gam); return '#' + x.map((v, i) => Math.round((v * (1 - k) + y[i] * k) * 255).toString(16).padStart(2, '0')).join(''); };
const best = (bg) => (contrast('#ffffff', bg) >= contrast('#000000', bg) ? '#ffffff' : '#000000');
// Moves a color lighter or darker, keeping its hue, until it can be read on every `on`.
function readable(hex, on, need) {
  let [L, C, H] = toLch(hex);
  const step = best(on[0]) === '#ffffff' ? 0.02 : -0.02;
  for (let i = 0; i < 50 && on.some((b) => contrast(hex, b) < need); i++) { L += step; hex = toHex([L, C, H]); }
  return hex;
}
const apart = (a, b) => { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d); };

/* Event colors lead with the theme's own color, and none of the rest repeat it. */
export function eventColors({ bg, accent, cats = {} }) {
  const [, c, hue] = toLch(accent), dark = best(bg) === '#ffffff';
  const first = c < 0.04 ? '#cf5f9a' : accent, h0 = toLch(first)[2];
  const base = { green: first, sky: '#4487cf', amber: '#d9962a', coral: '#e26a58', violet: '#8f74c9', slate: '#74838a' };
  const spare = ['#cf5f9a', '#6d9a3a', '#2b9bb5'];
  for (const k of ['sky', 'amber', 'coral', 'violet']) {
    if (apart(toLch(base[k])[2], h0) > 24) continue;
    const taken = KINDS.filter((x) => x !== k && x !== 'slate').map((x) => toLch(base[x])[2]);
    const room = (x) => Math.min(...taken.map((t) => apart(t, toLch(x)[2])));
    base[k] = spare.reduce((a, b) => (room(b) > room(a) ? b : a));
  }
  const out = {};
  for (const k of KINDS) {
    const [L, C, H] = toLch(cats[k] || base[k]);
    out[k] = cats[k] || toHex([dark ? Math.max(L, 0.74) : Math.min(Math.max(L, 0.5), 0.68), dark ? Math.min(C, 0.13) : C, H]);
  }
  return out;
}

export function tokens(t) {
  const { bg } = t, dark = best(bg) === '#ffffff', [L, C, H] = toLch(bg);
  let ink = toHex(dark ? [0.95, Math.min(C, 0.02), H] : [0.27, Math.min(C, 0.035), H]);
  if (contrast(ink, bg) < 7) ink = best(bg);
  const card = dark ? toHex([L + 0.055, C, H]) : mix(bg, '#ffffff', 0.72);
  const soft = dark ? mix(bg, '#ffffff', 0.1) : mix(bg, toHex([0.45, Math.min(Math.max(C, 0.02), 0.1), H]), 0.085);
  const line = mix(bg, ink, dark ? 0.17 : 0.13);
  const accent = readable(t.accent, [soft, bg], 4.5);
  const [aL, aC, aH] = toLch(accent);
  const mate = toHex([aL, Math.max(aC, 0.1), aH + (aC < 0.04 ? 0 : 150)]);
  const out = {
    bg, card, soft, ink, line, accent, mate,
    dim: readable(mix(ink, bg, 0.36), [soft, bg], 4.5),
    on: best(accent), 'on-mate': best(mate),
  };
  return { dark, vars: { ...out, ...eventColors(t) } };
}
// The same theme after dark, for phones that switch at sunset.
export function night(t) {
  if (best(t.bg) === '#ffffff') return t;
  const [, c, h] = toLch(t.bg), [, ac, ah] = toLch(t.accent);
  const hue = c < 0.012 ? ah : h;
  return { ...t, bg: toHex([0.21, Math.min(0.035, Math.max(0.012, c)), hue]), accent: toHex([0.82, Math.min(ac, 0.12), ah]) };
}

/* ---------- Saved choice ---------- */
const OLD = { evergreen: ['evergreen', 'forest'], ocean: ['cloud', 'midnight'], rose: ['blush', 'wine'], lavender: ['lilac', 'plum'], clay: ['sand', 'cocoa'], ink: ['cloud', 'black'] };
export function current() {
  let v = {};
  try { v = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { /* start fresh */ }
  if (v.look && !v.bg) { // saved by an earlier version
    const [day, dusk] = OLD[v.look] || OLD.evergreen;
    v = { id: v.mode === 'dark' ? dusk : day, auto: !v.mode };
  }
  const t = THEMES.find((x) => x.id === v.id) || THEMES.find((x) => x.id === 'evergreen');
  return { id: v.id === 'own' ? 'own' : t.id, bg: v.bg || t.bg, accent: v.accent || t.accent, cats: v.cats || {}, auto: v.auto ?? true };
}
export const nameOf = (t) => THEMES.find((x) => x.id === t.id)?.name || 'Your own';

const phoneDark = matchMedia('(prefers-color-scheme: dark)');
export function apply(change) {
  const t = { ...current(), ...change };
  const { dark, vars } = tokens(t.auto && phoneDark.matches ? night(t) : t);
  const css = Object.entries(vars).map(([k, v]) => `--${k}:${v}`).join(';') + `;color-scheme:${dark ? 'dark' : 'light'}`;
  document.documentElement.style.cssText = css + (document.documentElement.style.getPropertyValue('--kb') ? `;--kb:${document.documentElement.style.getPropertyValue('--kb')}` : '');
  // The strip behind the clock follows the page.
  for (const m of document.querySelectorAll('meta[name=theme-color]')) { const n = m.cloneNode(); n.content = vars.bg; m.replaceWith(n); }
  try { localStorage.setItem(KEY, JSON.stringify({ ...t, css, night: t.auto ? phoneDark.matches : null })); } catch { /* the theme still shows until the app closes */ }
}
phoneDark.addEventListener('change', () => apply());
