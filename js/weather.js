// Weather for each day: a picture, the high and the low. Off until someone asks for it.
// The place stays on this phone. It is rounded to about ten kilometers before it is saved,
// and only that goes to the forecast service.
import * as D from './dates.js';
import { h, icon, field, toast, sheet, seg, animate, buzz } from './ui.js';

const KEY = 'ours.weather', SKY = 'ours.sky';
const AHEAD = 16, BEHIND = 14, HOUR = 36e5;
const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || '{}') || {}; } catch { return {}; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* it still shows until the app closes */ } };
const american = () => /-US$/.test(navigator.language) || navigator.language === 'en';

let set = { on: false, no: false, unit: american() ? 'f' : 'c', ...read(KEY) };
let sky = read(SKY), changed = () => {}, busy = null, failed = 0;
export const setup = (fn) => { changed = fn; };
export const isOn = () => set.on;
export const label = () => (set.on ? set.place || 'Where you are' : 'Off');

/* ---------- The forecast ---------- */
const where = () => `${set.lat},${set.lon}`;
export function on(d) {
  const x = set.on && sky.where === where() && sky.days?.[d];
  if (!x) return null;
  const [code, hi, lo, rain] = x, deg = (c) => Math.round(set.unit === 'f' ? c * 9 / 5 + 32 : c);
  return { code, hi: deg(hi), lo: deg(lo), rain, ...look(code) };
}
async function load() {
  const q = new URLSearchParams({ latitude: set.lat, longitude: set.lon, daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max', timezone: 'auto', past_days: BEHIND, forecast_days: AHEAD });
  const at = where(), res = await fetch(`https://api.open-meteo.com/v1/forecast?${q}`, { signal: AbortSignal.timeout?.(15000) });
  if (!res.ok) throw new Error(`weather ${res.status}`);
  const { daily } = await res.json(), days = {};
  daily.time.forEach((d, i) => {
    const hi = daily.temperature_2m_max[i], lo = daily.temperature_2m_min[i];
    if (hi != null && lo != null) days[d] = [daily.weather_code[i] ?? 3, hi, lo, daily.precipitation_probability_max[i]];
  });
  if (!set.on) return;
  if (at !== where()) return load();
  sky = { where: at, got: Date.now(), days };
  write(SKY, sky);
}
// Asks again when what is here is over an hour old, or is about somewhere else.
export function refresh() {
  if (!set.on || busy) return busy;
  if (sky.where === where() && Date.now() - sky.got < HOUR && sky.days[D.today()]) return null;
  if (Date.now() - failed < 60e3) return null;
  busy = load().then(() => { failed = 0; }, (e) => { console.warn(e); failed = Date.now(); }).then(() => { busy = null; changed(); });
  return busy;
}

/* ---------- The place ---------- */
const round = (n) => Math.round(n * 10) / 10;
const locate = () => new Promise((ok, no) => {
  if (!navigator.geolocation) return no(new Error('none'));
  navigator.geolocation.getCurrentPosition(({ coords }) => ok({ lat: round(coords.latitude), lon: round(coords.longitude) }), no, { timeout: 15000, maximumAge: 10 * 60e3 });
});
function use(place) {
  set = { ...set, on: true, no: false, at: Date.now(), ...place };
  failed = 0;
  write(KEY, set);
  changed();
  return refresh();
}
// Has to come from a tap, so the phone's question makes sense.
async function useHere() { await use({ ...await locate(), place: '' }); }
// When this phone already said yes, a trip is noticed without asking again.
export async function follow() {
  refresh();
  if (!set.on || set.place || Date.now() - set.at < 3 * HOUR) return;
  try {
    if ((await navigator.permissions.query({ name: 'geolocation' })).state !== 'granted') return;
    const here = await locate();
    if (set.on && !set.place) use({ ...here, place: '' });
  } catch { /* the last place still works */ }
}
export function off() {
  set = { on: false, no: true, unit: set.unit };
  sky = {};
  write(KEY, set);
  localStorage.removeItem(SKY);
  changed();
}

/* ---------- Pictures ---------- */
const CLOUD = 'M10 25.5a6 6 0 0 1-.8-11.95A8.3 8.3 0 0 1 25 15.2a5.2 5.2 0 0 1-.6 10.3z';
const SUN = (x, y, r, a, b) => `<circle class="sun" cx="${x}" cy="${y}" r="${r}"/>${Array.from({ length: 8 }, (_, i) => { const t = i * Math.PI / 4, p = (n) => `${(x + Math.cos(t) * n).toFixed(1)} ${(y + Math.sin(t) * n).toFixed(1)}`; return `<path class="ray" d="M${p(a)}L${p(b)}"/>`; }).join('')}`;
const high = (inner) => `<g transform="translate(0 -4)"><path class="cloud" d="${CLOUD}"/></g>${inner}`;
const ART = {
  sun: SUN(16, 16, 6, 9.2, 12),
  part: SUN(20.5, 11, 5, 7.6, 9.8) + `<path class="cloud" transform="translate(-2 2)" d="${CLOUD}"/>`,
  cloud: `<path class="back" transform="translate(7 -4) scale(.86)" d="${CLOUD}"/><path class="cloud" transform="translate(-2 1)" d="${CLOUD}"/>`,
  fog: high('<path class="mist" d="M7 25.5h18M10 29.5h12"/>'),
  rain: high('<path class="drop" d="M11 25l-1.5 4M17 25l-1.5 4M23 25l-1.5 4"/>'),
  snow: high('<path class="flake" d="M10.5 26h.01M16.5 26h.01M22.5 26h.01M13.5 29.8h.01M19.5 29.8h.01"/>'),
  storm: high('<path class="bolt" d="M17.5 19.5l-5 6.5h3.6l-1.3 5 5.4-6.8h-3.7z"/>'),
};
function look(code) {
  if (code === 0) return { art: 'sun', name: 'Sunny' };
  if (code === 1) return { art: 'sun', name: 'Mostly sunny' };
  if (code === 2) return { art: 'part', name: 'Partly cloudy' };
  if (code === 45 || code === 48) return { art: 'fog', name: 'Foggy' };
  if (code >= 95) return { art: 'storm', name: 'Thunderstorms' };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { art: 'snow', name: 'Snow' };
  if (code === 56 || code === 57 || code === 66 || code === 67) return { art: 'rain', name: 'Freezing rain' };
  if (code >= 80) return { art: 'rain', name: 'Showers' };
  if (code >= 61) return { art: 'rain', name: 'Rain' };
  if (code >= 51) return { art: 'rain', name: 'Light rain' };
  return { art: 'cloud', name: 'Cloudy' };
}
export function picture(art) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 32 32');
  svg.setAttribute('class', 'wx');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = ART[art];
  return svg;
}

/* ---------- On the calendar ---------- */
const say = (w) => `${w.name}, high ${w.hi}, low ${w.lo}`;
// A picture and two numbers, for tight places.
export function small(d) {
  const w = on(d);
  return w && h('span.wxs', { role: 'img', 'aria-label': say(w) }, picture(w.art), h('b', null, `${w.hi}°`), h('small', null, `${w.lo}°`));
}
export function badge(d) {
  const w = on(d);
  if (w) return { say: `Today: ${say(w)}`, show: [picture(w.art), h('span', null, h('b', null, `${w.hi}°`), h('small', null, `${w.lo}°`))] };
  return set.on || set.no ? null : { say: 'Show the weather', show: [picture('part')] };
}
// The whole story for one day. `back` is where its settings return to.
export function card(d, back) {
  if (!set.on) return set.no || d < D.today() ? null : h('button.wxask', { onclick: ask }, picture('part'), h('span', null, 'Show the weather'), icon('next'));
  const w = on(d), left = D.diff(D.today(), d);
  if (w) {
    return h('button.wxcard', { 'aria-label': `${say(w)}. Weather settings`, onclick: () => page(back) }, picture(w.art),
      h('span', null, h('strong', null, w.name), h('small', null, left >= 0 && w.rain >= 10 ? `${w.art === 'snow' ? 'Snow' : 'Rain'} ${w.rain}%` : label())),
      h('span.hilo', null, h('b', null, `${w.hi}°`), h('i', null, `${w.lo}°`)));
  }
  if (left >= AHEAD) return h('p.wxnone', null, `Forecast from ${D.fmt(D.add(d, 1 - AHEAD), { weekday: 'short', month: 'short', day: 'numeric' })}`);
  if (left < 0) return null;
  return h('p.wxnone', null, busy ? 'Getting the weather…' : 'No weather right now');
  async function ask(e) {
    const b = e.currentTarget, text = b.querySelector('span');
    b.disabled = true;
    text.textContent = 'Finding where you are…';
    try { await useHere(); if (!on(D.today())) toast('The weather couldn’t load. It will try again.'); } catch (x) { page(back, lost(x)); }
  }
}

/* ---------- Settings ---------- */
const lost = (e) => (e.code === 1 ? 'Your phone isn’t sharing your location with Ours. Search for your city instead.' : 'Couldn’t find where you are. Search for your city instead.');
export function page(back, why) {
  const err = h('p.error', { role: 'alert' }, why), list = h('div.group');
  const done = (name) => { buzz(); toast(name ? `Weather for ${name}` : 'Weather for where you are'); page(back); };
  const here = h('button.main', { onclick: async () => {
    here.disabled = true;
    here.textContent = 'Finding where you are…';
    try { await useHere(); done(''); } catch (e) {
      err.textContent = lost(e);
      here.disabled = false;
      here.textContent = 'Use my location';
    }
  } }, set.on && !set.place ? 'Update my location' : 'Use my location');
  const f = field({ placeholder: 'Or search for a city', 'aria-label': 'City', maxLength: 60, enterkeyhint: 'search', autocapitalize: 'words' });
  const search = h('form', { onsubmit: async (e) => {
    e.preventDefault();
    const name = f.input.value.trim();
    if (name.length < 2) return;
    f.input.blur();
    err.textContent = '';
    try {
      const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${new URLSearchParams({ name, count: 5 })}`);
      const found = (await res.json()).results || [];
      list.replaceChildren(...found.map((x) => h('button.line', { onclick: () => { use({ lat: round(x.latitude), lon: round(x.longitude), place: x.name }); done(x.name); } }, h('span.cut', null, [x.name, x.admin1, x.country_code].filter(Boolean).join(', ')), icon('next'))));
      if (!found.length) err.textContent = 'No city by that name.';
      else animate(list, [{ opacity: 0 }, { opacity: 1 }], 260);
    } catch { err.textContent = 'Couldn’t search right now. Check your internet.'; }
  } }, f.wrap);
  sheet('Weather', [
    set.on && h('div.group', null, h('div.line', null, h('span', null, 'Weather for'), h('span.val', null, label()))),
    here, search, err, list,
    seg([['f', 'Fahrenheit'], ['c', 'Celsius']], set.unit, (unit) => { set.unit = unit; write(KEY, set); changed(); }, 'Degrees'),
    set.on && h('button.plain.warn', { onclick: () => { off(); page(back); } }, 'Turn weather off'),
    !set.on && !set.no && h('button.plain', { onclick: () => { off(); page(back); } }, 'Hide the weather button'),
    h('p.hint', null, 'Only your rough area is used, never your exact spot. Forecasts by ', h('a', { href: 'https://open-meteo.com/', target: '_blank', rel: 'noopener' }, 'Open-Meteo.com'), '.'),
  ], { back });
}
