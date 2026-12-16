// What the top bar's search can jump to: the five things a deck needs, every monster, card and
// relic in the game, every potion that gives a need, and every event and discovery, each with the
// names it answers to and the page that opens it (routes.js): a character's, monster's, card's,
// relic's or event's own page, a need's group on Discoveries, a discovery in place.
// Pure functions over the loaded data, so the tests can run them (the search box is in
// global-search.js).
import { AXES } from './build.js';
import { collectCards, collectRelics, isItemId } from './collection-stats.js';
import { monsterEntries } from './foes.js';
import { CHARACTERS } from './order.js';
import { cardHref, characterHref, eventHref, monsterHref, needHref, noteHref, relicHref } from './routes.js';

// The order kinds come in when two matches are equally good. A need ("Scaling damage") comes
// first: typing it means "what gives me that?".
export const SEARCH_KINDS = ['character', 'need', 'monster', 'relic', 'card', 'potion', 'event', 'note'];

// The other words a player uses for each of the five needs.
const NEED_WORDS = {
  fd: ['frontload', 'attack damage'],
  fb: ['defense', 'defence'],
  sd: ['scaling', 'scale damage'],
  sb: ['scaling', 'scaling defense'],
  mo: ['draw', 'energy', 'card draw'],
};

// Lower case, no accents, punctuation as spaces: "Neow's Lament" reads "neow s lament".
export const fold = (text) => String(text ?? '')
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

const fallbackName = (id) => String(id).replace(/_(WEAK|NORMAL|ELITE|BOSS)$/, '').toLowerCase().replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

function entry(kind, id, name, href, extra = {}) {
  const also = (extra.also ?? []).filter(Boolean);
  return { kind, id, name, href, met: 0, ...extra, keys: [fold(name), ...also.map(fold)] };
}

// Every thing the search knows. Monsters, cards and relics are all the game has (met or not),
// since their walls show them all; events are the ones you met, since only those have a panel.
// What you have met most comes first among equal matches.
export function searchItems({ index, catalog, foeFacts = null, notebook = null }) {
  const runs = index?.runs ?? [];
  const facts = foeFacts ?? { encounters: {}, monsters: {} };
  const items = [];

  // The six characters open their own pages, the one you play most first among equals.
  for (const id of CHARACTERS) {
    items.push(entry('character', id, catalog?.characters?.[id] ?? fallbackName(id), characterHref(id), { met: runs.filter((r) => r.character === id).length }));
  }

  // The five needs open their group on Discoveries: your finds for it, its potions and its cards.
  for (const a of AXES) items.push(entry('need', a.key, a.label, needHref(a.key), { also: NEED_WORDS[a.key], icon: a.icon }));

  const encounterName = (id) => catalog?.encounters?.[id]?.name ?? fallbackName(id);
  for (const foe of monsterEntries(facts, runs, { encounter: encounterName })) {
    // A fight answers to its own name and to each monster in it, and opens its own full page.
    const members = (foe.monsters ?? []).map((m) => facts.monsters?.[m]?.name);
    const monsters = foe.monsters?.length ? foe.monsters : (catalog?.encounters?.[foe.id]?.monsters ?? []);
    items.push(entry('monster', foe.id, foe.name ?? encounterName(foe.id), monsterHref(foe.id), {
      also: members, foeKind: foe.kind, art: monsters[0] ?? null, met: foe.stats?.n ?? 0,
    }));
  }

  const cardsMet = new Map(collectCards(runs).map((c) => [c.id, c.seen + c.inDecks]));
  for (const [id, meta] of Object.entries(catalog?.cards ?? {})) {
    items.push(entry('card', id, meta.name ?? fallbackName(id), cardHref(id), {
      met: cardsMet.get(id) ?? 0, pool: meta.pool ?? null,
    }));
  }

  const relicsMet = new Map(collectRelics(runs).map((r) => [r.id, r.took + r.refused + r.runs.size]));
  for (const [id, meta] of Object.entries(catalog?.relics ?? {})) {
    if (!isItemId(id, catalog, 'relic')) continue;
    items.push(entry('relic', id, meta.name ?? fallbackName(id), relicHref(id), {
      met: relicsMet.get(id) ?? 0,
    }));
  }

  // Potions have no wall of their own: one that gives a need opens that need on Discoveries, its
  // own character's if it has one. A potion that gives none has nowhere to open, so it is left out.
  for (const [id, meta] of Object.entries(catalog?.potions ?? {})) {
    const need = meta.axes?.[0];
    if (!need || meta.rarity === 'Token') continue;
    const owner = CHARACTERS.includes(String(meta.pool).toUpperCase()) ? String(meta.pool).toUpperCase() : '';
    items.push(entry('potion', id, meta.name ?? fallbackName(id), needHref(need, owner), { pool: meta.pool ?? null }));
  }

  // An Ancient is on the map as its own face, so a route that names it marks it as one.
  const faces = new Set(runs.flatMap((r) => r.route ?? []));
  for (const [id, meta] of Object.entries(catalog?.events ?? {})) {
    const ancient = faces.has(id.toLowerCase());
    items.push(entry('event', id, meta.name ?? fallbackName(id), eventHref(id), { ancient }));
  }

  for (const note of notebook?.notes ?? []) {
    if (!note?.id || !note.title) continue;
    const first = note.pieces?.[0]?.items?.[0] ?? null;
    items.push(entry('note', note.id, note.title, noteHref(note.id), {
      noteKind: note.kind ?? 'combo', monster: note.monster ?? null, piece: first,
    }));
  }
  return items;
}

// The fewest typos, swaps included, that turn the query into some stretch of the name.
// A first row of zeros lets the match start anywhere in the name.
export function typoDistance(query, name) {
  const n = name.length;
  let before = null;
  let prev = new Array(n + 1).fill(0);
  for (let i = 1; i <= query.length; i += 1) {
    const row = [i];
    for (let j = 1; j <= n; j += 1) {
      const cost = query[i - 1] === name[j - 1] ? 0 : 1;
      let best = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + cost);
      if (before && i > 1 && j > 1 && query[i - 1] === name[j - 2] && query[i - 2] === name[j - 1]) best = Math.min(best, before[j - 2] + 1);
      row.push(best);
    }
    before = prev;
    prev = row;
  }
  return Math.min(...prev);
}

// How many typos a query of this length may carry: none while short, then more as it grows.
const typosAllowed = (length) => (length < 5 ? 0 : length < 9 ? 1 : length < 13 ? 2 : 3);

// How well one name matches, lower is better, or Infinity for no match: the whole name, its
// start, a word's start, anywhere in it, then near misses by how many typos they need.
function scoreName(name, q) {
  if (!name) return Infinity;
  // "The Kin" is found by typing "kin", as you'd say it.
  const bare = name.replace(/^the /, '');
  if (name === q || bare === q) return 0;
  if (name.startsWith(q) || bare.startsWith(q)) return 1;
  if (` ${name}`.includes(` ${q}`)) return 2;
  if (name.includes(q)) return 3;
  const tight = q.replace(/ /g, '');
  const squashed = name.replace(/ /g, '');
  if (squashed.includes(tight)) return 3;
  const allowed = typosAllowed(tight.length);
  if (!allowed) return Infinity;
  const typos = typoDistance(tight, squashed);
  return typos <= allowed ? 4 + typos : Infinity;
}

// The best matches for a query, best first. An item's own name counts a little more than the
// other names it answers to (the monsters in a fight). Ties go to the kind
// order above, then to what you have met most, then to the shorter name.
export function searchFor(items, query, limit = 8) {
  const q = fold(query);
  if (!q) return [];
  const scored = [];
  for (const item of items) {
    let score = Infinity;
    item.keys.forEach((key, i) => {
      score = Math.min(score, scoreName(key, q) + (i ? 0.5 : 0));
    });
    if (score < Infinity) scored.push({ item, score });
  }
  scored.sort((a, b) => a.score - b.score
    || SEARCH_KINDS.indexOf(a.item.kind) - SEARCH_KINDS.indexOf(b.item.kind)
    || b.item.met - a.item.met
    || a.item.name.length - b.item.name.length
    || a.item.name.localeCompare(b.item.name));
  return scored.slice(0, limit).map((s) => s.item);
}
