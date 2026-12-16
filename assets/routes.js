// Every page's address in one place: the sections in the top bar, how an address reads, the links
// to each page, and where an old address goes now. Addresses are plain hash names,
// #<page>[-<id>][--<key>-<value>]…, such as #cards--char-IRONCLAD--does-sd or
// #monster-AEONGLASS_BOSS--char-DEFECT, so any page can be bookmarked or shared and the site works
// from any host or sub-path. A filter with several options on joins them with commas
// (#cards--type-Attack,Skill). Pure: the router (app.js) reads the address with parseHash and sends
// an old one on with legacyRedirect, and every page builds its links with the hrefs below, never by
// hand. The table of pages and old addresses is design/rebuild-spec.md §1.
import { CHARACTERS, ZONE_ACT } from './order.js';

// ---- The sections --------------------------------------------------------------------------

// The top bar, in order. Runs has two tabs, History (#runs) and Stats (#stats).
export const SECTIONS = [
  { key: 'runs', label: 'Runs', href: '#runs' },
  { key: 'cards', label: 'Cards', href: '#cards' },
  { key: 'monsters', label: 'Monsters', href: '#monsters' },
  { key: 'relics', label: 'Relics', href: '#relics' },
  { key: 'events', label: 'Events', href: '#events' },
  { key: 'characters', label: 'Characters', href: '#characters' },
  { key: 'discoveries', label: 'Discoveries', href: '#discoveries' },
];

// Pages of many things, and the section each sits in (null: none, the design page).
export const LISTS = {
  runs: 'runs', stats: 'runs', cards: 'cards', monsters: 'monsters', relics: 'relics', events: 'events',
  characters: 'characters', discoveries: 'discoveries', system: null,
};
// Pages about one thing, #<page>-<id>, and the section each sits in. Coming back from one of these
// to a list restores the list's scroll (app.js).
export const DETAILS = { run: 'runs', card: 'cards', relic: 'relics', monster: 'monsters', event: 'events', character: 'characters' };
// The walls: a left rail of filters, and a tile opens a peek (--open-<id>).
export const WALLS = ['cards', 'relics', 'monsters', 'events'];

// The section the top bar marks for a page, or null.
export const sectionOf = (page) => DETAILS[page] ?? LISTS[page] ?? null;
export const isPage = (page) => page in LISTS || page in DETAILS;

// ---- Reading an address ----------------------------------------------------------------------

const DETAIL = new RegExp(`^(${Object.keys(DETAILS).join('|')})-([A-Za-z0-9_]+)$`);

// { page, id, params }: page is the name before the first "--" (a detail page's name without its
// id), id is a detail page's id, params are the --key-value pairs in order (a value may hold
// dashes and commas of its own). A param with no value is a switch (--review) and reads 'on'. A
// run's id is its number. An empty address is Runs. A name no page has comes back as it is, for
// legacyRedirect.
export function parseHash(hash) {
  const [head, ...pairs] = String(hash ?? '').replace(/^#/, '').split('--');
  const params = new URLSearchParams();
  for (const pair of pairs) {
    const split = pair.indexOf('-');
    if (split > 0) params.set(pair.slice(0, split), pair.slice(split + 1));
    else if (pair && split < 0) params.set(pair, 'on');
  }
  const detail = head.match(DETAIL);
  if (detail && (detail[1] !== 'run' || /^\d+$/.test(detail[2]))) return { page: detail[1], id: detail[2], params };
  return { page: head || 'runs', id: null, params };
}

// ---- Writing one -----------------------------------------------------------------------------

// A page's address: its name, a detail page's id, then the params in the order given. params: an
// object, a URLSearchParams or a list of [key, value] pairs; a value left empty (null, undefined,
// '', false or an empty list) is left out, a list is joined with commas, and true (or 'on', as
// parseHash reads a switch) writes a switch with no value (--review).
export function href(page, id = null, params = {}) {
  const entries = Array.isArray(params) ? params : params instanceof URLSearchParams ? [...params] : Object.entries(params ?? {});
  const pairs = entries
    .map(([k, v]) => [k, Array.isArray(v) ? v.join(',') : v])
    .filter(([, v]) => v !== null && v !== undefined && v !== '' && v !== false)
    .map(([k, v]) => (v === true || v === 'on' ? `--${k}` : `--${k}-${v}`));
  return `#${page}${id !== null && id !== undefined && id !== '' ? `-${id}` : ''}${pairs.join('')}`;
}

export const runHref = (id) => href('run', id);
export const cardHref = (id) => href('card', id);
export const relicHref = (id) => href('relic', id);
export const eventHref = (id) => href('event', id);
// A character's page; review: in review mode, with Keep and Drop on its drafts.
export const characterHref = (character, { review = false } = {}) => href('character', character, { review });
// A monster page's tabs: Moves, then Tests and Counters for a boss or elite, or Traits for a
// hallway fight. The page opens on Moves, or on Counters when the address names a character.
export const MONSTER_TABS = ['moves', 'tests', 'counters', 'traits'];
// The names a monster page's tabs had before.
const OLD_MONSTER_TABS = { plan: 'counters' };
// A monster's page; char picks whose plan Counters shows (and opens that tab), review is review
// mode, tab one of MONSTER_TABS.
export const monsterHref = (id, { char = '', review = false, tab = '' } = {}) => href('monster', id, { char, review, tab });
// A page of many things (a wall, Runs, Discoveries), with its params.
export const wallHref = (page, params) => href(page, null, params);
// A discovery, open in place on Discoveries.
export const noteHref = (id) => wallHref('discoveries', { open: id });
// A need: what gives it, on the Cards or Relics wall (kind 'card' or 'relic': the Does filter), or
// its group on Discoveries, where your finds and the usual answers for it are.
export function needHref(need, char = '', kind = '') {
  if (kind === 'card') return wallHref('cards', { does: need, char });
  if (kind === 'relic') return wallHref('relics', { does: need, char });
  return wallHref('discoveries', { need, char });
}
// The bosses and elites that test a deck for something (a need or a twist), on Monsters.
export const testHref = (test, char = '') => wallHref('monsters', { test, char });

// ---- Old addresses ---------------------------------------------------------------------------

// The params, renamed and narrowed to the ones a page still reads, in their old order. A rename to
// a name already there keeps the later value.
function kept(params, keep, rename = {}) {
  const out = [];
  for (const [k, v] of params) {
    const key = rename[k] ?? k;
    if (!keep.includes(key)) continue;
    const at = out.findIndex(([x]) => x === key);
    if (at >= 0) out[at] = [key, v];
    else out.push([key, v]);
  }
  return out;
}

// What each old Collection tab carried that its wall still reads (rail filters, sort, open tile).
const OLD_TABS = {
  cards: { page: 'cards', keep: ['char', 'type', 'cost', 'does', 'rarity', 'sort', 'open'], rename: { role: 'does' } },
  relics: { page: 'relics', keep: ['char', 'rarity', 'does', 'sort', 'open'], rename: { role: 'does' } },
  foes: { page: 'monsters', keep: ['char', 'act', 'zone', 'fight', 'test', 'sort', 'open'], rename: { foe: 'open' } },
  events: { page: 'events', keep: ['act', 'kind', 'sort', 'open'] },
};
OLD_TABS.bosses = OLD_TABS.foes;

// Monsters: a kind is a fight now (the easy and hard pools, and the old "monster", are Hallway),
// and Climb order is the default, so it is left out. A zone is its act, unless it is one of an
// act's variants (Act 1's), which sit under their act.
const FIGHT_OF = { easy: 'hall', hard: 'hall', monster: 'hall', elite: 'elite', boss: 'boss', event: 'event' };
const isVariant = (zone) => Object.values(ZONE_ACT).filter((a) => a === ZONE_ACT[zone]).length > 1;
const oldFoes = (params) => [...params]
  .filter(([k, v]) => !(k === 'sort' && v === 'climb'))
  .flatMap(([k, v]) => {
    if (k === 'kind' && FIGHT_OF[v]) return [['fight', FIGHT_OF[v]]];
    if (k !== 'zone' || !ZONE_ACT[v]) return [[k, v]];
    const act = params.has('act') ? [] : [['act', String(ZONE_ACT[v])]];
    return isVariant(v) ? [...act, [k, v]] : act;
  });

// Events: a zone is its act now (an act asked for as well wins).
const oldEvents = (params) => [...params]
  .map(([k, v]) => (k === 'zone' && ZONE_ACT[v] && !params.has('act') ? ['act', String(ZONE_ACT[v])] : [k, v]));

// The Needs tab: #collection--tab-needs--need-sd--char-IRONCLAD--kind-relic--open-relic-ANCHOR.
// Its cards or relics went to the Does filter on their wall (the open one with them); the tab
// itself, and its potions, to the need's group on Discoveries, where potions live now.
const NEEDS = ['fd', 'fb', 'sd', 'sb', 'mo'];
function fromNeeds(params) {
  const need = NEEDS.includes(params.get('need')) ? params.get('need') : '';
  const char = CHARACTERS.includes(params.get('char')) ? params.get('char') : '';
  const kind = params.get('kind');
  const [, openKind, openId] = String(params.get('open') ?? '').match(/^(card|relic|potion)-(.+)$/) ?? [];
  const open = openKind === kind ? openId : '';
  if (kind === 'card' || kind === 'relic') return wallHref(`${kind}s`, { does: need, char, open });
  return wallHref('discoveries', { need, char });
}

// Where an old address goes now, or null when it is current (or empty: Runs, as it is). Collection's
// tabs became sections (an open panel, --open-X, becomes the same tile's peek); the Needs tab became
// the Does filter and Discoveries; a monster page's Your fights tab and panels, and a card's or
// relic's tabs, are gone (the monster's old Game plan tab, --tab-plan, is Counters now);
// #overview and #insights were History's old names. Any other name goes to Runs.
export function legacyRedirect(hash) {
  const { page, id, params } = parseHash(hash);
  if (page === 'overview' || page === 'insights') return wallHref('runs', kept(params, ['char', 'result', 'page']));
  if (page === 'needs') return fromNeeds(params);
  if (page === 'collection') {
    const tab = params.get('tab') ?? 'cards';
    if (tab === 'needs') return fromNeeds(params);
    const old = OLD_TABS[tab] ?? OLD_TABS.cards;
    const read = old.page === 'monsters' ? oldFoes(params) : old.page === 'events' ? oldEvents(params) : params;
    return wallHref(old.page, kept(read, old.keep, old.rename));
  }
  if (page === 'monster' && [...params].some(([k, v]) => k !== 'char' && k !== 'review' && !(k === 'tab' && MONSTER_TABS.includes(v)))) {
    const asked = params.get('tab');
    const tab = MONSTER_TABS.includes(asked) ? asked : OLD_MONSTER_TABS[asked] ?? '';
    return monsterHref(id, { char: params.get('char') ?? '', review: params.has('review'), tab });
  }
  if ((page === 'card' || page === 'relic' || page === 'event') && [...params].length) return href(page, id);
  if ((page === 'cards' || page === 'relics') && params.has('role')) return wallHref(page, kept(params, OLD_TABS[page].keep, OLD_TABS[page].rename));
  if (!isPage(page)) return '#runs';
  return null;
}
