// The site's building blocks. Every page builds its frame, filters, characters, walls and
// numbers from these, so the same thing looks and behaves the same everywhere (kit.css).
// Cards, relics and potions come from pieces.js, a tile's peek from peek.js, a discovery's row
// from find-row.js. The markup of the rail, the wall head, the detail page, record bars and the
// outcome strip is the contract in design/rebuild-spec.md §2.
//
// Design rules (the README's "Design rule:" paragraphs say each in full):
// - Guide the eye. A page answers one question, first, under its title; the rest follows in the
//   order a player asks, loudest first. Where the game has a picture for something, draw it.
// - Group with space, headings and hairlines, never containers. Art floats on the page; the only
//   floating surfaces are the peek, the phone sheets, tooltips and search.
// - A detail page is detailPage(): crumb, hero, h2 sections (or, with tab, one section at a time
//   under the site's tabs), an optional side column, a quiet footer. Tabs inside a section only
//   where one thing has a version per character (a monster's Counters).
// - Filters live in the wall's left rail, in labelled sections, each option with an icon, a name
//   and a count; what is on repeats as a removable chip in the head row. No right-hand panel: a
//   tile opens a peek, and the peek's button opens the page.
// - Picking what is already picked turns it off (toggled() in ui.js, pickChange() in facets.js).
//   Tabs, page links and the character page's coins don't.
// - Controls never change size when picked, so nothing shifts under the pointer.
// - A glance first, the rest on a tap: a row shows its picture, its name and one figure, and what
//   explains the figure (counts, why, the record) waits in the row's peek (peekOn in peek.js, the
//   wall peek's own card). A long list shows its first few, then Show all (firstFew).
// - Every page is a page() frame, and only the frame spaces a page's blocks, so switching pages
//   or tabs never moves the title, the filters or the first tile.
import { art, cssUrl, src } from './art.js';
import { h, icon, toggled } from './ui.js';

// ---- Page frame ---------------------------------------------------------------------------

// The page frame: every page is one, so every page has the same skeleton and the same rhythm
// (kit.css). Its blocks, top to bottom, all optional:
// - back: { href, label }, a detail page's way back to where it was opened from.
// - head: the title row (pageHead) of a page in the top bar, or a detail page's hero.
// - tabs: a detail page's tabs, under its hero (tabs()).
// - tools: what narrows the content (Runs' character strip).
// - body: the content, one block or several.
// The frame spaces the blocks itself, and pages never do. It returns the element.
// - rail: a wall's left rail of filters (rail()). The frame becomes two columns, the rail and
//   the rest (.has-rail), and head is the wall head (wallHead()).
// - cls: a frame of another kind (.is-detail, from detailPage()).
export function page({ back = null, head = null, tabs: tabBar = null, tools = null, body = [], rail: railEl = null, cls = '' } = {}) {
  if (railEl) return h(`div.frame.has-rail${cls}`, null, railEl, h('div.frame-main', null, head, tools, body));
  return h(`div.frame${cls}`, null,
    back ? h('a.frame-back', { href: back.href }, icon('back', 16), back.label) : null,
    head, tabBar, tools, body);
}

// A page about one thing (a monster, card, relic, event, character): the way back as a crumb,
// the hero (art beside words), the sections in one column with an optional side column, and a
// quiet footer of links. Built on page(), so it shares the frame.
// - crumb: [{ href, label } | { label }], the first the wall it was opened from.
// - hero: { art, kicker, title, lede, more, facts, scene, cls }. more: lines under the lede, as
//   they are. cls: a class for one kind of hero (a run's banner, by how the run ended). scene: where it happens, as pictures layered first to last (one that fails to load lets
//   the next show through), or [] for none. With a scene the hero is a banner, as a run's is: one
//   rounded surface with the place behind the words, the art at its left and the facts at its
//   right end, so it stays as short as a run's banner.
// - main: [{ id, title, aside, action, href, body }]; side: [{ id, title, body }]. A section with
//   no body is left out. action: a control at the end of the section's heading row (a review
//   switch).
// - tab: the id of the main section to show, to put the main column in tabs: one section at a
//   time, their titles as the tabs (each section's href is its tab's link), the open one's aside
//   at the end of the row. The side column stays as it is. With one section there are no tabs.
// - after: what ends the main column (a review bar).
// - cls: a class for the frame, for one kind of page (.is-character).
export function detailPage({ crumb = [], hero = null, main = [], side = [], foot = null, tabs: tabBar = null, tab = null, after = null, cls = '' }) {
  const has = (sec) => sec && [sec.body].flat().some(Boolean);
  const mainSecs = main.filter(has);
  const sideSecs = side.filter(has);
  const tabbed = tab !== null && mainSecs.length > 1;
  const open = tabbed ? mainSecs.find((sec) => sec.id === tab) ?? mainSecs[0] : null;
  return page({
    cls: `.is-detail${cls}`,
    head: [
      crumb.length ? h('nav.crumb', { 'aria-label': 'Breadcrumb' }, crumb.map((c, i) => [
        i ? h('span.crumb-sep', { 'aria-hidden': 'true' }, '›') : null,
        c.href ? h('a.go', { href: c.href }, c.label) : h('span', null, c.label),
      ])) : null,
      hero ? heroHead(hero) : null,
    ],
    tabs: tabBar,
    body: [
      h('div.detail-cols', null,
        h('div.detail-main', null, tabbed
          ? h('section.detail-sec.is-tabbed', { id: open.id ?? null },
            h('div.sec-tabs', null,
              tabs(mainSecs.map((sec) => ({ href: sec.href, label: sec.title, on: sec === open })), { label: 'Sections', cls: '.is-sections' }),
              open.aside ? h('span.sec-aside', null, open.aside) : null, open.action ?? null),
            open.body)
          : mainSecs.map((sec) => h('section.detail-sec', { id: sec.id ?? null },
            sec.title ? h('div.sec-head', null, h('h2.sec-title', null, sec.title), sec.aside ? h('span.sec-aside', null, sec.aside) : null, sec.action ?? null) : null,
            sec.body)), after),
        sideSecs.length ? h('aside.detail-side', null, sideSecs.map((sec) => h('section.side-sec', { id: sec.id ?? null },
          sec.title ? h('h3.side-title', null, sec.title) : null, sec.body))) : null),
      foot ? h('footer.detail-foot', null, foot) : null,
    ],
  });
}

// A detail page's hero: art beside words, or with a scene, a banner (see detailPage).
function heroHead(hero) {
  const banner = Array.isArray(hero.scene);
  const facts = hero.facts ? h('div.hero-facts', null, hero.facts) : null;
  return h(`header.hero${banner ? '.is-banner' : ''}${hero.cls ?? ''}`, { style: hero.scene?.length ? `--scene:${hero.scene.map(cssUrl).join(', ')}` : null },
    hero.art ? h('div.hero-art', null, hero.art) : null,
    h('div.hero-words', null,
      hero.kicker ? h('p.kicker', null, hero.kicker) : null,
      h('h1.detail-title', null, hero.title),
      hero.lede ? h('p.hero-lede', null, hero.lede) : null,
      hero.more ?? null,
      banner ? null : facts),
    banner ? facts : null);
}

// A group inside a section: its name in small caps over a hairline that runs to the column's
// edge, so what follows reads as part of it (a monster's phase, a plan's way, what not to count
// on). One step under a section's title or tab, one over the rows in it. tone: 'gold' for the
// group that leads, 'bad' for one that warns.
export function groupHead(label, { tone = '' } = {}) {
  return h(`h3.group-head${tone ? `.is-${tone}` : ''}`, null, h('span', null, label));
}

// A page's title and, optionally, its tabs on the same line.
export function pageHead(title, tabItems = null) {
  return h('header.page-head', null, h('h1', null, title), tabItems ? tabs(tabItems) : null);
}

// Tabs: page sections. Each is { href, label, on } or { onclick, label, on, count }. glyph: an
// icon before the name (a character's); badge: a gold count of what is left to do there ("2 to
// check"); dim: a tab with nothing in it yet. action: a link of its own in the open tab (the
// monster page's review switch); that tab is then drawn as a div, since a link can't hold a link.
export function tabs(items, { label = 'Sections', cls = '' } = {}) {
  return h(`nav.tabs${cls}`, { 'aria-label': label }, items.map((t) => {
    const tag = t.action ? 'div.tab' : t.href ? 'a.tab' : 'button.tab';
    return h(`${tag}${t.dim ? '.is-dim' : ''}`, {
      href: t.action ? null : t.href ?? null,
      type: t.action || t.href ? null : 'button',
      onclick: t.action ? null : t.onclick ?? null,
      'aria-current': t.on ? 'page' : null,
      title: t.title ?? null,
    }, t.glyph ?? null, t.glyph ? h('span.tab-name', null, t.label) : t.label, t.count != null ? h('span.tab-count', null, t.count) : null,
    t.badge ? h('span.badge.is-gold.tab-todo', null, t.badge) : null,
    t.action ?? null);
  }));
}

// ---- Choices ------------------------------------------------------------------------------

// A segmented control: one border around a group of choices.
export function seg(label, items, { cls = '' } = {}) {
  const kids = items.flat().filter(Boolean);
  return kids.length ? h(`div.seg${cls}`, { role: 'group', 'aria-label': label }, kids) : null;
}

// One choice in a segment: a link (href) or a button (onclick). on: picked. empty: would show
// nothing, so it is dimmed. title: the tooltip, which carries the name when the face is an icon.
export function segItem({ href = null, onclick = null, on = false, empty = false, title = null, cls = '' }, ...face) {
  const iconOnly = face.length === 1 && face[0] instanceof Element && face[0].matches('img, svg, i, .node-art, .test-dot');
  // An icon names itself on hover at once (kit.css), so it carries no slow title tooltip too.
  return h(`${href ? 'a' : 'button'}.seg-item${cls}${empty && !on ? '.is-empty' : ''}${iconOnly ? '.is-icon' : ''}`, {
    href, type: href ? null : 'button', onclick, title: iconOnly ? null : title, 'aria-label': iconOnly ? title : null,
    'aria-current': on ? 'true' : null, 'aria-pressed': href ? null : String(on),
  }, face);
}

// A filter segment built from a list: each option is { value, face, title, empty }.
// link(value) gives the href for picking it; picking the current one clears it.
export function choiceSeg(label, current, options, link, { cls = '' } = {}) {
  return seg(label, options.map((o) => segItem({
    href: link(toggled(current, o.value)), on: current === o.value, empty: o.empty, title: o.title ?? null, cls: o.cls ?? '',
  }, ...[o.face].flat())), { cls });
}

// ---- Characters ---------------------------------------------------------------------------

// A character is always the game's own icon, named in the tooltip.
export function charIcon(id, name, { size = 'md' } = {}) {
  const img = art(src.token(id), name ?? '', { cls: `char-icon is-${size}` });
  if (name) img.title = name;
  return img;
}

// "All" and a character icon each. ids: the characters to offer. link(value): the href.
// extra: more choices after the characters, as { value, glyph, name } (the Colorless pool).
export function charPicker({ ids, current, link, names, extra = [] }) {
  const options = [
    { value: '', face: 'All', title: 'Every character' },
    ...ids.map((id) => ({ value: id, face: charIcon(id, null), title: names.character(id) })),
    ...extra.map((e) => ({ value: e.value, face: e.glyph, title: e.name })),
  ];
  // "All" is the way back, so picking it twice stays on All.
  return seg('Character', options.map((o) => segItem({
    href: link(o.value ? toggled(current, o.value) : ''), on: current === o.value, title: o.title,
  }, o.face)), { cls: '.is-chars' });
}

// ---- The game's own marks ----------------------------------------------------------------

// A map node, drawn with the game's own icon: monster, elite, event, ancient, rest_site, shop,
// treasure, unknown_monster, a boss id (vantom_boss) or an Ancient's id (neow). A boss with no
// node of its own gets the boss mark. title: the name, for the tooltip.
export function nodeArt(name, title = null, { size = 'md' } = {}) {
  if (name === 'boss') return h(`span.node-art.is-boss.is-${size}`, { title }, icon('boss', size === 'sm' ? 13 : 16));
  const img = art(src.node(name), title ?? '', { cls: `node-art is-${size}`, fallback: () => h(`span.node-art.is-boss.is-${size}`, { title }, icon('boss', 14)) });
  if (title) img.title = title;
  return img;
}

// ---- Tools --------------------------------------------------------------------------------

// A search field. "/" focuses it on a wall.
export function searchBox(placeholder = 'Search') {
  const input = h('input.search-input', { type: 'search', placeholder, 'aria-label': placeholder, autocomplete: 'off', spellcheck: 'false' });
  return { el: h('label.field.search-box', null, icon('search', 15), input), input };
}

// A sort menu, no label: the option names say it.
export function sortMenu(options, current, onchange) {
  return h('select.select.sort-menu', { 'aria-label': 'Sort', onchange: (e) => onchange(e.target.value) },
    options.map((o) => h('option', { value: o.key, selected: o.key === current ? true : null }, o.label)));
}

// ---- Walls and tiles ----------------------------------------------------------------------

// A wall: a dense grid of tiles. size: card, relic, event, boss, elite or hall (spec §2.5).
export function wall(size, cls = '') {
  return h(`div.wall.is-${size}${cls}`);
}

// A tile: a picture, a short name and at most one number, always inside a wall(). find: a badge
// top-right for a thing in your discoveries, 'find' (a combo or lesson, ✦) or 'trap' (!).
// On a wall a tile is a link to the thing's own page (href) that opens its peek instead
// (onclick): a plain click opens the peek, and a click with a modifier key, or the middle
// button, goes to the page as a link does. expanded: whether its peek is open (aria-expanded).
// num: the tile's one number, as data the kit draws, never markup: { n, glyph, title }. n is a
// count, and 0 draws nothing. glyph is an icon from ui.js said before it (✓ 2); with none it
// reads as times (×12). title is the full sentence ("Taken 2 of 7 times offered"), in the
// tooltip. A wall gives one only when it is the count a player scans that wall for (Monsters
// gives none); the rest of the record, a second figure or an "x of y", is the peek's to say.
export function tile({ id = null, onclick = null, href = null, picture = null, name = null, num = null, cls = '', label = null, title = null, find = null, expanded = null }) {
  const peeks = href && onclick;
  const el = h(`${href ? 'a' : 'button'}.tile${cls}`, {
    href, type: href ? null : 'button', onclick: peeks ? null : onclick, 'data-id': id, 'aria-label': label, title,
    'aria-expanded': expanded === null ? null : String(expanded), 'aria-controls': expanded === null ? null : 'peek',
  },
  find ? h(`span.tile-find${find === 'trap' ? '.is-trap' : ''}`, { title: find === 'trap' ? 'In a trap you found' : 'In one of your finds' }, find === 'trap' ? '!' : '✦') : null,
  picture ? h('span.tile-art', null, picture) : null,
  name ? h('span.tile-name', null, name) : null,
  num?.n ? mark(num.glyph ?? null, num.glyph ? num.n : `×${num.n}`, num.title ?? null, { cls: '.tile-num' }) : null);
  if (peeks) {
    el.addEventListener('click', (e) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      onclick(e);
    });
  }
  return el;
}

// A heading over one group of a wall's tiles: "Common 48 · 12 had". glyph: a picture before the
// words (a rarity gem, a character icon); n: how many the group shows; sub: a quiet aside.
export function wallHeading({ label, glyph = null, n = null, sub = null }) {
  return h('div.wall-group', null,
    h('h2.wall-h', null, glyph, label),
    n !== null ? h('span.wall-h-n', null, n) : null,
    sub ? h('span.wall-h-sub', null, sub) : null);
}

// ---- The rail and the wall head --------------------------------------------------------------

// A wall's left rail: its search, then one labelled section per filter (railOf in facets.js),
// each option a link with an icon, a label and how many it would show. An option that would show
// nothing, and is off, is dimmed and is not a link; one that is on stays a link, to turn it off.
// sections: [{ key, label, look, options: [{ href, label, sub, ico, n, on, title, children }] }].
// look: 'chars' (a grid of character icons), 'coins' (a row of round coins, the count in the
// tooltip) or 'list'. foot: a line under the sections.
export function rail({ search = null, sections = [], foot = null, label = 'Filters' } = {}) {
  return h('aside.rail', { 'aria-label': label }, search, sections.map(railSection), foot ? h('div.rail-foot', null, foot) : null);
}

export function railSection(s) {
  const look = s.look === 'chars' ? '.is-chars' : s.look === 'coins' ? '.is-coins' : '';
  return h('section.rail-sec', { 'data-facet': s.key },
    h('h2.rail-h', null, s.label),
    h(`div.rail-opts${look}`, null, s.options.flatMap((o) => [railOption(o, s.look), ...(o.children ?? []).map((c) => railOption(c, s.look, true))])));
}

function railOption(o, look, child = false) {
  const coin = look === 'coins';
  const counted = o.n !== null && o.n !== undefined;
  const title = coin ? `${o.title ?? o.label}${counted ? `: ${o.n}` : ''}` : o.title ?? null;
  const face = [
    o.ico ? h('span.rail-ico', null, o.ico) : null,
    h('span.rail-name', null, o.label),
    o.sub ? h('span.rail-sub', null, o.sub) : null,
    !coin && counted ? h('span.rail-n', null, o.n) : null,
  ];
  const cls = child ? '.is-child' : '';
  if (o.n === 0 && !o.on) return h(`span.rail-opt.is-empty${cls}`, { 'aria-disabled': 'true', title }, face);
  return h(`a.rail-opt${cls}`, { href: o.href, 'aria-pressed': String(Boolean(o.on)), title }, face);
}

// A wall's head, one row: how many it shows, a chip for each filter that is on (✕ removes it),
// Clear all while any is on, and the sort menu. toggle: the phone's Filters button, first.
// chips: [{ href, name, title }]. note: quiet words after the chips; loading: the note is that the
// wall is still reading your runs. (.filter-chip, not .chip: that is the run page's card chip.)
export function wallHead({ n, noun, chips = [], clear = null, sort = null, toggle = null, note = null, loading = false }) {
  return h('div.wall-head', null,
    toggle,
    h('h1.wall-title', null, h('b.wall-n', null, n), ' ', h('span.wall-noun', null, noun)),
    h('div.chips', null,
      chips.map((c) => h('a.filter-chip', { href: c.href, title: c.title ?? null }, h('span.filter-chip-name', null, c.name), h('span.filter-chip-x', { 'aria-hidden': 'true' }, '✕'))),
      clear ? h('a.go.filter-clear', { href: clear }, 'Clear all') : null),
    note ? h(`span.${loading ? 'wall-loading' : 'wall-note'}`, null, note) : null,
    sort);
}

// ---- Records -----------------------------------------------------------------------------------

// Each character's record against something, as a bar: won in green, died in red, out of how
// many. rows: [{ glyph, name, href, won, died, n }]; a row with n 0 reads "—", dimmed.
export function recordBars(rows) {
  return h('div.rec-rows', null, rows.map((r) => {
    if (!r.n) return h('div.rec-row.is-none', null, r.glyph, h('span.rec-name', null, r.name), h('span.rec-bar'), h('b.rec-n', null, '—'));
    const share = (x) => `--w:${Math.round((x / r.n) * 100)}%`;
    return h(`${r.href ? 'a' : 'div'}.rec-row`, { href: r.href ?? null, title: r.title ?? null },
      r.glyph, h('span.rec-name', null, r.name),
      h('span.rec-bar', null, h('i.is-won', { style: share(r.won) }), h('i.is-died', { style: share(r.died) })),
      h('b.rec-n', null, `${r.won}/${r.n}`));
  }));
}

// How runs ended, one mark each, oldest first: won, lost at the Act 3 boss, lost before it
// (outcomes.js). runs: [{ outcome, title }] or outcome keys.
const OUTCOME_WORDS = { win: 'Won', boss: 'Lost at the Act 3 boss', early: 'Lost before the Act 3 boss' };
export function outcomeStrip(runs) {
  return h('span.outcomes', null, runs.map((r) => {
    const key = typeof r === 'string' ? r : r.outcome;
    return h(`i.o-${key}`, { title: (typeof r === 'string' ? null : r.title) ?? OUTCOME_WORDS[key] ?? null });
  }));
}

// How often you took it when it was offered: a tick, the times taken, and out of how many
// offers. One reading only (× means copies elsewhere, so it is not used here).
export function tally(took, refused, { tookWord = 'Took' } = {}) {
  const seen = took + refused;
  return h('span.tally', { title: `${tookWord} ${took} of ${seen} time${seen === 1 ? '' : 's'} offered` },
    h('b.is-took', null, icon('check', 12), took), refused ? h('span.tally-of', null, `/${seen}`) : null);
}

// Results as pips, oldest first: green won, red lost. results: booleans, or { win, href, title }.
export function pips(results, { max = 30 } = {}) {
  const list = results.map((r) => (typeof r === 'boolean' ? { win: r } : r));
  const shown = list.slice(-max);
  return h('span.pips', null,
    list.length > shown.length ? h('span.pips-more', null, `+${list.length - shown.length}`) : null,
    shown.map((r) => h(`${r.href ? 'a' : 'i'}.pip.is-${r.win ? 'win' : 'loss'}`, { href: r.href ?? null, title: r.title ?? null })));
}

// Runs split two ways (taken against skipped, say): each row an icon and its runs as pips. The pips
// are the record, so the counts are only in the row's tooltip.
export function record(rows) {
  return h('div.record', null, rows.filter((r) => r && r.results.length).map((r) => {
    const wins = r.results.filter((x) => (typeof x === 'boolean' ? x : x.win)).length;
    const counts = `${wins} won, ${r.results.length - wins} lost`;
    return h(`div.record-row${r.cls ?? ''}`, { title: r.title ? `${r.title}: ${counts}` : counts },
      h('span.record-label', null, typeof r.glyph === 'string' ? icon(r.glyph, 14) : r.glyph, r.label),
      pips(r.results));
  }));
}

// A long list cut to its first few: list (the element that holds the rows) gets the first n rows,
// and a quiet "Show all 129" under it adds the rest in place, then goes. Returns what to put on the
// page: the list, or the list and its button.
export function firstFew(list, rows, n = 6) {
  list.append(...rows.slice(0, n));
  if (rows.length <= n) return list;
  const more = h('button.go', { type: 'button', onclick: () => { list.append(...rows.slice(n)); more.remove(); } }, `Show all ${rows.length}`);
  return [list, more];
}

// ---- Numbers ------------------------------------------------------------------------------

// A small icon and its value, in a line of marks: the name is in the tooltip. glyph: an icon
// name from ui.js or an element (a character icon).
export function mark(glyph, value, title = null, { cls = '' } = {}) {
  return h(`span.mark-tag${cls}`, { title }, typeof glyph === 'string' ? icon(glyph, 13) : glyph, value);
}

// A chance, as a small pie filled to it and its %: how likely the game offers an option or a
// result comes. title: the full sentence, in the tooltip.
export function chance(p, { title = null } = {}) {
  const n = Math.round(p * 100);
  return h('span.chance', { title, style: `--chance:${n}` }, h('i', { 'aria-hidden': 'true' }), `${n < 1 && p > 0 ? '<1' : n}%`);
}

// A big number over a small label. tone: good, bad or gold. title: the full sentence.
export function stat(value, label, { tone = '', title = null } = {}) {
  return h(`div.stat${tone ? `.is-${tone}` : ''}`, { title }, h('b', null, value), label ? h('span', null, label) : null);
}

export function stats(items) {
  return h('div.stats', null, items.filter(Boolean).map((s) => stat(s.value, s.label, s)));
}
