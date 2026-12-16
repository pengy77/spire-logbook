// Small DOM helpers, icons and formatting shared by every page.
// All game text goes through textContent, never innerHTML. Only the static icon
// strings below are parsed as markup.
import { CHARACTERS } from './order.js';

export function h(spec, props, ...children) {
  const [tag, ...classes] = spec.split('.');
  const el = document.createElement(tag || 'div');
  if (classes.length) el.className = classes.join(' ');
  applyProps(el, props);
  append(el, children);
  return el;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

export function svg(tag, attrs, ...children) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs ?? {})) {
    if (value !== null && value !== undefined) el.setAttribute(key, value);
  }
  append(el, children);
  return el;
}

function applyProps(el, props) {
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') el.className = [el.className, value].filter(Boolean).join(' ');
    else if (key === 'style') el.style.cssText = value;
    else if (key.startsWith('on')) el.addEventListener(key.slice(2).toLowerCase(), value);
    else if (key in el && key !== 'list') el[key] = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
}

function append(el, children) {
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
}

// ---- Interface icons (game art lives in art.js) -------------------------------------------

const STROKE = 'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"';

const ICONS = {
  // Fights, as the game's map draws them: a round horned face (monster), a horned demon (elite),
  // a crown (boss: the climb's ruler, since each boss's own map icon is its portrait).
  monster: `<path fill="currentColor" fill-rule="evenodd" d="M4.6 3.8c.4 2 1.3 3.4 2.6 4.2A8.6 8.6 0 0 1 12 6.8c1.8 0 3.4.4 4.8 1.2 1.3-.8 2.2-2.2 2.6-4.2 1.4 2.4 1.6 4.8.7 6.9.6 1 .9 2.2.9 3.4 0 4.5-3.9 7.9-9 7.9s-9-3.4-9-7.9c0-1.2.3-2.4.9-3.4-.9-2.1-.7-4.5.7-6.9ZM8.8 12.2a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6Zm6.4 0a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6Z"/>`,
  elite: `<path fill="currentColor" fill-rule="evenodd" d="M2.5 2.5c.6 4.2 2.7 6.3 5.2 7.3 2.8-1 5.8-1 8.6 0 2.5-1 4.6-3.1 5.2-7.3 1.6 5.2.7 9.4-2.4 12l-.9 3.2-2 3.8H7.8l-2-3.8-.9-3.2C1.8 11.9.9 7.7 2.5 2.5ZM9 13.2c-1.1 0-2 .7-2 1.5 0 .6.5 1 1.2 1 1.2 0 2-.8 2-1.5 0-.6-.5-1-1.2-1Zm6 0c-.7 0-1.2.4-1.2 1 0 .7.8 1.5 2 1.5.7 0 1.2-.4 1.2-1 0-.8-.9-1.5-2-1.5Z"/>`,
  boss: `<path fill="currentColor" d="M2.5 6.5 7.6 10.6 12 3.5l4.4 7.1 5.1-4.1-1.9 11H4.4l-1.9-11ZM4.4 19.3h15.2v2.2H4.4z"/>`,
  // Death: a fight or a run that killed you, and what ends runs.
  skull: `<path fill="currentColor" fill-rule="evenodd" d="M12 2C6.9 2 3 5.7 3 10.5c0 3 1.5 5.5 4 7V20a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2v-2.5c2.5-1.5 4-4 4-7C21 5.7 17.1 2 12 2ZM8.5 9.5a2.3 2.3 0 1 1 0 4.6 2.3 2.3 0 0 1 0-4.6Zm7 0a2.3 2.3 0 1 1 0 4.6 2.3 2.3 0 0 1 0-4.6ZM12 14.5l1.4 2.5h-2.8L12 14.5Z"/>`,
  rest: `<path ${STROKE} d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.380-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5Z"/>`,
  smith: `<g ${STROKE}><path d="m14 12-8.5 8.5a2.120 2.120 0 1 1-3-3L11 9"/><path d="m15 13 6-6-4-4-6 6 4 4Z"/></g>`,
  shop: `<g ${STROKE}><path d="M5.5 8h13l1.5 13H4L5.5 8Z"/><path d="M9 11V6a3 3 0 0 1 6 0v5"/></g>`,
  treasure: `<g ${STROKE}><path d="M4 11V8.5A3.5 3.5 0 0 1 7.5 5h9A3.5 3.5 0 0 1 20 8.5V11"/><path d="M3 11h18v8a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-8Z"/><path d="M10 11v3h4v-3"/></g>`,
  event: `<g ${STROKE}><circle cx="12" cy="12" r="9.5"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 2.5-3 4.2"/><path d="M12 17.5h.01"/></g>`,
  ancient: `<g ${STROKE}><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></g>`,
  potion: `<g ${STROKE}><path d="M9.5 3h5"/><path d="M10.5 3v5.5L5.3 17.4A2.4 2.4 0 0 0 7.4 21h9.2a2.4 2.4 0 0 0 2.1-3.6L13.5 8.5V3"/><path d="M7.8 15h8.4"/></g>`,
  relic: `<g ${STROKE}><path d="M6.5 3.5h11L22 9.5 12 21 2 9.5l4.5-6Z"/><path d="M2 9.5h20"/><path d="m9 9.5 3 11.5 3-11.5"/></g>`,
  cards: `<g ${STROKE}><rect x="8" y="3" width="12" height="16" rx="2"/><path d="M5 6.5 4 7a2 2 0 0 0-.9 2.5l4 10.5a2 2 0 0 0 2.5 1.2l3-1"/></g>`,
  gold: `<g ${STROKE}><circle cx="12" cy="12" r="9"/><path d="M12 7v10"/><path d="M15 9.5c-.5-1-1.6-1.5-3-1.5-1.7 0-3 .8-3 2s1.3 1.8 3 2 3 .8 3 2-1.3 2-3 2c-1.4 0-2.5-.5-3-1.5"/></g>`,
  heart: `<path ${STROKE} d="M12 20.5S3 15.5 3 8.8A4.8 4.8 0 0 1 12 6.5a4.8 4.8 0 0 1 9 2.3c0 6.7-9 11.7-9 11.7Z"/>`,
  // The five things a deck needs: a sword and a shield (the game's attack intent and Block),
  // the same with an arrow up when it grows over a fight, and a bolt for draw and energy.
  damage: `<g ${STROKE}><path d="M14.5 17.5 3 6V3h3l11.5 11.5"/><path d="m13 19 6-6"/><path d="m16 16 4 4"/><path d="m19 21 2-2"/></g>`,
  block: `<path ${STROKE} d="M12 2.5 20 5.5v6c0 5-3.4 8.5-8 10-4.6-1.5-8-5-8-10v-6l8-3Z"/>`,
  damageUp: `<g ${STROKE}><path d="M12.5 19.5 3 10V7h3l9.5 9.5"/><path d="m11 21 5-5"/><path d="m13.8 18.2 3.4 3.4"/><path d="M18.5 11V2.8"/><path d="m15.2 6.1 3.3-3.3 3.3 3.3"/></g>`,
  blockUp: `<g ${STROKE}><path d="M8.5 6 14.5 8.2v4.6c0 3.8-2.6 6.5-6 7.7-3.4-1.2-6-3.9-6-7.7V8.2l6-2.2Z"/><path d="M19 13.5V2.8"/><path d="m15.7 6.1 3.3-3.3 3.3 3.3"/></g>`,
  energy: `<path ${STROKE} d="M13.5 2.5 4.5 13.5H11l-1 8 9.5-11.5H13l.5-7.5Z"/>`,
  // Card types, as the game tells them apart: the shape of the art window.
  attack: `<path ${STROKE} d="M5.5 5h13l3 3v7.5L12 19 2.5 15.5V8l3-3Z"/>`,
  check: `<path ${STROKE} d="m4.5 12.5 5 5 10-11"/>`,
  skill: `<rect ${STROKE} x="2.5" y="5" width="19" height="14" rx="1"/>`,
  power: `<path ${STROKE} d="M2.5 5h19v6.5c0 4.4-4.3 7.5-9.5 7.5s-9.5-3.1-9.5-7.5V5Z"/>`,
  clock: `<g ${STROKE}><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></g>`,
  bulb: `<g ${STROKE}><path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/></g>`,
  play: `<path fill="currentColor" d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5Z"/>`,
  pause: `<path fill="currentColor" d="M6 4h4v16H6zM14 4h4v16h-4z"/>`,
  cross: `<g ${STROKE}><path d="m6 6 12 12"/><path d="M18 6 6 18"/></g>`,
  flag: `<g ${STROKE}><path d="M5 21V4"/><path d="M5 4.5c4-2 7 2 14 0v9c-7 2-10-2-14 0"/></g>`,
  arrow: `<g ${STROKE}><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></g>`,
  chevron: `<path ${STROKE} d="m9 6 6 6-6 6"/>`,
  back: `<g ${STROKE}><path d="M19 12H5"/><path d="m11 6-6 6 6 6"/></g>`,
  search: `<g ${STROKE}><circle cx="11" cy="11" r="7"/><path d="m20.5 20.5-4.5-4.5"/></g>`,
  copy: `<g ${STROKE}><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/></g>`,
  medal: `<g ${STROKE}><circle cx="12" cy="15" r="6"/><path d="M8.5 10 5.5 3h4l2.5 5"/><path d="m15.5 10 3-7h-4L12 8"/></g>`,
  lock: `<g ${STROKE}><rect x="4.5" y="11" width="15" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></g>`,
  spire: `<path fill="currentColor" d="M12 1.5 14.1 8l1.9 1-.8 4 2.3 1.5-1 7H7.5l-1-7L8.8 13 8 9l1.9-1L12 1.5Zm0 12.5c-1.1 0-2 .9-2 2v3.5h4V16c0-1.1-.9-2-2-2Z"/>`,
};


const parser = new DOMParser();

function parseSvg(markup, size, viewBox = '0 0 24 24') {
  const doc = parser.parseFromString(
    `<svg xmlns="${SVG_NS}" width="${size}" height="${size}" viewBox="${viewBox}" aria-hidden="true" focusable="false">${markup}</svg>`,
    'image/svg+xml',
  );
  return document.importNode(doc.documentElement, true);
}

export function icon(name, size = 18) {
  const el = parseSvg(ICONS[name] ?? ICONS.event, size);
  el.classList.add('icon');
  return el;
}

export function characterClass(id) {
  return CHARACTERS.includes(id) ? `c-${id.toLowerCase()}` : 'c-unknown';
}

// ---- Formatting -------------------------------------------------------------------------

export function duration(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '–';
  const m = Math.round(seconds / 60);
  if (m < 60) return `${Math.max(m, 1)}m`;
  const hours = Math.floor(m / 60);
  return m % 60 ? `${hours}h ${m % 60}m` : `${hours}h`;
}

export function dateLabel(unix) {
  const date = new Date(unix * 1000);
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) });
}

export function fullDate(unix) {
  return new Date(unix * 1000).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export function timeAgo(unix) {
  const seconds = Date.now() / 1000 - unix;
  if (seconds < 90) return 'just now';
  const minutes = seconds / 60;
  if (minutes < 60) return `${Math.round(minutes)} min ago`;
  const hours = minutes / 60;
  if (hours < 24) return `${Math.round(hours)}h ago`;
  const days = hours / 24;
  if (days < 45) return `${Math.round(days)} day${Math.round(days) === 1 ? '' : 's'} ago`;
  return dateLabel(unix);
}

export const percent = (share) => (Number.isFinite(share) ? `${Math.round(share * 100)}%` : '–');
export const plural = (n, word, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;
export const signed = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '0');
// Design rule: picking what is already picked turns it off, back to `none` (no filter, nothing
// pinned). Every filter chip, segment and pin on the site works this way. Tabs and page links
// don't, since a page always shows one of them.
export const toggled = (current, value, none = '') => (current === value ? none : value);

// Game text uses tags like [gold]Weak[/gold]. Colour tags become spans, the rest are dropped.
export function richText(text) {
  const out = document.createDocumentFragment();
  const readable = String(text ?? '')
    .replace(/\[energy:(\w+)\]/g, '$1 energy')
    .replace(/\[star:(\w+)\]/g, '$1 star');
  const parts = readable.split(/(\[\/?[a-z_]+(?:=[^\]]*)?\])/g);
  let current = null;
  for (const part of parts) {
    const tag = part.match(/^\[(\/?)([a-z_]+)/);
    if (tag) {
      current = !tag[1] && ['gold', 'blue', 'red', 'green', 'purple', 'orange', 'aqua'].includes(tag[2]) ? tag[2] : null;
    } else if (part) {
      const lines = part.split('\n');
      lines.forEach((line, i) => {
        if (i > 0) out.append(document.createElement('br'));
        if (!line) return;
        if (current) out.append(h(`span.t-${current}`, null, line));
        else out.append(line);
      });
    }
  }
  return out;
}

// ---- One shared popover: tips for words and numbers, previews for cards and relics -------

let tipEl = null;
let tipOwner = null;
// Pointing at something shows its tip only after a short rest, so moving the mouse across the
// page does not cover what you are heading for. Once one tip is open, the next shows at once.
const TIP_DELAY = 450;
let tipTimer = null;
let tipClosedAt = 0;

// Above the thing it belongs to, or below when there is no room, and always on screen.
function placeTip(anchor) {
  const box = anchor.getBoundingClientRect();
  const tip = tipEl.getBoundingClientRect();
  const margin = 8;
  let left = box.left + box.width / 2 - tip.width / 2;
  left = Math.max(margin, Math.min(left, window.innerWidth - tip.width - margin));
  let top = box.top - tip.height - margin;
  if (top < margin) top = box.bottom + margin;
  top = Math.max(margin, Math.min(top, window.innerHeight - tip.height - margin));
  tipEl.style.left = `${left}px`;
  tipEl.style.top = `${top}px`;
}

// A preview can change size once its image loads or falls back to text, so place it again.
// Neither event bubbles, so they are caught on the way down and handled after the image's own.
function repositionTip() {
  requestAnimationFrame(() => { if (tipOwner) placeTip(tipOwner); });
}

function showTip(anchor) {
  if (!tipEl) {
    tipEl = h('div.tip', { role: 'tooltip' });
    tipEl.addEventListener('load', repositionTip, true);
    tipEl.addEventListener('error', repositionTip, true);
    document.body.append(tipEl);
  }
  tipEl.replaceChildren(anchor._tip());
  tipEl.classList.add('is-open');
  tipOwner = anchor;
  placeTip(anchor);
}

function showTipSoon(anchor) {
  clearTimeout(tipTimer);
  const warm = tipOwner || Date.now() - tipClosedAt < 300;
  tipTimer = setTimeout(() => { if (anchor.isConnected) showTip(anchor); }, warm ? 0 : TIP_DELAY);
}

export function hideTip() {
  clearTimeout(tipTimer);
  if (tipOwner) tipClosedAt = Date.now();
  tipEl?.classList.remove('is-open');
  tipOwner = null;
}

function toggleTip(e) {
  const el = e.currentTarget;
  e.preventDefault();
  e.stopPropagation();
  if (tipOwner === el) hideTip();
  else showTip(el);
}

// A tip shows on a resting pointer, keyboard focus or a tap. clickThrough: for something inside a
// link (a run row's act bars), a mouse click is the link's, so it still opens the page; a tap,
// with no pointer resting to show the tip, still toggles it.
export function withTip(el, build, { clickThrough = false } = {}) {
  el._tip = build;
  let pointer = '';
  el.addEventListener('pointerdown', (e) => { pointer = e.pointerType; });
  el.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') showTipSoon(el); });
  el.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') hideTip(); });
  el.addEventListener('focus', () => { if (el.matches(':focus-visible')) showTip(el); });
  el.addEventListener('blur', hideTip);
  el.addEventListener('click', (e) => { if (!(clickThrough && pointer === 'mouse')) toggleTip(e); });
  return el;
}

// A preview (a card, relic or potion, built in pieces.js) shows only when clicked, and a
// second click puts it away. Pointing across a row of cards never covers the next one.
export function withPeek(el, build) {
  el._tip = build;
  el.addEventListener('click', toggleTip);
  return el;
}

document.addEventListener('click', hideTip);
// Any scroll hides it, the page's or a panel's (scroll events don't bubble, so this listens early).
document.addEventListener('scroll', hideTip, { capture: true, passive: true });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hideTip(); });
