// Game images. Every image is optional: if a file is missing the view falls back to text, so
// the site never shows a broken picture. Cards, relics and potions are drawn in pieces.js.
import { MEDIA } from './media-urls.js';
import { h } from './ui.js';

const key = (id) => String(id).toLowerCase();
// The local copy in docs/media, or on the public site the address it was downloaded from.
const at = (file) => MEDIA?.[file] ?? `media/${file}`;

export const src = {
  card: (c) => at(`cards/${key(c.id)}${c.up ? '_upg' : ''}.webp`),
  relic: (id) => at(`relics/${key(id)}.webp`),
  potion: (id) => at(`potions/${key(id)}.webp`),
  monster: (id) => at(`monsters/${key(id)}.webp`),
  event: (id) => at(`events/${key(id)}.webp`),
  node: (name) => at(`nodes/${name}.webp`),
  scene: (name) => at(`scenes/${key(name)}.webp`),
  character: (id) => at(`characters/${key(id)}.webp`),
  portrait: (id) => at(`characters/select_${key(id)}.webp`),
  token: (id) => at(`characters/icon_${key(id)}.webp`),
  // The game's intent icons (attack, buff, defend …) and power icons (Strength, Frail …).
  intent: (name) => at(`intents/${key(name)}.webp`),
  power: (id) => at(`powers/${key(id)}.webp`),
};

// CSS resolves relative image paths against the stylesheet, so background images need a full URL.
export const cssUrl = (path) => `url("${new URL(path, document.baseURI).href}")`;

// Pictures already shown once this visit. A page drawn again (another character, a filter) asks
// for these at once and decodes them with the page, so they don't blink in a frame later.
const seen = new Set();
const held = [];

// Loads pictures a page is about to show, such as each character's art on a monster's page.
export function preload(paths) {
  for (const path of paths) {
    if (seen.has(path)) continue;
    const img = new Image();
    img.decoding = 'async';
    img.addEventListener('load', () => seen.add(path), { once: true });
    img.src = path;
    held.push(img);
  }
}

export function art(path, alt, { cls = '', fallbackPath = null, fallback = null } = {}) {
  const known = seen.has(path);
  const img = h('img', { src: path, alt, loading: known ? 'eager' : 'lazy', decoding: known ? 'sync' : 'async', class: cls });
  if (!known) img.addEventListener('load', () => seen.add(img.getAttribute('src')), { once: true });
  img.addEventListener('error', () => {
    if (fallbackPath && img.getAttribute('src') !== fallbackPath) {
      img.src = fallbackPath;
      return;
    }
    if (fallback) img.replaceWith(fallback());
    else img.remove();
  });
  return img;
}
