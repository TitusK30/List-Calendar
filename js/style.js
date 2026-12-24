// The page where the app's look is picked: whole looks, or each part by itself.
import { THEMES, STYLES, BACKGROUNDS, ACCENTS, PARTS, current, apply, tokens, styleOf, fontOf } from './looks.js';
import { PAPERS, photo, usePhoto } from './papers.js';
import { h, icon, sheet, seg, toast, animate, buzz } from './ui.js';
import * as Cats from './cats.js';

const TABS = ['Looks', 'Colors', 'Background', 'Buttons', 'Lettering', 'Shapes'];
let tab = 'Looks';
const paint = ({ vars, look }) => Object.entries({ ...vars, ...look }).map(([k, v]) => `--${k}:${v}`).join(';') + `;font-family:${look.font}${look.paper.includes('--photo') ? `;--photo:url(${photo()})` : ''}`;

export function page(back) {
  const before = current(), box = h('div.stack'), chips = h('div.strip', { role: 'tablist', 'aria-label': 'Parts of the style' });
  const undo = h('button.plain', { hidden: true, onclick: () => { apply(before); buzz(); draw(); } }, 'Put it back how it was');
  // Choosing a color means wanting to see it now, so it switches off going dark.
  const choose = (change) => { apply(change); buzz(5); undo.hidden = false; draw(); };

  const peek = h('div.peek', { 'aria-hidden': 'true' },
    h('div', null, h('b', null, 'Our week'), h('span.face', null, 'A'), h('span.face', null, 'B')),
    h('div', null, h('div.wev', { '--c': 'var(--green)' }, 'Date night'), h('div.wev', { '--c': 'var(--amber)' }, 'Market'), h('div.main', null, 'Add')));

  // A grid of choices, each drawn in the style it stands for.
  const tiles = (name, list, four) => h(`div.tiles${four ? '.four' : ''}`, { role: 'radiogroup', 'aria-label': name }, list.map(([label, on, pick, art]) =>
    h('button', { role: 'radio', 'aria-checked': String(on), onclick: pick }, art, label)));
  const art = (t, inner, cls = '') => h(`span.tile${cls}`, { style: paint(tokens(t)) }, inner);
  const part = (title, key, now, inner, four) => [title && h('h3', null, title), tiles(title || key, PARTS[key].map(([id, label]) => [label, now[key] === id, () => choose({ [key]: id }), inner(id)]), four)];

  // A color well: the round swatch opens the phone's own color picker.
  const strip = (title, list, value, key) => {
    const input = h('input', { type: 'color', value, 'aria-label': `${title}, any color` });
    const well = h(`label.well.any${list.includes(value) ? '' : '.on'}`, { '--c': value }, input);
    input.addEventListener('input', () => { well.style.setProperty('--c', input.value); apply({ auto: false, id: 'own', [key]: input.value }); undo.hidden = false; });
    input.addEventListener('change', () => draw());
    return h('div', null, h('h3', null, title), h('div.strip.wells', { role: 'radiogroup', 'aria-label': title }, well,
      list.map((c) => h('button.dot', { role: 'radio', '--c': c, 'aria-label': `${title} ${c}`, 'aria-checked': String(c === value), onclick: () => choose({ auto: false, id: 'own', [key]: c }) }))));
  };

  const VIEWS = {
    Looks(now) {
      const on = styleOf(now);
      return [
        tiles('Looks', STYLES.map((s) => {
          const { id, name, ...look } = s;
          return [name, on === s, () => choose({ ...look, id: 'own', cats: {}, auto: false }), art(s, [h('b', null, 'Aa'), h('u', null, h('s', { '--c': 'var(--amber)' }), h('s', { '--c': 'var(--sky)' }), h('em'))])];
        })),
        h('button.plain.soft', { onclick: surprise }, 'Surprise me'),
      ];
    },
    Colors: (now) => [
      ...THEMES.map(({ group, list }) => h('div.stack', null, h('h3', null, group), tiles(group, list.map((t) => [t.name, t.id === now.id, () => choose({ id: t.id, bg: t.bg, accent: t.accent, cats: {}, auto: false }),
        art({ ...now, paper: 'plain', ...t }, [h('b', null, 'Aa'), h('u', null, h('s', { '--c': 'var(--accent)' }), h('s', { '--c': 'var(--amber)' }))])]), true))),
      h('h3', null, 'Or mix your own'),
      strip('Background', BACKGROUNDS, now.bg, 'bg'), strip('Buttons', ACCENTS, now.accent, 'accent'),
      Object.keys(now.cats).length > 0 && h('button.plain', { onclick: () => choose({ cats: {} }) }, 'Use the theme’s event colors'),
      h('div.group', null, h('label.line', null, h('span', null, 'Go dark when my phone does'), h('input.switch', { type: 'checkbox', role: 'switch', checked: now.auto, 'aria-label': 'Go dark when my phone does', onchange: (e) => choose({ auto: e.target.checked }) }))),
      h('div.group', null, h('button.line', { onclick: () => Cats.manage(() => page(back)) }, h('span', null, 'Calendar categories'), icon('next'))),
    ],
    Background(now) {
      const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => {
        const f = file.files[0];
        if (!f) return;
        try { await usePhoto(f); choose({ paper: 'photo' }); } catch { toast('That photo couldn’t be used'); }
      } });
      const mine = now.paper === 'photo', own = photo();
      const depth = Math.max(2, +now.depth);
      return [
        h('div', null, h('h3', null, 'How strong'), seg(PARTS.depth, now.depth, (d) => choose({ depth: d }), 'How strong')),
        tiles('Background', [
          [own ? 'Your photo' : 'Use a photo', mine, () => (own && !mine ? choose({ paper: 'photo' }) : file.click()), own ? art({ ...now, paper: 'photo' }, null) : h('span.tile.pic', { style: 'background:var(--soft)' }, icon('photo'))],
          ...PAPERS.map((p) => [p.name, now.paper === p.id, () => choose({ paper: p.id }), art({ ...now, paper: p.id, depth }, null)]),
        ]),
        own && h('button.plain.soft', { onclick: () => file.click() }, 'Pick another photo'), file,
        strip('Color', BACKGROUNDS, now.bg, 'bg'),
      ];
    },
    Buttons: (now) => [
      ...part('', 'btn', now, (btn) => art({ ...now, btn, paper: 'plain' }, h('span.main', null, 'Save'))),
      strip('Color', ACCENTS, now.accent, 'accent'),
    ],
    Lettering: (now) => part('', 'font', now, (id) => h('span.tile.word', { style: `font-family:${fontOf(id)}` }, 'Ours')),
    Shapes: (now) => [
      ...part('Corners', 'corner', now, (corner) => art({ ...now, corner }, [h('b', null, 'Aa'), h('em')])),
      ...part('Cards', 'card', now, (card) => h('span.tile', { 'data-card': card, style: paint(tokens(now)) }, h('span.group', { style: 'height:30px' }), h('span.group', { style: 'height:30px' })), true),
      ...part('Plans', 'plan', now, (plan) => h('span.tile', { 'data-plan': plan, style: paint(tokens({ ...now, paper: 'plain' })) }, h('span.chipev', { style: '--c:var(--green);height:30px;margin:0;line-height:30px;padding-left:10px;font-size:13px' }, 'Dinner'), h('span.chipev', { style: '--c:var(--coral);height:30px;margin:0;line-height:30px;padding-left:10px;font-size:13px' }, 'Gym'))),
    ],
  };
  function surprise() {
    const any = (list) => list[Math.floor(Math.random() * list.length)], { id, name, ...colors } = any(any(THEMES).list);
    choose({ ...colors, id, cats: {}, auto: false, paper: any(PAPERS).id, ...Object.fromEntries(Object.entries(PARTS).map(([k, list]) => [k, any(list)[0]])) });
    animate(peek, [{ transform: 'scale(.95)' }, { transform: 'none' }], 420);
  }
  function draw(fresh) {
    const now = current(), at = [...box.querySelectorAll('.strip')].map((x) => x.scrollLeft);
    // The mark around a choice has to show on the page, not in the colors of the choice.
    box.style.setProperty('--mark', getComputedStyle(document.documentElement).getPropertyValue('--accent'));
    chips.replaceChildren(...TABS.map((t) => h('button.chip', { role: 'tab', 'aria-selected': String(t === tab), 'aria-current': t === tab ? 'true' : null, onclick: () => { tab = t; buzz(5); draw(true); } }, t)));
    box.replaceChildren(...VIEWS[tab](now).filter(Boolean));
    if (!fresh) box.querySelectorAll('.strip').forEach((x, i) => { x.scrollLeft = at[i] || 0; });
    else {
      const body = box.closest('.body');
      if (body) body.scrollTop = 0;
      animate(box, [{ opacity: 0 }, { opacity: 1 }], 260);
    }
  }
  draw();
  sheet('Style', [h('div.stylebar', null, peek, chips), box, undo, h('p.hint', null, 'These change only this phone.')], { back });
}
