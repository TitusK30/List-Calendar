// What sits behind the calendar and the lists. Each paper is drawn from the theme's own
// colors, starts plain at the top so it meets the strip behind the clock, and stays faint.
const svg = (w, h, inner) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">${inner}</svg>`)}")`;
const at = (x, y, turn, size, shape) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${size})">${shape}</g>`;
const HEART = 'M0 6C-7 1-9-2-9-5a4.6 4.6 0 0 1 9-1.5A4.6 4.6 0 0 1 9-5C9-2 7 1 0 6z';
const STAR = 'M0-9l2.6 5.8 6.3.7-4.7 4.2 1.3 6.2L0 3.8l-5.5 3.1 1.3-6.2-4.7-4.2 6.3-.7z';
const CLOUD = 'M-20 8a8 8 0 0 1 0-16 12 12 0 0 1 22-5A10 10 0 0 1 20-7a7.5 7.5 0 0 1 0 15z';
const petals = (c, mid) => `${[0, 72, 144, 216, 288].map((a) => `<ellipse cy="-6" rx="3.6" ry="5" transform="rotate(${a})" fill="${c}"/>`).join('')}<circle r="2.6" fill="${mid}"/>`;

// `a` and `b` are faint tints of the page, `a` toward the buttons and `b` toward their mate.
export const PAPERS = [
  ['plain', 'Plain', () => 'none'],
  ['glow', 'Glow', ({ bg, a, b }) => `radial-gradient(95% 48% at 100% 34%, ${a}, transparent 72%), radial-gradient(100% 46% at 0% 92%, ${b}, transparent 74%), linear-gradient(${bg}, ${bg})`],
  ['fade', 'Fade', ({ bg, a }) => `linear-gradient(${bg} 4%, ${a})`],
  ['blend', 'Sunset', ({ bg, a, b }) => `linear-gradient(170deg, ${bg} 6%, ${a} 52%, ${b})`],
  ['dots', 'Dots', ({ a }) => `radial-gradient(circle, ${a} 2.2px, transparent 2.7px)`, '20px 20px'],
  ['spots', 'Polka dots', ({ a }) => `radial-gradient(circle, ${a} 7px, transparent 7.6px), radial-gradient(circle, ${a} 7px, transparent 7.6px)`, '46px 46px', '0 0, 23px 23px'],
  ['grid', 'Grid', ({ a }) => `linear-gradient(${a} 1px, transparent 1px), linear-gradient(90deg, ${a} 1px, transparent 1px)`, '22px 22px'],
  ['lines', 'Notebook', ({ a }) => `linear-gradient(transparent calc(100% - 1px), ${a} 0)`, '100% 28px'],
  ['stripes', 'Stripes', ({ a }) => `repeating-linear-gradient(90deg, ${a} 0 14px, transparent 14px 28px)`],
  ['candy', 'Candy', ({ a }) => `repeating-linear-gradient(45deg, ${a} 0 11px, transparent 11px 26px)`],
  ['gingham', 'Gingham', ({ a }) => `linear-gradient(90deg, color-mix(in srgb, ${a} 62%, transparent) 50%, transparent 50%), linear-gradient(color-mix(in srgb, ${a} 62%, transparent) 50%, transparent 50%)`, '30px 30px'],
  ['waves', 'Waves', ({ a }) => svg(60, 26, `<path d="M0 13q15-13 30 0t30 0" fill="none" stroke="${a}" stroke-width="2.5"/>`), '60px 26px'],
  ['hearts', 'Hearts', ({ a, b }) => svg(96, 96, at(22, 24, -14, 1, `<path d="${HEART}" fill="${a}"/>`) + at(70, 44, 12, .7, `<path d="${HEART}" fill="${b}"/>`) + at(32, 76, 8, .8, `<path d="${HEART}" fill="${a}"/>`)), '96px 96px'],
  ['stars', 'Stars', ({ a, b }) => svg(104, 104, at(24, 26, -10, .95, `<path d="${STAR}" fill="${a}"/>`) + at(76, 48, 14, .6, `<path d="${STAR}" fill="${b}"/>`) + at(36, 82, 6, .7, `<path d="${STAR}" fill="${a}"/>`)), '104px 104px'],
  ['flowers', 'Flowers', ({ bg, a, b }) => svg(110, 110, at(26, 28, 0, 1.2, petals(a, b)) + at(80, 56, 30, .9, petals(b, a)) + at(34, 88, 15, .8, petals(a, bg))), '110px 110px'],
  ['confetti', 'Confetti', ({ a, b }) => svg(120, 120, [[14, 20, 30, a], [52, 12, -20, b], [96, 30, 65, a], [30, 58, -50, b], [74, 64, 15, a], [108, 82, -35, b], [18, 98, 80, a], [60, 104, 40, b]].map(([x, y, r, c], i) => at(x, y, r, 1, i % 3 ? `<rect x="-6" y="-2.5" width="12" height="5" rx="2.5" fill="${c}"/>` : `<circle r="3.6" fill="${c}"/>`)).join('')), '120px 120px'],
  ['clouds', 'Clouds', ({ a, b }) => svg(180, 150, at(48, 42, 0, 1.1, `<path d="${CLOUD}" fill="${a}"/>`) + at(136, 104, 0, .85, `<path d="${CLOUD}" fill="${b}"/>`)), '180px 150px'],
  ['night', 'Starry', ({ a, b }) => svg(170, 170, [[12, 20, 1.6], [48, 66, 1], [88, 18, 1.2], [126, 52, 2], [156, 112, 1.1], [30, 124, 2], [76, 104, 1.3], [108, 148, 1], [150, 158, 1.6], [62, 152, 1.1], [140, 14, 1]].map(([x, y, r], i) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${i % 3 ? a : b}"/>`).join('')), '170px 170px', '0 0', 1.9],
  ['hills', 'Hills', ({ a, b }) => svg(400, 300, `<path d="M0 120Q90 20 200 96T400 60V300H0z" fill="${b}"/><path d="M0 190Q120 110 230 176T400 150V300H0z" fill="${a}"/>`), '100% 46%', '0 100%'],
].map(([id, name, draw, size = 'auto', pos = '0 0', boost = 1]) => ({ id, name, draw, size, pos, boost }));

/* ---------- A photo of your own ---------- */
const KEY = 'ours.paper', MOST = 300000;
export const photo = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };
export async function usePhoto(file) {
  const src = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    for (let size = 1300, quality = .74; size > 300; size *= .85, quality -= .02) {
      const k = Math.min(1, size / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * k));
      c.height = Math.max(1, Math.round(img.naturalHeight * k));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const url = c.toDataURL('image/jpeg', quality);
      if (url.length <= MOST) { localStorage.setItem(KEY, url); return; }
    }
    throw new Error('photo');
  } finally { URL.revokeObjectURL(src); }
}
