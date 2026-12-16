// The Cards and Relics walls, #cards and #relics: every card and relic in the game, in the game's
// order, filtered from the left rail the way the game's own library is (whose, type, cost,
// rarity), plus what each does for a deck (Does) and how it went for you (You). Tapping one opens
// its peek: the card beside its upgrade (or the relic and what it does), what it does, how often
// you took it, and its full page (view-card.js). The two walls share this file; view-relics.js
// is the Relics wall's door. The frame is view-wall.js, the filters facets.js.
import { art, src } from './art.js';
import { allItems, isMet, itemOdds, itemSorts } from './collection-stats.js';
import { inKindOrder, notesWith } from './discoveries.js';
import { COLORLESS, cardFacets, relicFacets } from './facets.js';
import { testChip } from './foe-details.js';
import { charIcon, tile } from './kit.js';
import { GAME_ORDER, cardOrder, groupLevel, poolFirst, relicOrder, sortWall } from './order.js';
import { cardView, cardWithUpgrade } from './pieces.js';
import { cardHref, needHref, noteHref, relicHref } from './routes.js';
import { rolesOf } from './build.js';
import { h, icon, percent, plural, richText } from './ui.js';
import { groupedWall, wallView, youSwatch } from './view-wall.js';
import { namer } from './view-shared.js';
import { mineThenRest, poolLevel, rarityLevel } from './wall-levels.js';

// The peek shows both sides at once, so the upgraded side loads with the card, not a beat later.
function eager(el) {
  el.querySelectorAll('img').forEach((img) => { img.loading = 'eager'; });
  return el;
}

// The game shows a card's type by the shape of its art window.
const TYPE_ICONS = { Attack: 'attack', Skill: 'skill', Power: 'power' };

// What the rail draws beside each option (spec §2.3): a character's icon, a type's shape, a
// rarity's gem, a need's coloured dot, a swatch for how it went for you.
export function itemIco(key, value) {
  if (key === 'char') return value === COLORLESS ? h('i.colorless-dot') : charIcon(value, null, { size: 'sm' });
  if (key === 'type') return TYPE_ICONS[value] ? icon(TYPE_ICONS[value], 16) : null;
  if (key === 'rarity') return h(`i.rarity-gem.is-${value.toLowerCase()}`);
  if (key === 'does') return h(`span.test-dot.t-${value}`);
  if (key === 'you') return youSwatch(value);
  return null;
}

// Your discoveries that hold a card or relic, combos first: the tile's badge and the peek's link.
function findsOf(notes) {
  const cache = new Map();
  return (id) => {
    if (!cache.has(id)) cache.set(id, inKindOrder(notesWith(notes, id)));
    return cache.get(id);
  };
}
const findMark = (list) => (!list.length ? null : list[0].kind === 'trap' ? 'trap' : 'find');

export function itemWall(store, params, kind) {
  const { index, catalog } = store;
  const names = namer(catalog);
  const notes = store.notebook?.notes ?? [];
  const table = kind === 'card' ? catalog.cards : catalog.relics;
  const metaOf = (e) => table?.[e.id] ?? {};
  const nameOf = (id) => (kind === 'card' ? names.card(id) : names.relic(id));
  // Every one the game has: those you met with your numbers, the rest with none.
  const entries = allItems(index.runs, catalog, kind);
  const facets = kind === 'card' ? cardFacets(catalog, { notes }) : relicFacets(catalog, { notes });
  const finds = findsOf(notes);
  const hrefOf = kind === 'card' ? cardHref : relicHref;
  const had = (e) => (e.inDecks ?? 0) > 0;

  // A picked character's own come first, then what every character can get.
  const ownerOf = (picks) => (picks.char[0] && picks.char[0] !== COLORLESS ? picks.char[0] : '');
  const library = kind === 'card' ? cardOrder(catalog) : relicOrder(catalog);
  const gameOrder = (picks) => {
    const own = ownerOf(picks).toLowerCase();
    return own ? poolFirst(own, (e) => metaOf(e).pool, library) : library;
  };
  const sortsFor = (picks) => itemSorts(kind, picks.does, catalog);

  // In the game's order the wall is cut at the broadest level the filters leave split: cards by
  // whose then rarity, relics by rarity then whose; a picked character's own first (mineThenRest).
  const byPool = poolLevel(metaOf, names);
  const byRarity = rarityLevel(metaOf);
  const levelsFor = (picks) => {
    const levels = kind === 'card' ? [byPool, byRarity] : [byRarity, byPool];
    const own = ownerOf(picks).toLowerCase();
    if (own) levels.unshift(kind === 'card' ? mineThenRest(own, metaOf, byRarity, byPool) : mineThenRest(own, metaOf, byPool, byRarity));
    // A relic group's heading says how many of them you have had.
    return kind === 'card' ? levels : levels.map((l) => ({ ...l, head: (k, e) => {
      const head = l.head(k, e);
      return head && { ...head, sub: (group) => `${group.filter(had).length} had` };
    } }));
  };

  function itemTile(e, onclick) {
    const name = nameOf(e.id);
    const common = { id: e.id, href: hrefOf(e.id), onclick, expanded: false, find: findMark(finds(e.id)) };
    if (kind === 'card') {
      return tile({
        ...common,
        cls: `.is-card${isMet(e) ? '' : '.is-dim'}`,
        picture: cardView({ id: e.id }, catalog, { size: 'deck' }),
        name,
        num: { n: e.took, glyph: 'check', title: `Taken ${e.took} of ${plural(e.seen, 'time')} offered` },
      });
    }
    return tile({
      ...common,
      cls: `.is-relic${had(e) ? '' : '.is-dim'}`,
      label: name,
      title: name,
      picture: art(src.relic(e.id), '', { cls: 'relic-art' }),
      num: { n: e.inDecks, title: `Held in ${plural(e.inDecks, 'run')}` },
    });
  }

  // Whose it is, as the kicker says it: a character, Colorless, an event's, or any character's.
  const whose = (meta) => {
    const pool = String(meta.pool ?? '');
    if (store.catalog.characters?.[pool.toUpperCase()]) return names.character(pool.toUpperCase());
    if (pool === 'colorless') return 'Colorless';
    if (pool === 'event') return 'Event';
    if (pool === 'shared') return 'Any character';
    return null;
  };

  function itemPeek(e, picks) {
    const meta = metaOf(e);
    const odds = itemOdds(e.id, index.runs, kind);
    const char = ownerOf(picks);
    const tags = rolesOf(kind, e.id, catalog);
    const note = finds(e.id)[0] ?? null;
    // A starting card or relic is in every run of its character: no offers, and no odds to tell.
    // The kicker says it starts the run ("Ironclad · Basic Attack"), so no line says it again.
    const starter = /^(basic|starter)$/i.test(meta.rarity ?? '');
    const numbers = starter
      ? null
      : kind === 'card'
        ? h('p.peek-line', null, e.seen ? [h('b', null, `Taken ${e.took} of ${e.seen}`), ` ${e.seen === 1 ? 'time' : 'times'} offered`] : 'Never offered to you')
        : h('p.peek-line', null, had(e) ? [h('b', null, `Had in ${plural(e.inDecks, 'run')}`), ` · won ${e.winsWith ?? 0}`] : 'Never had');
    return {
      name: nameOf(e.id),
      kicker: kind === 'card'
        ? [whose(meta), [meta.rarity, meta.type].filter(Boolean).join(' ')].filter(Boolean).join(' · ')
        : [`${meta.rarity ?? ''} relic`.trim(), whose(meta)].filter(Boolean).join(' · '),
      body: [
        kind === 'card'
          ? h('div.peek-art', null, eager(cardWithUpgrade({ id: e.id }, catalog, { size: 'deck' })))
          : h('div.peek-art.is-relic', null, art(src.relic(e.id), '', { cls: 'relic-art' }), meta.desc ? h('p.peek-desc', null, richText(meta.desc)) : null),
        tags.length ? h('div.peek-tags', null, h('span.peek-label', null, kind === 'card' ? 'Does' : 'Answers'),
          tags.map((key) => testChip(key, { size: 'sm', href: needHref(key, char, kind) }))) : null,
        numbers,
        odds.enough && !starter ? h('p.peek-odds', null, h('b', null, `Won ${percent(odds.winRate)}`), ' of runs with it · all runs ', percent(odds.base.winRate)) : null,
        note ? h(`a.peek-find${note.kind === 'trap' ? '.is-trap' : ''}`, { href: noteHref(note.id) }, h('span.peek-find-mark', { 'aria-hidden': 'true' }, note.kind === 'trap' ? '!' : '✦'),
          `In a ${note.kind === 'trap' ? 'trap' : 'find'}: `, h('b', null, note.title)) : null,
      ],
      href: hrefOf(e.id),
    };
  }

  const plural2 = kind === 'card' ? ['card', 'cards'] : ['relic', 'relics'];
  return wallView(store, params, `${kind}s`, {
    title: kind === 'card' ? 'Cards' : 'Relics',
    noun: (n) => (n === 1 ? plural2[0] : plural2[1]),
    searchLabel: kind === 'card' ? 'Find a card' : 'Find a relic',
    facets,
    entries,
    matches: (e, q) => [nameOf(e.id), metaOf(e).desc ?? ''].some((t) => t.toLowerCase().includes(q)),
    sorts: sortsFor,
    order: (list, sortKey, picks) => {
      const sort = sortsFor(picks).find((s) => s.key === sortKey);
      return sortWall(list, { by: sort?.by ?? null }, gameOrder(picks));
    },
    layout: (list, { sortKey, picks, tileOf }) => groupedWall(list, {
      size: kind,
      level: sortKey === GAME_ORDER.key ? groupLevel(list, levelsFor(picks)) : null,
      tileOf,
    }),
    tile: itemTile,
    peek: itemPeek,
    ico: itemIco,
    empty: 'Nothing here yet. The catalog is empty.',
  });
}

export const renderCards = (store, params) => itemWall(store, params, 'card');
