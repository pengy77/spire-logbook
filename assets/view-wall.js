// A wall: every card, relic, fight or event in the game as tiles, a left rail of filters, a head
// with how many are shown, a chip for each filter that is on and the sort, and a peek beside a
// tapped tile (peek.js). Cards, Relics, Monsters and Events are each one of these
// (view-cards.js, view-relics.js, view-foes.js, view-events.js), each with its own filters
// (facets.js), tiles, peek and order. The markup is design/rebuild-spec.md §2.2 to §2.6.
//
// The filters live in the address (--type-Attack,Skill), so the rail's options and the chips are
// plain links. The search box narrows the wall as you type and stays out of the address; the
// rail's counts include it. A filter link keeps the open peek when its tile still passes.
import { applyFacets, clearAll, paramOf, passes, pickChange, pickedChips, railOf, readPicks } from './facets.js';
import { page, rail, railSection, searchBox, sortMenu, wall, wallHead, wallHeading } from './kit.js';
import { peek as makePeek } from './peek.js';
import { parseHash, wallHref } from './routes.js';
import { h } from './ui.js';

// What a wall's search held, and whether its phone sheet of filters was open, so a filter tapped
// on the wall (which draws the wall again) keeps both. Going to another wall starts afresh.
const kept = { wall: null, search: '', sheet: false };

// The rail's character icons go three to a row, with short names.
const SHORT = { NECROBINDER: 'Necro' };

// key: the wall's page (cards, relics, monsters, events); its nav section is the same.
// cfg: {
//   title, noun(n), searchLabel, facets, entries, matches(entry, query),
//   sorts(picks): [{ key, label }], the first the default; order(list, sortKey, picks),
//   layout(list, { sortKey, picks, tileOf }): the wall's body, from the ordered list,
//   tile(entry, onclick): a kit tile with data-id and its page's href,
//   peek(entry, picks): { name, kicker, num, body, href },
//   ico(key, value): a rail option's icon; sub(key, value): a line under its name,
//   foot(picks): the rail's last line; find(id): any entry by id,
//   load(): a promise of the entries with your numbers, for a wall that paints before they are read,
//   empty: what an empty wall says when there is nothing at all,
// }
export function wallView(store, params, key, cfg) {
  let entries = cfg.entries;
  let loading = Boolean(cfg.load);
  const picks = readPicks(cfg.facets, params);
  const sorts = cfg.sorts(picks);
  const sortKey = sorts.some((s) => s.key === params.get('sort')) ? params.get('sort') : sorts[0].key;
  const anyPicked = cfg.facets.some((f) => picks[f.key].length);

  // This wall's address with some params changed (null drops one): the filters in the rail's
  // order, then the sort. The open peek is left off (carry adds it back).
  const hrefWith = (changes = {}) => wallHref(key, [
    ...cfg.facets.map((f) => [f.key, f.key in changes ? changes[f.key] : paramOf(picks[f.key])]),
    ['sort', 'sort' in changes ? changes.sort : sortKey === sorts[0].key ? null : sortKey],
  ]);

  if (kept.wall !== key) Object.assign(kept, { wall: key, search: '', sheet: false });
  const { el: searchEl, input: search } = searchBox(cfg.searchLabel);
  searchEl.classList.add('rail-search');
  search.value = kept.search;
  const query = () => search.value.trim().toLowerCase();

  const railEl = rail({ search: searchEl });
  const footEl = h('div.rail-foot', { hidden: true });
  railEl.append(footEl);
  let headEl = h('div.wall-head');
  const body = h('div.wall-body');
  const root = page({ rail: railEl, head: headEl, body });

  const find = cfg.find ?? ((id) => entries.find((e) => e.id === id));
  const peek = makePeek({ root: body, find, render: (e) => cfg.peek(e, picks), wall: key });
  const tiles = new Map();
  const tileOf = (e) => {
    if (!tiles.has(e.id)) tiles.set(e.id, cfg.tile(e, () => peek.toggle(e.id)));
    return tiles.get(e.id);
  };

  // A filter link keeps the open peek when the open thing still passes the filters it leads to.
  const carry = (href) => {
    const open = peek.current();
    const entry = open ? find(open) : null;
    if (!entry) return href;
    const target = readPicks(cfg.facets, parseHash(href).params);
    const q = query();
    return passes(entry, cfg.facets, target) && (!q || cfg.matches(entry, q)) ? `${href}--open-${open}` : href;
  };
  root.addEventListener('click', (e) => {
    const a = e.target.closest?.('a[href]');
    if (a && a.closest('.rail, .wall-head')) a.setAttribute('href', carry(a.getAttribute('href')));
  });

  // ---- The phone's sheet of filters
  let shown = [];
  const noun = (n) => cfg.noun(n);
  const toggleSays = (open) => root.querySelector('.rail-toggle')?.setAttribute('aria-expanded', String(open));
  // The page under a full-screen sheet stays still.
  const lockScroll = (on) => { document.body.style.overflow = on ? 'hidden' : ''; };
  function openSheet() {
    kept.sheet = true;
    toggleSays(true);
    lockScroll(true);
    railEl.classList.add('is-sheet');
    railEl.querySelector('.rail-sheet-head')?.remove();
    railEl.querySelector('.rail-done-bar')?.remove();
    railEl.prepend(h('div.rail-sheet-head', null, h('h2', null, 'Filters'),
      h('button.peek-x', { type: 'button', 'aria-label': 'Close', title: 'Close (Esc)', onclick: closeSheet }, '✕')));
    railEl.append(h('div.rail-done-bar', null,
      h('button.btn.is-primary.is-lg.rail-done', { type: 'button', onclick: closeSheet }, `Show ${shown.length} ${noun(shown.length)}`)));
  }
  function closeSheet() {
    kept.sheet = false;
    toggleSays(false);
    lockScroll(false);
    railEl.classList.remove('is-sheet');
    railEl.querySelector('.rail-sheet-head')?.remove();
    railEl.querySelector('.rail-done-bar')?.remove();
  }

  // ---- Drawing
  const option = (o, look) => ({
    href: hrefWith(pickChange(cfg.facets, picks, o.key, o.value)),
    label: look === 'chars' ? SHORT[o.value] ?? o.label : o.label,
    title: look === 'chars' ? o.label : null,
    n: o.n, on: o.on,
    ico: cfg.ico?.(o.key, o.value) ?? null,
    sub: cfg.sub?.(o.key, o.value) ?? null,
    children: o.children?.map((c) => option(c, look)),
  });

  function paintRail(searched) {
    railEl.querySelectorAll(':scope > .rail-sec').forEach((n) => n.remove());
    const sections = railOf(searched, cfg.facets, picks).map((s) => ({ ...s, options: s.options.map((o) => option(o, s.look)) }));
    searchEl.after(...sections.map(railSection));
    const foot = cfg.foot?.(picks) ?? null;
    footEl.replaceChildren(...[foot].flat().filter(Boolean));
    footEl.hidden = !foot;
    const done = railEl.querySelector('.rail-done');
    if (done) done.textContent = `Show ${shown.length} ${noun(shown.length)}`;
  }

  function paintHead() {
    const chips = pickedChips(cfg.facets, picks);
    const next = wallHead({
      n: shown.length,
      noun: noun(shown.length),
      toggle: h('button.btn.is-sm.rail-toggle', { type: 'button', 'aria-expanded': String(Boolean(kept.sheet)), onclick: openSheet }, 'Filters',
        chips.length ? h('span.badge.is-sm', null, chips.length) : null),
      chips: chips.map((c) => ({
        href: hrefWith(pickChange(cfg.facets, picks, c.key, c.value)),
        name: c.valueLabel,
        title: `${c.label}: ${c.valueLabel}. Remove it`,
      })),
      clear: anyPicked ? hrefWith(clearAll(cfg.facets)) : null,
      sort: sortMenu(sorts, sortKey, (k) => {
        location.hash = carry(hrefWith({ sort: k === sorts[0].key ? null : k }));
      }),
      note: loading ? 'Reading your runs…' : null,
      loading,
    });
    headEl.replaceWith(next);
    headEl = next;
  }

  function paint() {
    const q = query();
    const searched = q ? entries.filter((e) => cfg.matches(e, q)) : entries;
    shown = cfg.order(applyFacets(searched, cfg.facets, picks), sortKey, picks);
    paintRail(searched);
    paintHead();
    if (shown.length) body.replaceChildren(...[cfg.layout(shown, { sortKey, picks, tileOf })].flat(Infinity).filter(Boolean));
    else if (!entries.length) body.replaceChildren(h('p.empty.is-list', null, cfg.empty ?? 'Nothing here yet.'));
    else {
      const clear = anyPicked ? hrefWith(clearAll(cfg.facets)) : null;
      body.replaceChildren(h('p.empty.is-list', null, anyPicked ? 'Nothing matches. Remove a filter above.' : 'Nothing by that name.',
        clear ? [' ', h('a.go', { href: clear }, 'Clear all')] : null));
    }
    // The open tile may be gone (searched away): the peek goes with it.
    const open = peek.current();
    if (open && !shown.some((e) => e.id === open)) peek.close({ refocus: false });
    else if (open) peek.place();
  }

  search.addEventListener('input', () => {
    kept.search = search.value;
    paint();
  });
  search.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && search.value) {
      e.preventDefault();
      search.value = '';
      kept.search = '';
      paint();
    }
  });
  // "/" finds on this wall; Esc closes the phone's sheet.
  const onKey = (e) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;
    if (e.key === '/' && !typing) {
      e.preventDefault();
      search.focus();
    } else if (e.key === 'Escape' && kept.sheet && !peek.current()) closeSheet();
  };

  paint();
  if (kept.sheet) openSheet();

  let alive = true;
  return {
    nav: key,
    title: cfg.title,
    content: root,
    mounted: () => {
      document.addEventListener('keydown', onKey);
      // After the last page's cleanup, which lets the page scroll again.
      lockScroll(kept.sheet);
      peek.mount(params.get('open'));
      if (!cfg.load) return;
      cfg.load().then((loaded) => {
        if (!alive) return;
        entries = loaded;
        loading = false;
        tiles.clear();
        const open = peek.current();
        paint();
        // The peek shows the numbers just read.
        if (open && shown.some((e) => e.id === open)) peek.open(open, { focus: false });
        else if (!open && params.get('open')) peek.mount(params.get('open'));
      }).catch((err) => {
        console.error(err);
        loading = false;
        paintHead();
      });
    },
    cleanup: () => {
      alive = false;
      document.removeEventListener('keydown', onKey);
      lockScroll(false);
      peek.unmount();
    },
  };
}

// How it went for you, as the You facet's small square: you did it (plain ink), only skipped it,
// never met it, won with it, it killed you, it is in a find, a plan to check.
const SWATCHES = { skipped: 'is-skipped', never: 'is-never', won: 'is-won', killed: 'is-killed', find: 'is-find', drafts: 'is-drafts' };
export const youSwatch = (value) => h(`i.swatch${SWATCHES[value] ? `.${SWATCHES[value]}` : ''}`);

// ---- Layouts ------------------------------------------------------------------------------------

// One wall of tiles, cut into groups with a heading each (wallHeading in kit.js) at the broadest
// level the list still splits on (groupLevel in order.js), or none. level: { key(entry),
// head(key, entry) } → { label, glyph, sub(list) }. size: the wall's tile size (spec §2.5).
export function groupedWall(list, { size, cls = '', level = null, tileOf }) {
  const wallEl = wall(size, cls);
  list.forEach((e, i) => {
    if (level) {
      const k = level.key(e);
      if (i === 0 || k !== level.key(list[i - 1])) {
        const group = list.filter((x) => level.key(x) === k);
        const head = level.head(k, e);
        // No count: the rail beside the wall already says how many each group holds.
        if (head) wallEl.append(wallHeading({ ...head, sub: head.sub?.(group) ?? null }));
      }
    }
    wallEl.append(tileOf(e));
  });
  return wallEl;
}
