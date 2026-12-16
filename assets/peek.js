// The peek: a quick look at one tile of a wall, beside the tile, with a link to its full page.
// Tapping a tile opens it; tapping the same tile, Esc or a click outside closes it; another tile
// moves it there; ← and → step to the previous and next tile on show. It floats over the wall and
// never moves the tiles. On a phone (720px and narrower) the same peek is a bottom sheet over a
// scrim. The open tile is kept in the address (--open-<id>), written without a history entry,
// so Back leaves the wall, and a reload or a shared link opens the same peek again.
// The same card also opens from a row on any page (peekOn, at the end): the row shows a glance,
// and its peek holds the rest. Markup: design/rebuild-spec.md §2.6.
import { h } from './ui.js';

const PHONE = '(max-width: 720px)';
const GAP = 6;

// ---- The address -------------------------------------------------------------------------------

// The address with its --open- part changed, without a history entry or a new render.
export function setOpen(id) {
  const parts = location.hash.replace(/^#/, '').split('--').filter((p) => p && !p.startsWith('open-'));
  if (id) parts.push(`open-${id}`);
  history.replaceState(history.state, '', `#${parts.join('--')}`);
}

// The wall a full page was opened from, filters and peek and all, one per wall, so the page's
// way back lands where you were. A page reached any other way goes back to the bare wall, with
// its own tile's peek open.
const wallReturns = new Map();

export function rememberWall(wall, hash = location.hash) {
  wallReturns.set(wall, hash);
}

export function returnHref(wall, id = null) {
  const base = wallReturns.get(wall) ?? `#${wall}`;
  const parts = base.replace(/^#/, '').split('--').filter((p) => p && !p.startsWith('open-'));
  if (id) parts.push(`open-${id}`);
  return `#${parts.join('--')}`;
}

// ---- The peek ----------------------------------------------------------------------------------

// The peek's markup, filled by fill(view): { banner, name, kicker, num, body, href, go }. banner:
// art that runs to the peek's top edge, above the name (an event's scene). id: the element's id,
// 'peek' for a wall's and 'row-peek' for a row's, or off for a copy that isn't a live peek (the
// design page's specimen).
function card({ id = 'peek', onClose = null } = {}) {
  const nameEl = h('h2.peek-name', { id: id ? `${id}-name` : null, tabindex: '-1' });
  const kicker = h('p.peek-kicker');
  const num = h('span.peek-num');
  const body = h('div.peek-body');
  const go = h('a.btn.is-primary.is-lg.peek-go', { href: '#' });
  const head = h('header.peek-head', null, nameEl, kicker, num);
  const el = h('div.peek', { id: id || null, role: 'dialog', 'aria-labelledby': id ? `${id}-name` : null, 'aria-label': id ? null : 'Peek' },
    h('button.peek-x', { type: 'button', 'aria-label': 'Close', title: 'Close (Esc)', onclick: () => onClose?.() }, '✕'),
    head,
    body,
    go);
  let banner = null;
  const fill = (view) => {
    banner?.remove();
    banner = view.banner ?? null;
    if (banner) el.insertBefore(banner, head);
    nameEl.textContent = view.name ?? '';
    kicker.replaceChildren(...[view.kicker].flat().filter(Boolean));
    kicker.hidden = !view.kicker;
    num.replaceChildren(...[view.num].flat().filter(Boolean));
    num.hidden = !view.num;
    body.replaceChildren(...[view.body].flat(Infinity).filter(Boolean));
    go.hidden = !view.href;
    go.href = view.href ?? '#';
    go.replaceChildren(view.go ?? 'Open full page →');
  };
  return { el, nameEl, go, fill };
}

const topbarH = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--topbar-h')) || 60;

// Where a peek w wide and ht tall goes beside the box t (screen coordinates): on its right, or on
// its left when the right would run past area's right edge; level with its top, but never under
// the top bar or past the bottom of the screen. fits: whether either side had room.
function beside(t, w, ht, area) {
  let left = t.right + GAP;
  let side = 'r';
  if (left + w > area.right) {
    side = 'l';
    left = Math.max(area.left, t.left - GAP - w);
  }
  const top = Math.max(topbarH() + GAP, Math.min(t.top - GAP, window.innerHeight - GAP - ht));
  return { left, top, side, fits: side === 'r' || t.left - GAP - w >= area.left };
}

// A peek drawn in place, filled and still, for the design page.
export function peekCard(view, { side = 'r' } = {}) {
  const c = card({ id: false });
  c.fill(view);
  c.el.dataset.side = side;
  return c.el;
}

// root: the element holding the wall's tiles (each a .tile with data-id), in wall order.
// find(id): the thing, shown or not. render(entry): { name, kicker, num, body, href, go } for the
// head, the body and the "Open full page" link. wall: the wall's key, for the way back.
// Returns { open(id), close(), toggle(id), current(), mount(id), unmount(), place() }.
export function peek({ root, find, render, wall, onChange = null }) {
  const { el, nameEl, go, fill } = card({ onClose: () => close() });
  el.hidden = true;
  const scrim = h('div.peek-scrim', { hidden: true, onclick: () => close() });
  go.addEventListener('click', () => rememberWall(wall));
  let openId = null;

  const tiles = () => [...root.querySelectorAll('.tile[data-id]')];
  const shownTiles = () => tiles().filter((t) => t.offsetParent !== null || t.getClientRects().length);
  const tileOf = (id) => (id ? tiles().find((t) => t.dataset.id === id) ?? null : null);
  const phone = () => matchMedia(PHONE).matches;

  // Beside the tile, on its right, or on its left when the right would run past the wall; level
  // with the tile's top, but never below the bottom of the screen or under the top bar.
  function place() {
    const tile = tileOf(openId);
    if (!tile) return;
    const wallEl = tile.closest('.wall') ?? root;
    if (el.parentElement !== wallEl) wallEl.append(el);
    const sheet = phone();
    el.classList.toggle('is-sheet', sheet);
    scrim.hidden = !sheet;
    if (sheet) {
      el.style.removeProperty('--peek-x');
      el.style.removeProperty('--peek-y');
      return;
    }
    const box = (el.offsetParent ?? wallEl).getBoundingClientRect();
    const { left, top, side } = beside(tile.getBoundingClientRect(), el.offsetWidth, el.offsetHeight, wallEl.getBoundingClientRect());
    el.dataset.side = side;
    // kit.css places it from these, measured from the wall's corner.
    el.style.setProperty('--peek-x', `${Math.round(left - box.left)}px`);
    el.style.setProperty('--peek-y', `${Math.round(top - box.top)}px`);
  }

  function open(id, { scroll = false, focus = true } = {}) {
    const entry = find(id);
    const tile = tileOf(id);
    if (!entry || !tile) return false;
    const view = render(entry);
    tileOf(openId)?.classList.remove('is-open');
    tileOf(openId)?.setAttribute('aria-expanded', 'false');
    openId = id;
    fill(view);
    tile.classList.add('is-open');
    tile.setAttribute('aria-expanded', 'true');
    if (scroll) {
      const r = tile.getBoundingClientRect();
      if (r.top < 0 || r.bottom > window.innerHeight) tile.scrollIntoView({ block: 'center' });
    }
    el.hidden = false;
    if (!scrim.isConnected) document.body.append(scrim);
    place();
    el.scrollTop = 0;
    if (focus) nameEl.focus({ preventScroll: true });
    setOpen(id);
    rememberWall(wall);
    onChange?.(id);
    return true;
  }

  function close({ refocus = true } = {}) {
    if (!openId) return;
    const tile = tileOf(openId);
    tile?.classList.remove('is-open');
    tile?.setAttribute('aria-expanded', 'false');
    openId = null;
    el.hidden = true;
    scrim.hidden = true;
    setOpen(null);
    rememberWall(wall);
    if (refocus && el.contains(document.activeElement)) tile?.focus({ preventScroll: true });
    onChange?.(null);
  }

  function step(dir) {
    const list = shownTiles();
    const at = list.findIndex((t) => t.dataset.id === openId);
    if (at < 0 || list.length < 2) return;
    const next = list[(at + dir + list.length) % list.length];
    open(next.dataset.id, { scroll: true });
  }

  const onKey = (e) => {
    if (!openId || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;
    if (e.key === 'Escape' && !(typing && e.target.value)) {
      e.preventDefault();
      close();
    } else if (!typing && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault();
      step(e.key === 'ArrowLeft' ? -1 : 1);
    }
  };
  // A click anywhere but the peek or a tile closes it (a tile toggles it itself).
  const onClick = (e) => {
    if (!openId || el.contains(e.target) || e.target.closest?.('.tile[data-id]')) return;
    close({ refocus: false });
  };
  const onResize = () => place();
  // Art loads after the peek opens and makes it taller: place it again so its foot stays on screen.
  const grows = typeof ResizeObserver === 'function' ? new ResizeObserver(() => openId && place()) : null;

  return {
    el,
    open,
    close,
    place,
    toggle: (id) => (openId === id ? close() : open(id)),
    current: () => openId,
    mount(wanted) {
      document.addEventListener('keydown', onKey);
      document.addEventListener('click', onClick);
      window.addEventListener('resize', onResize);
      grows?.observe(el);
      rememberWall(wall);
      // A tile the filters hide can't be peeked: the address forgets it.
      if (wanted && !open(wanted, { scroll: true, focus: false })) setOpen(null);
    },
    unmount() {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('click', onClick);
      window.removeEventListener('resize', onResize);
      grows?.disconnect();
      scrim.remove();
    },
  };
}

// ---- A row's peek ------------------------------------------------------------------------------

// The same card, opened from a row instead of a tile. Design rule: a row shows its picture, its name
// and one figure; what explains the figure (the counts behind a share, the breakdown, the why, the
// record) waits in the row's peek. Tapping the row opens it beside the row, on its right, or its
// left, or under it when neither side has room, and it scrolls with the page. Tapping the same row,
// ✕, Esc, a click outside or leaving the page closes it, and another row moves it there: one at a
// time on the whole page. On a phone it is the wall peek's bottom sheet. It isn't kept in the
// address: it is a closer look at a row, not a place to come back to.

let rowCard = null;
let openRow = null;
let watch = null;

const anchorOf = (trigger) => trigger._peekAnchor ?? trigger;
const pageX = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--page-x')) || 24;

function rowPeek() {
  if (rowCard) return rowCard;
  rowCard = card({ id: 'row-peek', onClose: () => closeRowPeek() });
  rowCard.el.hidden = true;
  rowCard.scrim = h('div.peek-scrim', { hidden: true, onclick: () => closeRowPeek({ refocus: false }) });
  document.body.append(rowCard.el, rowCard.scrim);
  document.addEventListener('click', (e) => {
    if (!openRow || rowCard.el.contains(e.target) || anchorOf(openRow).contains(e.target)) return;
    closeRowPeek({ refocus: false });
  });
  document.addEventListener('keydown', (e) => {
    if (!openRow || e.key !== 'Escape' || e.defaultPrevented) return;
    e.preventDefault();
    closeRowPeek();
  });
  // A new page takes its rows away; so does a page drawn again after a sync (the row's size drops
  // to nothing, which the watch below sees).
  window.addEventListener('hashchange', () => closeRowPeek({ refocus: false }));
  window.addEventListener('resize', placeRowPeek);
  // Art loads after it opens and makes it taller: place it again so its foot stays on screen.
  if (typeof ResizeObserver === 'function') {
    watch = new ResizeObserver(() => placeRowPeek());
    watch.observe(rowCard.el);
  }
  return rowCard;
}

function placeRowPeek() {
  if (!openRow) return;
  const anchor = anchorOf(openRow);
  if (!anchor.isConnected) {
    closeRowPeek({ refocus: false });
    return;
  }
  const { el, scrim } = rowCard;
  const sheet = matchMedia(PHONE).matches;
  el.classList.toggle('is-sheet', sheet);
  scrim.hidden = !sheet;
  if (sheet) {
    el.style.removeProperty('--peek-x');
    el.style.removeProperty('--peek-y');
    return;
  }
  // Beside what was tapped, level with the row's top (see peekOn's by).
  const row = anchor.getBoundingClientRect();
  const by = besideBox(openRow, row);
  const t = { left: by.left, right: by.right, top: row.top, bottom: row.bottom };
  const w = el.offsetWidth;
  const ht = el.offsetHeight;
  const area = { left: pageX(), right: document.documentElement.clientWidth - pageX() };
  let { left, top, side, fits } = beside(t, w, ht, area);
  if (!fits) {
    // A row as wide as the page: under it, or over it when the screen ends first.
    side = 'b';
    left = Math.min(Math.max(area.left, t.left), area.right - w);
    top = t.bottom + GAP + ht <= window.innerHeight ? t.bottom + GAP : Math.max(topbarH() + GAP, t.top - GAP - ht);
  }
  el.dataset.side = side;
  // kit.css places it from these, measured from the page's corner, so it scrolls with the row.
  el.style.setProperty('--peek-x', `${Math.round(left + window.scrollX)}px`);
  el.style.setProperty('--peek-y', `${Math.round(top + window.scrollY)}px`);
}

// The box the card goes beside: the row, the trigger, or the words of an element (its children's
// widest reach, since a block spans its column whatever its words do).
function besideBox(trigger, row) {
  const by = trigger._peekBy;
  if (by === 'row') return row;
  if (by instanceof Element && by.isConnected) {
    const kids = [...by.children].map((c) => c.getBoundingClientRect()).filter((r) => r.width);
    const box = by.getBoundingClientRect();
    return kids.length ? { left: box.left, right: Math.max(...kids.map((r) => r.right)) } : box;
  }
  return trigger.getBoundingClientRect();
}

function markOpen(trigger, on) {
  trigger.setAttribute('aria-expanded', String(on));
  anchorOf(trigger).classList.toggle('is-open', on);
  if (on) watch?.observe(anchorOf(trigger));
  else watch?.unobserve(anchorOf(trigger));
}

function openRowPeek(trigger) {
  const view = trigger._peek();
  if (!view) return;
  const c = rowPeek();
  if (openRow && openRow !== trigger) markOpen(openRow, false);
  openRow = trigger;
  c.fill(view);
  markOpen(trigger, true);
  c.el.hidden = false;
  placeRowPeek();
  c.el.scrollTop = 0;
  c.nameEl.focus({ preventScroll: true });
}

export function closeRowPeek({ refocus = true } = {}) {
  if (!openRow) return;
  const trigger = openRow;
  openRow = null;
  markOpen(trigger, false);
  const hadFocus = rowCard.el.contains(document.activeElement);
  rowCard.el.hidden = true;
  rowCard.scrim.hidden = true;
  if (refocus && hadFocus && trigger.isConnected) trigger.focus({ preventScroll: true });
}

// Makes trigger, a button, open a peek of render(): the same view a wall's peek takes, { name,
// kicker, num, body, href, go }, built when it opens. anchor: the row the peek sits beside, when the
// trigger is the name in it; a tap anywhere on the row opens it then, except on a link or another
// control in it, which keep their own jobs. The row takes .peek-row, and .is-open while its peek
// is; the trigger takes .peek-row-name, so it lights like a link and turns gold when open (kit.css).
// by: where the card goes. 'name' (the default): beside the trigger, in a wide row whose far edge is
// far from the eye. 'row': beside the whole row, a narrow one such as a side column's, where beside
// the name would cover the row's own figure. An element: beside the end of its words, so the card
// covers none of the row's glance (a counter's name over its tags).
export function peekOn(trigger, render, { anchor = null, by = 'name' } = {}) {
  trigger._peek = render;
  trigger._peekBy = by;
  if (anchor && anchor !== trigger) trigger._peekAnchor = anchor;
  trigger.classList.add('peek-row-name');
  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-controls', 'row-peek');
  const toggle = (e) => {
    e.preventDefault();
    if (openRow === trigger) closeRowPeek();
    else openRowPeek(trigger);
  };
  trigger.addEventListener('click', toggle);
  const row = anchorOf(trigger);
  row.classList.add('peek-row');
  if (row !== trigger) {
    row.addEventListener('click', (e) => {
      const control = e.target.closest('a, button, input, select, textarea, label, [role="button"]');
      // Selecting words in a row isn't a tap on it.
      if ((control && row.contains(control)) || String(getSelection?.() ?? '')) return;
      toggle(e);
    });
  }
  return trigger;
}

// A row's name as the button that opens its peek (peekOn), with the row as its anchor.
export const peekName = (text, row, render, { by = 'name' } = {}) => peekOn(h('button', { type: 'button' }, text), render, { anchor: row, by });
