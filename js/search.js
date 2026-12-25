// One box that finds anything: plans, to-dos, list items, dinners, notes, ideas and photos.
import * as D from './dates.js';
import * as S from './store.js';
import * as P from './photos.js';
import * as Cal from './calendar.js';
import * as Todos from './todos.js';
import * as Lists from './lists.js';
import * as Dinners from './dinners.js';
import * as Us from './us.js';
import { h, icon, field, sheet, closeSheet } from './ui.js';
import { colorVar, colorName, count, dayLabel, dayOf } from './common.js';

let shell = { show() {} };
export const setup = (hooks) => { shell = hooks; };

const FEW = 5;
const plain = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f’']/g, '');
const split = (t) => plain(t).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const label = (d) => (D.year(d) === D.year(D.today()) ? dayLabel(d) : D.fmt(d, { month: 'short', day: 'numeric', year: 'numeric' }));
const lower = (t) => t.charAt(0).toLowerCase() + t.slice(1);
const dated = (d) => (d ? D.fmt(d, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) : '');
const photosIn = (r) => (r.ph || '').split(',').filter(Boolean);
const steps = (k) => { try { return k.sub ? JSON.parse(k.sub).map((x) => x.t).join(', ') : ''; } catch { return ''; } };

/* ---------- Everything there is to find ---------- */
// t is the title, n the words under it, tags what else it answers to, day when it is.
function everything() {
  const now = D.today(), out = [], add = (kind, x) => out.push({ kind, n: '', tags: '', day: '', photos: [], ...x });
  for (const e of S.all('e')) {
    if (!e.t || !e.s) continue;
    const next = e.r ? Cal.nextDay(e) : (e.e || e.s) >= now ? e.s : '', at = next || e.s;
    add('plan', { id: e.id, t: e.t, n: e.n, tags: colorName(e.c), day: at, c: e.c, past: !next, photos: photosIn(e),
      says: [e.r ? `${Cal.REPEAT[e.r]}, next ${lower(label(at))}` : label(at), !e.a && D.short(e.st)] });
  }
  const done = new Set();
  for (const k of S.all('k').filter((x) => x.t).sort((a, b) => (a.got ? 1 : 0) - (b.got ? 1 : 0) || (b.at || 0) - (a.at || 0))) {
    // One that repeats leaves a finished copy each time. The latest says enough.
    if (k.got) { const same = plain(k.t); if (done.has(same)) continue; done.add(same); }
    const who = k.w ? S.get(k.w)?.name || S.get(`m_${k.w}`)?.name || '' : '';
    add('todo', { id: k.id, t: k.t, n: [k.n, steps(k)].filter(Boolean).join(' · '), tags: `${k.c ? colorName(k.c) : ''} ${who}`, day: k.s, c: k.c, past: !!k.got, says: [k.got ? `Done${k.at ? ` ${lower(label(dayOf(k.at)))}` : ''}` : k.s ? label(k.s) : 'Anytime'] });
  }
  for (const i of [...S.all('i'), ...S.all('t')]) {
    if (!i.t) continue;
    const about = Lists.about(i);
    if (about) add('item', { id: i.id, t: i.t, n: i.n, tags: `${about.list} ${about.store}`, past: !!i.got, photos: about.photos, says: [about.list, about.store, i.got && 'Got it'] });
  }
  for (const g of Lists.lists()) add('list', { id: g.id, t: g.name, says: [count(S.all('t').filter((i) => i.l === g.id && i.t).length, 'item')] });
  for (const m of S.all('d')) {
    if (!m.t) continue;
    const day = m.id.slice(2).replace(/(....)(..)(..)/, '$1-$2-$3');
    add('dinner', { id: m.id, t: m.t, n: (m.g || '').split('\n').filter(Boolean).join(', '), day, past: day < now, says: [label(day)] });
  }
  // A note that is still waiting to be opened stays a surprise.
  for (const l of S.all('l')) if (l.t && (l.seen || Us.mine(l))) add('note', { id: l.id, t: l.t, tags: l.n || '', day: dayOf(l.at), past: true, says: [Us.mine(l) ? 'From you' : `From ${l.n}`, label(dayOf(l.at))] });
  for (const j of S.all('j')) if (j.t && !j.used) add('idea', { id: j.id, t: j.t, says: ['In the date night jar'] });
  return out;
}

/* ---------- Finding ---------- */
// One letter wrong, missing, extra or swapped still counts, for words of four letters or more.
function near(word, typed) {
  if (typed.length < 4) return false;
  for (const w of [word.slice(0, typed.length), word.slice(0, typed.length - 1), word.slice(0, typed.length + 1)]) {
    let i = 0;
    while (i < w.length && w[i] === typed[i]) i++;
    if (w.slice(i + 1) === typed.slice(i + 1) || w.slice(i + 1) === typed.slice(i) || w.slice(i) === typed.slice(i + 1)
      || (w[i] === typed[i + 1] && w[i + 1] === typed[i] && w.slice(i + 2) === typed.slice(i + 2))) return true;
  }
  return false;
}
function find(typed) {
  const all = everything(), starts = (w, q) => w.startsWith(q) || (q.length > 2 && w.includes(q));
  const pass = (fields, same) => all.map((x) => {
    const read = fields(x).map(split);
    let score = 0;
    for (const q of typed) {
      const at = read.findIndex((ws) => ws.some((w) => same(w, q)));
      if (at < 0) return null;
      score += at;
    }
    return { ...x, score };
  }).filter(Boolean);
  const words = (x) => [x.t, x.n || '', x.tags];
  for (const go of [() => pass(words, starts), () => pass((x) => [...words(x), dated(x.day)], (w, q) => w.startsWith(q)), () => pass(words, near)]) {
    const hits = go();
    if (hits.length) return hits;
  }
  return [];
}
// Best match first, then what is still ahead, soonest first, then the past, latest first.
const order = (a, b) => (a.score > 0) - (b.score > 0) || a.past - b.past || (a.past ? b.day.localeCompare(a.day) : (a.day || '9').localeCompare(b.day || '9')) || a.t.localeCompare(b.t);

/* ---------- The popup ---------- */
// Marks the part of the text that matched.
function marked(text, typed) {
  const low = text.toLowerCase(), spots = [];
  for (const q of typed) {
    let at = -1;
    for (const m of low.matchAll(/[\p{L}\p{N}]+/gu)) if (m[0].startsWith(q)) { at = m.index; break; }
    if (at < 0 && q.length > 2) at = low.indexOf(q);
    if (at >= 0) spots.push([at, at + q.length]);
  }
  spots.sort((a, b) => a[0] - b[0]);
  const out = [];
  let from = 0;
  for (const [a, b] of spots) {
    if (a < from) continue;
    out.push(text.slice(from, a), h('mark', null, text.slice(a, b)));
    from = b;
  }
  return [...out, text.slice(from)].filter((x) => x !== '');
}

const KINDS = [['plan', 'Plans', 'cal'], ['todo', 'To do', 'todo'], ['item', 'Lists', 'bag'], ['dinner', 'Dinners', 'fork'], ['note', 'Love notes', 'heart'], ['idea', 'Date ideas', 'jar']];

export function open(start = '') {
  const f = field({ placeholder: 'Plans, items, notes, photos', 'aria-label': 'Search everything', type: 'search', value: start, maxLength: 80, enterkeyhint: 'search', autocapitalize: 'off', autocorrect: 'off', spellcheck: false });
  f.wrap.prepend(icon('search'));
  const found = h('div.found'), full = new Set();
  const again = () => open(f.input.value);
  function choose(x) {
    f.input.blur();
    const k = x.id[0];
    if (k === 'l') {
      return sheet(x.says[0], [h('p.notetext', null, x.t), h('p.from', null, x.says[1])], { back: again });
    }
    if (k === 'g') { closeSheet(); return shell.show(x.id); }
    if (k === 'j') return Us.dateJar(again);
    shell.show(x.id);
    if (k === 'e') Cal.card(x.id, again);
    else if (k === 'k') Todos.edit(S.get(x.id), {}, again);
    else if (k === 'd') Dinners.edit(x.day, again);
    else Lists.editItem(S.get(x.id), again);
  }
  const row = (x, ic, typed) => {
    const note = x.n && typed.some((q) => plain(x.n).includes(q)) && !typed.every((q) => split(x.t).some((w) => w.startsWith(q)));
    return h(`button.line.hit${x.past && x.kind !== 'note' ? '.past' : ''}`, { onclick: () => choose(x) },
      x.photos[0] ? P.show(h('img', { alt: '' }), x.photos[0]) : h('i.badge', { '--c': x.c ? colorVar(x.c) : 'var(--accent)' }, icon(x.kind === 'list' ? 'list' : ic)),
      h('span.two', null, h('span', null, marked(x.t, typed)), note && h('small.also', null, marked(x.n, typed)), h('small', null, x.says.filter(Boolean).join(' · '))));
  };
  const shots = (hits) => {
    const all = hits.flatMap((x) => x.photos.map((id) => ({ id, t: x.t })));
    const seen = new Set(), some = all.filter((p) => !seen.has(p.id) && seen.add(p.id)).slice(0, 24);
    return some.length > 0 && [h('h3', null, 'Photos'), h('div.strip.seen', null, some.map((p) => h('button', { 'aria-label': `Photo of ${p.t}`, onclick: () => { f.input.blur(); Us.viewer(p.id); } }, P.show(h('img', { alt: '', loading: 'lazy' }), p.id), h('span', null, p.t))))];
  };
  const draw = () => {
    const typed = split(f.input.value);
    if (!typed.length) {
      const latest = shots(everything().filter((x) => x.photos.length).sort((a, b) => b.day.localeCompare(a.day)));
      return found.replaceChildren(h('p.hint', null, 'Finds plans, to-dos, list items, dinners, love notes, date ideas and photos. A day works too, like “Dec 25”.'), ...(latest || []));
    }
    const hits = find(typed).sort(order), parts = [];
    for (const [kind, name, ic] of KINDS) {
      const some = hits.filter((x) => x.kind === kind || (kind === 'item' && x.kind === 'list'));
      if (!some.length) continue;
      const shown = full.has(kind) ? some : some.slice(0, FEW);
      parts.push(h('h3', null, name, h('small', null, String(some.length))), h('div.group', null, shown.map((x) => row(x, ic, typed)),
        some.length > shown.length && h('button.line.more', { onclick: () => { full.add(kind); draw(); } }, `Show all ${some.length}`)));
    }
    found.replaceChildren(...(shots(hits) || []), ...parts, ...(hits.length ? [] : [h('div.empty.big.short', { role: 'status' }, icon('search'), h('strong', null, 'Nothing found'), h('p', null, 'Try fewer letters or another word.'))]));
  };
  f.input.addEventListener('input', () => { full.clear(); draw(); });
  draw();
  sheet('Search', h('form.search', { onsubmit: (e) => { e.preventDefault(); f.input.blur(); } }, f.wrap, found), { focus: start ? null : f.input });
}
