// Themes. A theme is a background, a button color and six event colors. Every other
// color is worked out from those, so any mix stays readable. Each phone keeps its own.
import { PAPERS, photo } from './papers.js';

const KEY = 'ours.look';
export const THEMES = [
  ['Light', [
    ['evergreen', 'Evergreen', '#fbfcfb', '#2f7567'], ['cloud', 'Cloud', '#f8fafc', '#3b6fb6'], ['paper', 'Paper', '#ffffff', '#1c1c1e'], ['stone', 'Stone', '#eceae6', '#57534e'],
    ['blush', 'Blush', '#fbdde5', '#b5305e'], ['rosewater', 'Rosewater', '#fff0f1', '#c2415d'], ['bubblegum', 'Bubblegum', '#ffc2d6', '#a01c55'], ['orchid', 'Orchid', '#f5d5f0', '#96308a'],
    ['peach', 'Peach', '#ffdfcd', '#b0451f'], ['apricot', 'Apricot', '#ffe6bf', '#a85410'], ['butter', 'Butter', '#fff0be', '#8a5a00'], ['lemon', 'Lemon', '#fff9c9', '#6f6400'],
    ['pistachio', 'Pistachio', '#e6f2c8', '#4f7016'], ['sage', 'Sage', '#dde6d6', '#4a6a45'], ['mint', 'Mint', '#d2f0e1', '#1d6b55'], ['seafoam', 'Seafoam', '#cdefec', '#0f6b70'],
    ['sky', 'Sky', '#d2e8fc', '#1f5f9e'], ['periwinkle', 'Periwinkle', '#dde1fd', '#4450b8'], ['lilac', 'Lilac', '#e6dcfb', '#6a45b0'], ['sand', 'Sand', '#f0e4d3', '#8b5a34'],
  ]],
  ['Bold', [
    ['coral', 'Coral', '#ff8f7a', '#7a1020'], ['tangerine', 'Tangerine', '#ffa94d', '#7a2e00'], ['sunflower', 'Sunflower', '#ffd43b', '#1f1f1f'], ['lime', 'Lime', '#c6e25a', '#2f4a00'],
    ['jade', 'Jade', '#5cc9a4', '#0a3b30'], ['lagoon', 'Lagoon', '#4fc3e0', '#0a3a5e'], ['flamingo', 'Flamingo', '#ff8fb8', '#7a0c45'], ['iris', 'Iris', '#a48bf0', '#2a1266'],
    ['cherry', 'Cherry', '#a81932', '#ffd9a0'], ['cobalt', 'Cobalt', '#1f3fae', '#ffd86b'], ['grape', 'Grape', '#5a2ca0', '#ffb3e6'], ['emerald', 'Emerald', '#0b5d46', '#ffe08a'],
  ]],
  ['Dark', [
    ['midnight', 'Midnight', '#121b2e', '#8db8ff'], ['forest', 'Forest', '#10211b', '#7cc9b7'], ['plum', 'Plum', '#27172f', '#dfa6f2'], ['wine', 'Wine', '#2d131b', '#ff9fb3'],
    ['cocoa', 'Cocoa', '#251b15', '#f0b48a'], ['black', 'Black', '#000000', '#f2f2f2'], ['graphite', 'Graphite', '#1d1f23', '#9ecbff'], ['deepsea', 'Deep sea', '#08262e', '#5fdcd2'],
    ['ember', 'Ember', '#170d0a', '#ff8a4c'], ['neon', 'Neon', '#08090d', '#6dff9c'], ['ultra', 'Ultraviolet', '#120a2a', '#b79bff'], ['gold', 'Gold', '#15120a', '#e8c468'],
  ]],
].map(([group, list]) => ({ group, list: list.map(([id, name, bg, accent]) => ({ id, name, bg, accent })) }));
const ALL = THEMES.flatMap((g) => g.list);
export const BACKGROUNDS = ['#ffffff', '#f3f1ec', '#fbdde5', '#ffb3cc', '#ff8fa8', '#ffcdb2', '#ffa94d', '#ffe9a8', '#ffd43b', '#dcefa8', '#cdeccf', '#7fd1ae', '#bfe9e4', '#c9e2fb', '#8cc4f5', '#dccff8', '#b39af0', '#e9dccb', '#a81932', '#5a2ca0', '#1f3fae', '#0b5d46', '#3a2140', '#16213a', '#12261f', '#2b1d14', '#1d1f23', '#000000'];
export const ACCENTS = ['#1c1c1e', '#d6336c', '#b5305e', '#e0312f', '#d9480f', '#b7791f', '#e8b923', '#5c8a1e', '#2f9e44', '#2f7567', '#1489a6', '#2563c9', '#4450b8', '#6a45b0', '#a33bb8', '#ff6fae', '#7a4a2b', '#3c4650', '#ffffff'];

// The parts of a style besides its colors. The first of each is how Ours comes.
export const PARTS = {
  btn: [['solid', 'Solid'], ['blend', 'Two-tone'], ['gloss', 'Glossy'], ['raised', '3D'], ['glow', 'Glow'], ['soft', 'Soft'], ['line', 'Outline']],
  font: [['round', 'Rounded'], ['clean', 'Clean'], ['serif', 'Storybook'], ['modern', 'Modern'], ['poster', 'Poster'], ['type', 'Typewriter'], ['play', 'Playful']],
  corner: [['soft', 'Soft'], ['round', 'Round'], ['sharp', 'Crisp']],
  card: [['soft', 'Filled'], ['raised', 'Raised'], ['line', 'Outline'], ['glass', 'Glass']],
  plan: [['tint', 'Tinted'], ['bold', 'Bold'], ['line', 'Outline']],
  depth: [['1', 'Faint'], ['2', 'Medium'], ['3', 'Strong']],
};
const FONTS = {
  round: 'ui-rounded, "SF Pro Rounded", system-ui, Inter, sans-serif',
  clean: '-apple-system, system-ui, Inter, sans-serif',
  serif: 'ui-serif, "New York", Georgia, serif',
  modern: '"Avenir Next", Avenir, "Century Gothic", system-ui, sans-serif',
  poster: 'Futura, "Jost", "Century Gothic", system-ui, sans-serif',
  type: '"American Typewriter", "Courier New", ui-monospace, monospace',
  play: '"Chalkboard SE", "Comic Sans MS", "Comic Neue", ui-rounded, system-ui, sans-serif',
};
export const fontOf = (id) => FONTS[id];

// Whole looks: colors, paper, buttons, lettering, corners, cards and plans together.
export const STYLES = [
  ['Classic', '#fbfcfb', '#2f7567'],
  ['Love letter', '#fbe3e6', '#b0254f', { paper: 'hearts', font: 'serif', card: 'raised' }],
  ['Cotton candy', '#ffd3e4', '#b0307a', { paper: 'blend', btn: 'blend', corner: 'round', card: 'glass', depth: '3' }],
  ['Daydream', '#d6eafd', '#2a68b0', { paper: 'clouds', btn: 'gloss', corner: 'round', depth: '3' }],
  ['Garden', '#e3f1da', '#3c6b35', { paper: 'flowers', font: 'serif', btn: 'soft' }],
  ['Sunset', '#ffe3c9', '#b83a1e', { paper: 'blend', font: 'modern', btn: 'blend', card: 'glass', depth: '3' }],
  ['Picnic', '#fffaf3', '#c22f35', { paper: 'gingham', font: 'serif', btn: 'raised', card: 'raised' }],
  ['Sticky note', '#fff2b3', '#7a4b00', { paper: 'lines', font: 'play', btn: 'raised', card: 'raised', plan: 'bold', depth: '2' }],
  ['Notebook', '#fcfcf7', '#28509e', { paper: 'grid', font: 'type', btn: 'line', corner: 'sharp', card: 'line', plan: 'line' }],
  ['Party', '#efe2ff', '#7a35c9', { paper: 'confetti', font: 'play', btn: 'raised', corner: 'round', plan: 'bold', depth: '3' }],
  ['Seaside', '#d0eff0', '#0d6a80', { paper: 'waves', font: 'modern', btn: 'blend', depth: '2' }],
  ['Minimal', '#ffffff', '#111111', { font: 'clean', btn: 'line', corner: 'sharp', card: 'line', plan: 'line' }],
  ['Poster', '#ffd43b', '#1a1a1a', { font: 'poster', corner: 'sharp', card: 'raised', plan: 'bold' }],
  ['Candy shop', '#ff9dc1', '#7a0c45', { paper: 'candy', font: 'play', btn: 'raised', corner: 'round', card: 'raised', plan: 'bold' }],
  ['Retro', '#f6dfb8', '#a63d1b', { paper: 'stripes', font: 'poster', btn: 'raised', card: 'raised', plan: 'bold' }],
  ['Starry night', '#121b2e', '#a9c6ff', { paper: 'night', btn: 'glow', corner: 'round', card: 'glass', depth: '3' }],
  ['Mountain', '#10211b', '#8fd6b4', { paper: 'hills', font: 'modern', btn: 'gloss', card: 'glass', depth: '2' }],
  ['Velvet', '#2d131b', '#ff9fb3', { paper: 'glow', font: 'serif', btn: 'blend', depth: '3' }],
  ['Arcade', '#08090d', '#6dff9c', { paper: 'grid', font: 'type', btn: 'glow', corner: 'sharp', card: 'line', plan: 'line', depth: '2' }],
  ['Cabin', '#251b15', '#f0b48a', { paper: 'stripes', font: 'serif', btn: 'soft' }],
  ['Aurora', '#0c1526', '#6ff0d0', { paper: 'blend', btn: 'blend', corner: 'round', card: 'glass', depth: '3' }],
  ['Gold leaf', '#15120a', '#e8c468', { paper: 'glow', font: 'serif', btn: 'line', corner: 'sharp', card: 'line' }],
].map(([name, bg, accent, more]) => ({ id: name.toLowerCase().replace(' ', '-'), name, bg, accent, paper: 'plain', btn: 'solid', font: 'round', corner: 'soft', card: 'soft', plan: 'tint', depth: '1', ...more }));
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
// A neighbor on the color wheel that looks good beside a color: pinks lean to purple, blues to violet.
const beside = ([, C, H]) => (C < 0.04 ? H : (H + (H > 100 && H < 290 ? 50 : 315)) % 360);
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
  // What the paper can put behind the words.
  const paper = PAPERS.find((p) => p.id === t.paper) || PAPERS[0], own = t.paper === 'photo';
  const k = [0, 0.09, 0.16, 0.25][t.depth || 1] * paper.boost, seen = own ? [0, 0.16, 0.26, 0.36][t.depth || 1] : 0;
  const raw = toLch(t.accent), other = toHex([raw[0], Math.max(raw[1], 0.1), beside(raw)]);
  const a = mix(bg, t.accent, k), b = mix(bg, other, k), worst = own ? mix(bg, dark ? '#ffffff' : '#000000', seen) : null;
  const behind = paper.id === 'plain' || paper.id === 'night' || own ? [soft, bg] : [soft, bg, a, b];
  const accent = readable(readable(t.accent, behind, 4.5), [worst || bg], 3);
  const [aL, aC, aH] = toLch(accent);
  const mate = aC < 0.04 ? toHex([dark ? 0.8 : 0.52, 0.13, 20]) : toHex([aL, Math.max(aC, 0.1), aH + 150]);
  const out = {
    bg, card, soft, ink, line, accent, mate,
    dim: readable(readable(mix(ink, bg, 0.36), behind, 4.5), [worst || bg], 3),
    on: best(accent), 'on-mate': best(mate),
  };
  const image = own ? `linear-gradient(${bg}, transparent 90px), linear-gradient(${alpha(bg, 1 - seen)}, ${alpha(bg, 1 - seen)}), var(--photo)` : paper.draw({ bg, a, b });
  const look = {
    paper: image, 'paper-size': own ? 'auto, auto, cover' : paper.size, 'paper-at': own ? '0 0, 0 0, center' : paper.pos, 'paper-rep': own || paper.id === 'hills' ? 'no-repeat' : 'repeat',
    ...button(t.btn, out), font: FONTS[t.font] || FONTS.round,
    r: { sharp: 0.32, round: 1.45 }[t.corner] || 1, pill: t.corner === 'sharp' ? '8px' : '99px',
  };
  return { dark, vars: { ...out, ...eventColors(t) }, look };
}
const alpha = (hex, k) => hex + Math.round(k * 255).toString(16).padStart(2, '0');
// How buttons are painted. The ink on them is worked out again wherever the paint changes.
export function button(kind, { bg, accent, on }) {
  const flat = (c) => `linear-gradient(${c}, ${c})`, [L, C, H] = toLch(accent);
  const out = { btn: flat(accent), 'btn-ink': on, 'btn-shadow': '0 0 #0000' };
  if (kind === 'blend') {
    const next = readable(toHex([L, Math.max(C, 0.09), beside([L, C, H])]), [on], 4.5);
    out.btn = `linear-gradient(120deg, ${accent}, ${next})`;
  }
  if (kind === 'gloss') {
    out.btn = `linear-gradient(${alpha('#ffffff', 0.34)}, ${alpha('#ffffff', 0.06)} 48%, #0000 50%), ${flat(accent)}`;
    out['btn-shadow'] = `inset 0 1px 1px ${alpha('#ffffff', 0.5)}, 0 3px 10px ${alpha(accent, 0.35)}`;
  }
  if (kind === 'raised') out['btn-shadow'] = `0 4px 0 ${mix(accent, best(accent) === '#ffffff' ? '#000000' : bg, 0.42)}`;
  if (kind === 'glow') out['btn-shadow'] = `0 0 22px ${alpha(accent, 0.6)}`;
  if (kind === 'soft') { const wash = mix(bg, accent, 0.2); out.btn = flat(wash); out['btn-ink'] = readable(accent, [wash], 4.5); }
  if (kind === 'line') { out.btn = flat(bg); out['btn-ink'] = accent; out['btn-shadow'] = `inset 0 0 0 2px ${accent}`; }
  return out;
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
  const t = ALL.find((x) => x.id === v.id) || ALL[0], part = (k) => (PARTS[k].some(([id]) => id === v[k]) ? v[k] : PARTS[k][0][0]);
  return {
    id: v.id === 'own' ? 'own' : t.id, bg: v.bg || t.bg, accent: v.accent || t.accent, cats: v.cats || {}, auto: v.auto ?? true, paper: v.paper || 'plain',
    ...Object.fromEntries(Object.keys(PARTS).map((k) => [k, part(k)])),
  };
}
const same = (t, s) => ['bg', 'accent', 'paper', ...Object.keys(PARTS)].every((k) => t[k] === s[k]);
export const styleOf = (t) => STYLES.find((s) => same(t, s));
export const nameOf = (t) => styleOf(t)?.name || ALL.find((x) => x.id === t.id)?.name || 'Your own';

const phoneDark = matchMedia('(prefers-color-scheme: dark)');
export function apply(change) {
  const t = { ...current(), ...change };
  const { dark, vars, look } = tokens(t.auto && phoneDark.matches ? night(t) : t), root = document.documentElement;
  const css = Object.entries({ ...vars, ...look }).map(([k, v]) => `--${k}:${v}`).join(';') + `;color-scheme:${dark ? 'dark' : 'light'}`;
  const kb = root.style.getPropertyValue('--kb');
  root.style.cssText = css + (kb && `;--kb:${kb}`) + (t.paper === 'photo' ? `;--photo:url(${photo()})` : '');
  const data = { card: t.card, plan: t.plan };
  Object.assign(root.dataset, data);
  // The strip behind the clock follows the page.
  for (const m of document.querySelectorAll('meta[name=theme-color]')) { const n = m.cloneNode(); n.content = vars.bg; m.replaceWith(n); }
  try { localStorage.setItem(KEY, JSON.stringify({ ...t, css, data, night: t.auto ? phoneDark.matches : null })); } catch { /* the theme still shows until the app closes */ }
  dispatchEvent(new Event('restyle'));
}
phoneDark.addEventListener('change', () => apply());
