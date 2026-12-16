// What gives a deck one of the five things it needs (Damage, Block, Scaling damage, Scaling
// block, Draw & energy, the run page's Build ratings): every card, relic and potion a character can
// be offered that adds to it, in the game's order, and how strongly each gives it (strength, the
// Cards and Relics walls' "Strongest for" sort). Pure data: no DOM.
import { AXES, cardWorth, relicWorth, rolesOf } from './build.js';
import { CHARACTERS, asc, cardOrder, chain, poolFirst, poolsFor, potionOrder, relicOrder } from './order.js';
import { countable } from './stats.js';

export const NEED_KEYS = AXES.map((a) => a.key);
export const needOf = (key) => AXES.find((a) => a.key === key) ?? null;

// A need's address is routes.js needHref: its cards or relics on their wall, or its group on
// Discoveries.

// Never offered, so never an option: starter cards and relics, and potions only cards make.
const NEVER = {
  card: new Set(['Basic', 'Status', 'Curse', 'Quest']),
  relic: new Set(['Starter', 'None']),
  potion: new Set(['Token']),
};
// The fake merchant's counterfeits ("Anchor???"): an event's joke copies, never what you look for.
const COUNTERFEIT = /^FAKE_/;
// Found only in an event or at an Ancient: still options, but not something to look out for.
const CHANCE = new Set(['Event', 'Ancient']);

// The pools a character draws from. Potions: their own and the shared ones, plus event potions.
function poolsOf(kind, character) {
  if (kind === 'potion') return [character.toLowerCase(), 'shared', 'event'];
  return poolsFor(kind === 'card' ? 'cards' : 'relics', character);
}
const ALL_POOLS = {
  card: [...CHARACTERS.map((c) => c.toLowerCase()), 'colorless', 'event'],
  relic: [...CHARACTERS.map((c) => c.toLowerCase()), 'shared'],
  potion: [...CHARACTERS.map((c) => c.toLowerCase()), 'shared', 'event'],
};

const GIRYA_LIFTED = { str: 2 };

// How much one copy adds to the need, as a run's Build tab counts it (build.js): a rough number for
// ranking, upgraded if that is more. Potions have no number, only whether they help.
export function strength(kind, id, need, catalog) {
  if (kind === 'card') {
    const r = catalog.cards?.[id]?.roles;
    return Math.max(cardWorth(need, r?.b), cardWorth(need, r?.u));
  }
  // Girya's Strength comes from Lifts at rest sites (up to 3), so its roles hold none: it is
  // ranked as if lifted twice.
  if (kind === 'relic') return relicWorth(need, id === 'GIRYA' ? GIRYA_LIFTED : catalog.relics?.[id]?.roles);
  return 0;
}

const TABLE = { card: 'cards', relic: 'relics', potion: 'potions' };
const helps = (kind, id, need, catalog) => (kind === 'potion'
  ? (catalog.potions?.[id]?.axes ?? []).includes(need)
  : rolesOf(kind, id, catalog).includes(need));

// Every card, relic and potion that adds to a need, for one character ('' for everyone's),
// each list in the game's order with the character's own first. Each entry is
// { kind, id, key, pool, rarity, strength, chance }: key is unique across kinds ("card-BURY"),
// chance marks what only an event or an Ancient gives.
export function needOptions(catalog, need, character = '') {
  const out = {};
  for (const kind of ['card', 'relic', 'potion']) {
    const table = catalog[TABLE[kind]] ?? {};
    const pools = character ? poolsOf(kind, character) : ALL_POOLS[kind];
    const list = Object.entries(table)
      .filter(([id, m]) => pools.includes(m.pool ?? (kind === 'potion' ? 'shared' : null))
        && !NEVER[kind].has(m.rarity) && !COUNTERFEIT.test(id) && helps(kind, id, need, catalog))
      .map(([id, m]) => ({
        kind, id, key: `${kind}-${id}`, pool: m.pool ?? 'shared', rarity: m.rarity ?? null,
        strength: Math.round(strength(kind, id, need, catalog) * 10) / 10,
        chance: CHANCE.has(m.rarity) || m.pool === 'event',
      }));
    const library = kind === 'card' ? cardOrder(catalog) : kind === 'relic' ? relicOrder(catalog) : potionOrder(catalog);
    // A character's own first, then each other pool in the order poolsOf gives, so each is one group.
    const pooled = character ? chain(asc((e) => pools.indexOf(e.pool)), library) : library;
    list.sort(character ? poolFirst(character.toLowerCase(), (e) => e.pool, pooled) : library);
    out[kind] = list;
  }
  return out;
}

// The strongest few to look out for on a reward screen or in a shop: cards and relics a normal
// climb offers (no event or Ancient finds), biggest first, leaving out what you already have.
// have: ids already in the deck or held.
export function lookFor(catalog, need, character, { have = new Set(), max = 6 } = {}) {
  const { card, relic } = needOptions(catalog, need, character);
  return [...card, ...relic]
    .filter((e) => !e.chance && !have.has(e.id) && e.strength > 0)
    .sort((a, b) => b.strength - a.strength)
    .slice(0, max);
}

// How many of your losses were short on each need: the deck the run died with, weak on it in the
// way that fight punishes (the run's "Short on", up to two needs, worked out by the sync). For
// one character, or every one with ''. Abandoned runs didn't die, so they don't count. Returns
// { losses, counts: { fd, fb, sd, sb, mo } }.
export function lackCounts(runs, character = '') {
  const losses = countable(runs).filter((r) => !r.win && !r.abandoned && Array.isArray(r.lacking) && (!character || r.character === character));
  return { losses: losses.length, counts: Object.fromEntries(NEED_KEYS.map((key) => [key, losses.filter((r) => r.lacking.includes(key)).length])) };
}

// The cards and relics in your own standard answer to a need (foes.json "answers", your calls
// only), so the wall can star them.
export function answerIds(guide, character, need) {
  const ids = new Set();
  for (const entry of guide?.answers?.[character]?.[need] ?? []) {
    if (entry.from !== 'you') continue;
    for (const item of [...(entry.items ?? []), ...(entry.plus?.items ?? [])]) ids.add(item.card ?? item.relic);
  }
  return ids;
}
