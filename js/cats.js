// Calendar categories: a name and a color that both people share. Six come built in,
// and people can add their own, recolor them or remove them.
import * as S from './store.js';
import { $, h, icon, field, toast, sheet, popup, closePopup, buzz } from './ui.js';
import { COLORS, cats, colorVar, colorName, count } from './common.js';

export const PALETTE = [
  '#d9485f', '#e26a58', '#e8823a', '#d9962a', '#c9a800', '#8a9a2e',
  '#5f9a3a', '#2f9e6b', '#2b9b9b', '#2b9bc4', '#4487cf', '#4a63d0',
  '#7a5fd0', '#a05fd0', '#c452b8', '#e0559a', '#f08bb0', '#c98a6a',
  '#8a6248', '#5c6b73', '#8b98a0',
];
const builtIn = (c) => COLORS.some(([k]) => k === c);

// The round choices in a form. With `none`, tapping the chosen one takes it off again.
export function picker(value, onpick, none) {
  const box = h('div.swatches.six', { role: 'radiogroup', 'aria-label': 'Category' });
  const draw = () => box.replaceChildren(...cats().map(({ c, name }) =>
    h('button', { role: 'radio', '--c': colorVar(c), 'aria-checked': String(value === c), onclick: () => {
      value = none && value === c ? '' : c;
      buzz(5);
      onpick(value);
      [...box.children].forEach((b, i) => b.setAttribute('aria-checked', String(cats()[i]?.c === value)));
    } }, h('i'), h('span', null, name))),
  h('button.newcat', { onclick: () => edit(null, (c) => { value = c; onpick(c); draw(); }) }, h('i', null, icon('plus')), h('span', null, 'New')));
  draw();
  return box;
}

export function edit(c, done = () => {}) {
  const old = c && S.get(`c_${c}`), used = new Set(cats().map((x) => colorVar(x.c)));
  // '' is the theme's own color, which only the built-in ones have.
  let color = c ? old?.x || '' : PALETTE.find((p) => !used.has(p)) || PALETTE[0];
  if (c && !color && !builtIn(c)) color = PALETTE[0];
  const shown = () => color || `var(--${c})`;
  const f = field({ placeholder: 'Family, School, Church', 'aria-label': 'Category', value: c ? colorName(c) : '', maxLength: 20, enterkeyhint: 'done', autocapitalize: 'words' });
  const face = h('div.catface');
  const any = h('input', { type: 'color', value: color || '#888888', 'aria-label': 'Any color', oninput: () => { color = any.value; show(); } });
  const dots = h('div.palette', { role: 'radiogroup', 'aria-label': 'Color' },
    [...(c && builtIn(c) ? [''] : []), ...PALETTE].map((p) => h('button.dot', { role: 'radio', '--c': p || `var(--${c})`, 'data-p': p, 'aria-label': p ? `Color ${p}` : 'The theme’s color', onclick: () => { color = p; buzz(5); show(); } }, !p && 'Auto')),
    h('label.well.any', null, any));
  const save = h('button.main', { type: 'submit' }, c ? 'Save' : 'Add');
  const show = () => {
    face.style.setProperty('--c', shown());
    for (const d of dots.querySelectorAll('.dot')) d.setAttribute('aria-checked', String(d.dataset.p === color));
    const own = color && !PALETTE.includes(color);
    any.parentNode.classList.toggle('on', !!own);
    any.parentNode.style.setProperty('--c', own ? color : 'transparent');
  };
  const ready = () => { save.disabled = !f.input.value.trim(); };
  f.input.addEventListener('input', ready);
  show();
  ready();
  popup(c ? 'Edit category' : 'New category', h('form.stack.catform', { onsubmit: (e) => {
    e.preventDefault();
    const name = f.input.value.trim();
    if (!name) return;
    const id = c || S.newId('c').slice(2);
    f.input.blur();
    closePopup();
    S.set(`c_${id}`, { name, x: color, ...(!c && { ord: Date.now() }) });
    buzz();
    done(id);
  } }, h('h2', null, c ? 'Edit category' : 'New category'), face, f.wrap, dots,
  h('div.twobtn', null, h('button.plain.soft', { onclick: closePopup }, 'Cancel'), save),
  c && cats().length > 1 && h('button.plain.warn', { onclick: () => { closePopup(); drop(c, done); } }, 'Remove category')));
}

// Nothing is lost with a category: what was in it moves to the first one left.
function drop(c, done) {
  const name = colorName(c), to = cats().find((x) => x.c !== c);
  const moved = ['e', 'k'].flatMap((kind) => S.all(kind)).filter((r) => r.c === c).map((r) => r.id);
  S.batch(() => { S.remove(`c_${c}`); for (const id of moved) S.set(id, { c: id[0] === 'k' ? '' : to.c }); });
  done('');
  const plans = moved.filter((id) => id[0] === 'e').length;
  toast(plans ? `${count(plans, 'plan')} moved to ${to.name}` : `Removed ${name}`, 'Undo', () => {
    S.batch(() => { S.restore(`c_${c}`); for (const id of moved) S.set(id, { c }); });
    done(c);
  });
}

export function manage(back) {
  const list = h('div.group');
  const draw = () => list.replaceChildren(...cats().map(({ c, name }) =>
    h('button.line.cat', { '--c': colorVar(c), 'aria-label': `Edit ${name}`, onclick: () => edit(c, draw) }, h('i'), h('span', null, name), icon('pen'))));
  draw();
  sheet('Categories', [h('p', null, 'You both see the same names and colors.'), list,
    h('button.main', { onclick: () => edit(null, draw) }, 'New category')], { back });
}
