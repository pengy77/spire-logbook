// The game's own order: how the game lines things up, basic first. Characters in the order the
// game unlocks them, cards from Basic to Rare, relics from Starter to Ancient, and fights the
// way the climb meets them (Act 1 to 3, easy pool, hard pool, elite, boss). Every wall's
// default order, every character list and every kind filter takes its order from here, so they
// all agree. Pure data and comparators: no DOM.

// ---- The lists ---------------------------------------------------------------------------

// The order the game unlocks them: Ironclad and Silent, then Regent, Necrobinder, Defect, Fool.
export const CHARACTERS = ['IRONCLAD', 'SILENT', 'REGENT', 'NECROBINDER', 'DEFECT', 'FOOL'];

// Acts as the climb meets them. Act 1 comes in two variants.
export const ZONES = ['OVERGROWTH', 'UNDERDOCKS', 'HIVE', 'GLORY'];
export const ZONE_ACT = { OVERGROWTH: 1, UNDERDOCKS: 1, HIVE: 2, GLORY: 3 };

// Fights within an act: the easy pool's first hallway fights, the hard pool after them, elites,
// then the boss. Fights from "?" rooms belong to no act and come last.
export const FIGHT_KINDS = ['easy', 'hard', 'elite', 'boss', 'event'];

// Card pools: each character's own, then colorless, then the cards no reward offers.
export const CARD_POOLS = [...CHARACTERS.map((c) => c.toLowerCase()), 'colorless', 'event', 'quest', 'status', 'curse'];
export const CARD_RARITIES = ['Basic', 'Common', 'Uncommon', 'Rare', 'Ancient', 'Event', 'Quest', 'Status', 'Curse'];
export const CARD_TYPES = ['Attack', 'Skill', 'Power', 'Status', 'Curse', 'Quest'];

// Relics: Starter to Ancient. Within a rarity, the shared ones, then each character's own.
export const RELIC_RARITIES = ['Starter', 'Common', 'Uncommon', 'Rare', 'Shop', 'Event', 'Ancient'];
export const RELIC_POOLS = ['shared', ...CHARACTERS.map((c) => c.toLowerCase())];

export const POTION_RARITIES = ['Common', 'Uncommon', 'Rare', 'Event', 'Token'];

// What a character can be offered: its own pool, then the pools every character draws from
// (shops, events and Ancients). kind: 'cards' or 'relics'. Curses, statuses and the like are
// never a pick, so they stay out.
export const EVERYONE_POOLS = { cards: ['colorless', 'event'], relics: ['shared'] };
export function poolsFor(kind, character) {
  return [character.toLowerCase(), ...(EVERYONE_POOLS[kind] ?? [])];
}

// ---- Comparing ---------------------------------------------------------------------------

// Where a value sits in a list; anything the list doesn't know goes last.
export function ranker(list) {
  const at = new Map(list.map((v, i) => [v, i]));
  return (v) => at.get(v) ?? list.length;
}

// One comparator from several: the first that tells two apart decides.
export function chain(...cmps) {
  return (a, b) => {
    for (const cmp of cmps) {
      const d = cmp(a, b);
      if (d) return d;
    }
    return 0;
  };
}

// Ascending by a key: numbers by size, text alphabetically.
export function asc(key) {
  return (a, b) => {
    const x = key(a);
    const y = key(b);
    return typeof x === 'string' || typeof y === 'string' ? String(x ?? '').localeCompare(String(y ?? '')) : (x ?? 0) - (y ?? 0);
  };
}

const characterRank = ranker(CHARACTERS);
const zoneRank = ranker(ZONES);
const fightRank = ranker(FIGHT_KINDS);
const cardPoolRank = ranker(CARD_POOLS);
const cardRarityRank = ranker(CARD_RARITIES);
const cardTypeRank = ranker(CARD_TYPES);
const relicRarityRank = ranker(RELIC_RARITIES);
const relicPoolRank = ranker(RELIC_POOLS);
const potionRarityRank = ranker(POTION_RARITIES);
// 0, 1, 2, 3 and up, then X, then cards you can't play.
const costRank = (cost) => (cost === 'X' ? 90 : Number.isFinite(cost) && cost >= 0 ? cost : 99);

// Character ids in the game's order.
export const byCharacter = asc(characterRank);

// The id of a thing: the thing itself, or its id.
const idOf = (x) => (typeof x === 'string' ? x : x?.id);

// Cards: whose, then Basic to Rare, then Attack, Skill, Power, then cost, then name. Takes ids
// or anything with an id. pools: false leaves out whose, for a deck, where every card is yours.
export function cardOrder(catalog, id = idOf, { pools = true } = {}) {
  const meta = (x) => catalog?.cards?.[id(x)] ?? {};
  return chain(
    pools ? asc((x) => cardPoolRank(meta(x).pool)) : () => 0,
    asc((x) => cardRarityRank(meta(x).rarity)),
    asc((x) => cardTypeRank(meta(x).type)),
    asc((x) => costRank(meta(x).cost)),
    asc((x) => meta(x).name ?? id(x)),
  );
}

// Relics: Starter to Ancient, shared before each character's own, then name.
export function relicOrder(catalog, id = idOf) {
  const meta = (x) => catalog?.relics?.[id(x)] ?? {};
  return chain(
    asc((x) => relicRarityRank(meta(x).rarity)),
    asc((x) => relicPoolRank(meta(x).pool)),
    asc((x) => meta(x).name ?? id(x)),
  );
}

// One pool before the rest, then the given order: a picked character's own cards or relics
// first. pool(x) gives a thing's pool.
export function poolFirst(own, pool, then) {
  return chain(asc((x) => (pool(x) === own ? 0 : 1)), then);
}

export function potionOrder(catalog, id = idOf) {
  const meta = (x) => catalog?.potions?.[id(x)] ?? {};
  return chain(asc((x) => potionRarityRank(meta(x).rarity)), asc((x) => meta(x).name ?? id(x)));
}

// Fights as the climb meets them: by zone, then easy, hard, elite, boss, then name. Fights from
// "?" rooms (no zone) come last. Takes anything with zone, kind and name.
export const fightOrder = chain(
  asc((f) => zoneRank(f.zone)),
  asc((f) => fightRank(f.kind)),
  asc((f) => String(f.name ?? f.id ?? '')),
);

// Events as the climb meets them: Act 1 (both variants), then each variant, then Acts 2 and 3,
// then the events of any act; within each, the Ancient first, then by name. place(entry) gives
// { act, zones, ancient } (events.js, eventPlace).
export function eventOrder(place, nameOf) {
  return chain(
    asc((e) => placeRank(place(e))),
    asc((e) => (place(e).ancient ? 0 : 1)),
    asc((e) => nameOf(e)),
  );
}

// Where an event's place sits along the climb: an act shared by its variants before each variant.
export function placeRank({ act, zones = [] }) {
  if (!act) return 100;
  return act * 10 + (zones.length === 1 ? 1 + zoneRank(zones[0]) : 0);
}

// ---- Sorting a wall ------------------------------------------------------------------------

// A wall's sort options: the game's order first (by: null), then the ones by your numbers
// (by(entry) gives a number, biggest first). Ties keep the game's order.
export const GAME_ORDER = { key: 'game', label: 'Game order', by: null };

export function sortWall(list, sort, gameCmp) {
  const by = sort?.by;
  return [...list].sort(by ? (a, b) => by(b) - by(a) || gameCmp(a, b) : gameCmp);
}

// The broadest level of the game's order that still splits what is shown, for the wall's group
// headings: with every character shown the cards split by character, and with one character
// picked they split by rarity. levels: [{ key(entry), ... }], broadest first. null when nothing
// splits.
export function groupLevel(list, levels) {
  return levels.find((level) => new Set(list.map(level.key)).size > 1) ?? null;
}
