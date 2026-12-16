// How a deck stood on the five things it needs, at any point in a run. Shared by the run
// page (which recomputes it as you move across the map) and the sync's run review.
//
// Card, relic and potion roles come from the catalog (scripts/lib/roles.mjs makes them).
// Frontload numbers come from dealing many random opening hands and playing the best cards
// the energy allows, so a bigger deck or a clunky curve shows up in the number. Cards whose
// worth depends on the rest of the deck (Squeeze, Bone Flute, ...) are adjusted first, in
// combos.js, which also names the combos.
import { adjustRoles, findCombos } from './combos.js';
import { CHARACTERS } from './order.js';
import { deckAtFloor, relicsAtFloor } from './timeline.js';

export const AXES = [
  { key: 'fd', label: 'Damage', short: 'Damage', icon: 'damage' },
  { key: 'fb', label: 'Block', short: 'Block', icon: 'block' },
  { key: 'sd', label: 'Scaling damage', short: 'Scaling dmg', icon: 'damageUp' },
  { key: 'sb', label: 'Scaling block', short: 'Scaling block', icon: 'blockUp' },
  { key: 'mo', label: 'Draw & energy', short: 'Draw & energy', icon: 'energy' },
];

export const AXIS_LABEL = Object.fromEntries(AXES.map((a) => [a.key, a.label]));

// [weak below, strong at or above] at the start of a climb and going into each act's
// boss (floors 17, 33 and 49), with a straight line between them. Calibrated on earlier
// Ascension 10 runs: about the bottom and top third of decks at that point of a climb.
const CHECKPOINT_FLOORS = [0, 17, 33, 49];
export const THRESHOLDS = {
  fd: [[12, 17], [23, 28], [26, 33], [27, 37]],
  fb: [[8, 12], [12, 18], [18, 24], [24, 29]],
  sd: [[0.5, 3], [5, 10], [8, 13], [10, 18]],
  sb: [[0.3, 1.5], [1, 2.8], [2, 4.6], [4.5, 6.3]],
  mo: [[0.3, 1], [1.2, 2.2], [2.1, 3.8], [4.1, 5.6]],
};

export function thresholdAt(axis, floor) {
  const points = THRESHOLDS[axis];
  const f = Math.max(0, Math.min(CHECKPOINT_FLOORS.at(-1), floor));
  let i = 0;
  while (i < CHECKPOINT_FLOORS.length - 2 && f > CHECKPOINT_FLOORS[i + 1]) i += 1;
  const t = (f - CHECKPOINT_FLOORS[i]) / (CHECKPOINT_FLOORS[i + 1] - CHECKPOINT_FLOORS[i]);
  const lerp = (k) => points[i][k] + (points[i + 1][k] - points[i][k]) * t;
  return [lerp(0), lerp(1)];
}

export const RATING_LABEL = { weak: 'Weak', fair: 'Fair', strong: 'Strong' };

const TRIALS = 600;
const BASE_ENERGY = 3;
const BASE_HAND = 5;

const sum = (list, fn) => list.reduce((total, x) => total + fn(x), 0);

// Mulberry32: a small seeded generator, so the same deck always gets the same numbers.
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function cardRolesOf(card, catalog) {
  const roles = catalog.cards?.[card.id]?.roles;
  if (!roles) return null;
  return (card.up ? roles.u : roles.b) ?? roles.b ?? null;
}

// Per-copy worth of a card or relic on one axis, used to rank what drove it.
export function cardWorth(axis, r) {
  if (!r) return 0;
  const per = r.x ? 3 : 1;
  switch (axis) {
    case 'fd': return (r.d ?? 0) * per + 4 * Math.min(3, r.v ?? 0);
    case 'fb': return (r.b ?? 0) * per;
    case 'sd': return r.sd ?? 0;
    case 'sb': return r.sb ?? 0;
    case 'mo': return (r.dr ?? 0) + (r.en ?? 0) + 0.5 * (r.st ?? 0) + 2.5 * ((r.tdr ?? 0) + (r.ten ?? 0) + 0.5 * (r.tst ?? 0));
    default: return 0;
  }
}

// What one Strength or Dexterity adds to scaling, as roles.mjs reads "gain N Strength" on a card.
const STR_SCALING = 2;
const DEX_SCALING = 1.5;

export function relicWorth(axis, r) {
  if (!r) return 0;
  switch (axis) {
    case 'fd': return (r.d1 ?? 0) + 2 * (r.dt ?? 0) + 6 * (r.v1 ?? 0) + 3 * (r.strike ?? 0);
    case 'fb': return (r.b1 ?? 0) + 2 * (r.bt ?? 0);
    // Strength and Dexterity are scaling, from a relic as from a card (Inflame, Footwork).
    case 'sd': return (r.sd ?? 0) + STR_SCALING * (r.str ?? 0);
    case 'sb': return (r.sb ?? 0) + DEX_SCALING * (r.dex ?? 0);
    case 'mo': return 2.5 * ((r.en ?? 0) + (r.dr ?? 0) + 0.5 * (r.st ?? 0)) + (r.e1 ?? 0) + (r.h1 ?? 0) + 0.5 * (r.s1 ?? 0);
    default: return 0;
  }
}

// The roles a card or relic plays: every axis it adds to, as the base card or upgraded.
// kind is 'card' or 'relic'. An empty list means it adds to none of the five.
export function rolesOf(kind, id, catalog) {
  // Girya's Strength comes from Lifts at rest sites, counted in relicTotals, not its roles.
  if (kind === 'relic' && id === 'GIRYA') return ['sd'];
  const roles = (kind === 'relic' ? catalog.relics : catalog.cards)?.[id]?.roles;
  if (!roles) return [];
  const versions = kind === 'relic' ? [roles] : [roles.b, roles.u].filter(Boolean);
  const worth = kind === 'relic' ? relicWorth : cardWorth;
  return AXES.map((a) => a.key).filter((key) => versions.some((r) => worth(key, r) > 0));
}

function relicTotals(relics, catalog, lifts) {
  const keys = ['d1', 'b1', 'e1', 'h1', 's1', 'dt', 'bt', 'str', 'dex', 'v1', 'strike', 'en', 'dr', 'st', 'sd', 'sb'];
  const out = Object.fromEntries(keys.map((k) => [k, 0]));
  for (const relic of relics) {
    const roles = catalog.relics?.[relic.id]?.roles;
    if (!roles) continue;
    for (const k of keys) out[k] += roles[k] ?? 0;
  }
  // Girya: each Lift at a rest site is a permanent Strength.
  if (relics.some((r) => r.id === 'GIRYA')) out.str += Math.min(3, lifts);
  return out;
}

// The best damage and the best block one hand can produce with the energy and stars on hand.
function bestTurn(hand, budget, extra) {
  let bestDmg = 0;
  let bestBlk = 0;
  const cards = hand.filter((c) => c.playable && (c.r.d || c.r.v || c.r.b || c.r.en || c.r.st));
  const count = cards.length;
  for (let mask = 1; mask < 1 << count; mask++) {
    let cost = 0; let stars = 0; let gainE = 0; let gainS = 0;
    let dmg = 0; let blk = 0; let xCard = null; let applier = null; let tooMany = false;
    let osty = 0;
    for (let i = 0; i < count; i++) if (mask & (1 << i) && cards[i].r.osty) osty += 1;
    for (let i = 0; i < count; i++) {
      if (!(mask & (1 << i))) continue;
      const c = cards[i];
      const r = c.r;
      if (r.x) {
        if (xCard) { tooMany = true; break; }
        xCard = c;
        continue;
      }
      // Flatten costs nothing once another Osty attack has gone first.
      cost += r.free === 'osty' && osty > 1 ? 0 : r.c ?? 0;
      stars += r.s ?? 0;
      gainE += r.en ?? 0;
      gainS += r.st ?? 0;
      if (r.d) dmg += r.d + (extra.str + (c.strike ? extra.strike : 0)) * (r.h ?? 1);
      if (r.b) blk += r.b + extra.dex;
      if (r.v && (!applier || (r.d ?? 0) < (applier.d ?? 0))) applier = r;
    }
    if (tooMany) continue;
    const energyLeft = budget.energy + gainE - cost;
    if (energyLeft < 0 || stars > budget.stars + gainS) continue;
    if (xCard) {
      const r = xCard.r;
      if (r.d) dmg += (r.d + extra.str) * energyLeft;
      if (r.b) blk += r.b * energyLeft;
      if (r.v && !applier) applier = r;
    }
    if (extra.vulnerable) dmg *= 1.5;
    else if (applier) {
      const first = Math.min(dmg, applier.d ?? 0);
      dmg = first + (dmg - first) * 1.5;
    }
    if (dmg > bestDmg) bestDmg = dmg;
    if (blk > bestBlk) bestBlk = blk;
  }
  return { dmg: bestDmg, blk: bestBlk };
}

// The biggest single attack in a hand that the energy allows: what Lethality boosts.
function bestHit(hand, budget, extra) {
  let best = 0;
  for (const c of hand) {
    const r = c.r;
    if (!c.playable || !r.d || r.x || (r.c ?? 0) > budget.energy) continue;
    best = Math.max(best, r.d + (extra.str + (c.strike ? extra.strike : 0)) * (r.h ?? 1));
  }
  return best;
}

function simulate(cards, relic) {
  const handSize = Math.max(1, Math.min(10, Math.floor(BASE_HAND + relic.dr + relic.h1)));
  const budget = {
    energy: Math.max(0, Math.floor(BASE_ENERGY + relic.en + relic.e1)),
    stars: Math.floor(relic.s1 + relic.st),
  };
  const extra = { str: relic.str, dex: relic.dex, strike: relic.strike, vulnerable: relic.v1 > 0 };
  if (!cards.length) return { dmg: 0, blk: 0, hit: 0 };
  const random = rng(cards.length * 7919 + 17);
  const order = cards.map((_, i) => i);
  let dmg = 0;
  let blk = 0;
  let hit = 0;
  for (let t = 0; t < TRIALS; t++) {
    const take = Math.min(handSize, order.length);
    for (let i = 0; i < take; i++) {
      const j = i + Math.floor(random() * (order.length - i));
      [order[i], order[j]] = [order[j], order[i]];
    }
    const hand = order.slice(0, take).map((i) => cards[i]);
    const best = bestTurn(hand, budget, extra);
    dmg += best.dmg;
    blk += best.blk;
    hit += bestHit(hand, budget, extra);
  }
  return {
    dmg: dmg / TRIALS + relic.d1 + relic.dt,
    blk: blk / TRIALS + relic.b1 + relic.bt,
    hit: hit / TRIALS,
  };
}

export function rate(axis, value, floor = 0) {
  const [weak, strong] = thresholdAt(axis, floor);
  if (value < weak) return 'weak';
  if (value >= strong) return 'strong';
  return 'fair';
}

// What a deck could do, axis by axis, rated for how far into the climb it is.
// deck: [{ id, up }], relics: [{ id }], potionsUsed: potion ids used so far.
export function deckProfile({ deck, relics = [], potionsUsed = [], catalog, floor = 0, lifts = 0 }) {
  const relic = relicTotals(relics, catalog, lifts);
  const perTurnHand = BASE_HAND + relic.dr;
  const cards = adjustRoles(deck.map((card) => {
    const r = cardRolesOf(card, catalog) ?? { c: null };
    return { card, r, playable: r.c !== null || !!r.x, strike: /STRIKE/.test(card.id) };
  }), relics, catalog, perTurnHand);
  const size = cards.length || 1;
  const inHand = Math.min(1, perTurnHand / size);
  const earlyFight = Math.min(1, (3 * perTurnHand) / size);

  const turn = simulate(cards, relic);
  // Lethality and the like: a share of the best hit you can open with, every turn.
  for (const c of cards) if (c.r.lethal) c.r = { ...c.r, sd: Math.round(c.r.lethal * turn.hit * 10) / 10 };
  const combos = findCombos(cards, relics, catalog, { handSize: perTurnHand });
  const draw = sum(cards, (c) => inHand * (c.r.dr ?? 0) + earlyFight * (c.r.tdr ?? 0)) + relic.dr + relic.h1 / 4;
  const energy = sum(cards, (c) => inHand * ((c.r.en ?? 0) + 0.5 * (c.r.st ?? 0)) + earlyFight * ((c.r.ten ?? 0) + 0.5 * (c.r.tst ?? 0)))
    + relic.en + 0.5 * relic.st + (relic.e1 + 0.5 * relic.s1) / 4;
  const values = {
    fd: turn.dmg,
    fb: turn.blk,
    // A relic's Strength and Dexterity also count in the hands above, since they are there from turn 1.
    sd: sum(cards, (c) => earlyFight * (c.r.sd ?? 0)) + relic.sd + STR_SCALING * relic.str,
    sb: sum(cards, (c) => earlyFight * (c.r.sb ?? 0)) + relic.sb + DEX_SCALING * relic.dex,
    mo: draw + energy,
  };

  const axes = {};
  for (const { key } of AXES) {
    const value = Math.round(values[key] * 10) / 10;
    const [, strong] = thresholdAt(key, floor);
    axes[key] = {
      value,
      rating: rate(key, value, floor),
      fill: value <= 0 ? 0 : Math.max(0.04, Math.min(1, value / (strong * 1.35))),
      sources: [
        ...combos.filter((c) => c.axis === key).map((c) => ({ kind: 'combo', id: c.id, name: c.name })),
        ...sourcesFor(key, cards, relics, potionsUsed, catalog),
      ],
    };
  }
  axes.mo.draw = Math.round(draw * 10) / 10;
  axes.mo.energy = Math.round(energy * 10) / 10;
  return { floor, size: deck.length, axes, combos };
}

// The cards, relics and potions behind one axis, biggest first. Cards you added come
// before your starting Strikes and Defends.
function sourcesFor(axis, cards, relics, potionsUsed, catalog) {
  const groups = new Map();
  for (const { card, r } of cards) {
    const worth = cardWorth(axis, r);
    if (worth <= 0) continue;
    const key = `${card.id}|${card.up ?? 0}`;
    const entry = groups.get(key) ?? { kind: 'card', id: card.id, up: card.up, count: 0, worth };
    entry.count += 1;
    groups.set(key, entry);
  }
  const basic = (e) => e.kind === 'card' && catalog.cards?.[e.id]?.rarity === 'Basic';
  const list = [...groups.values()].sort((a, b) => basic(a) - basic(b) || b.worth * b.count - a.worth * a.count);
  const relicList = relics
    .map((relic) => ({ kind: 'relic', id: relic.id, worth: relicWorth(axis, catalog.relics?.[relic.id]?.roles) }))
    .filter((e) => e.worth > 0)
    .sort((a, b) => b.worth - a.worth);
  const potionCounts = new Map();
  for (const id of potionsUsed) {
    if (catalog.potions?.[id]?.axes?.includes(axis)) potionCounts.set(id, (potionCounts.get(id) ?? 0) + 1);
  }
  const potionList = [...potionCounts].map(([id, count]) => ({ kind: 'potion', id, count }));
  return [...list, ...relicList, ...potionList];
}

// The combos in the deck as you left a floor. Cheaper than profileAtFloor: no hands dealt.
export function combosAtFloor(run, floorNumber, catalog) {
  const deck = deckAtFloor(run, floorNumber);
  const relics = relicsAtFloor(run, floorNumber);
  const handSize = BASE_HAND + relicTotals(relics, catalog, 0).dr;
  const cards = adjustRoles(deck.map((card) => ({ card, r: cardRolesOf(card, catalog) ?? { c: null } })), relics, catalog, handSize);
  return findCombos(cards, relics, catalog, { handSize });
}

// The combos a card or relic made in your decks, for its page: each combo once (the newest run's
// version), with the runs whose final deck and relics made it, newest first. runFiles: run files
// (data/runs/<id>.json), in any order. Most runs first.
export function combosIn(id, runFiles, catalog) {
  const found = new Map();
  for (const run of [...runFiles].sort((a, b) => b.start - a.start)) {
    const last = run.floors?.at(-1);
    if (!last) continue;
    for (const combo of combosAtFloor(run, last.n, catalog)) {
      if (!combo.pieces.some((p) => p.id === id)) continue;
      if (!found.has(combo.id)) found.set(combo.id, { combo, runs: [] });
      found.get(combo.id).runs.push(run);
    }
  }
  return [...found.values()].sort((a, b) => b.runs.length - a.runs.length);
}

// The first floor each combo was complete, as { comboId: floor }.
const sinceCache = new WeakMap();
export function comboFloors(run, catalog) {
  if (sinceCache.has(run)) return sinceCache.get(run);
  const out = {};
  for (const f of run.floors) {
    for (const combo of combosAtFloor(run, f.n, catalog)) if (!(combo.id in out)) out[combo.id] = f.n;
  }
  sinceCache.set(run, out);
  return out;
}

// How many passed-on cards a weak need lists, on the run's Build tab and its Moments alike.
export const PASSED_SHOWN = 3;

// Cards offered on reward screens that would have helped an axis, and were passed on. Another
// character's own cards are left out: they lean on its mechanics (Shivs, orbs), so skipping one
// is no miss.
export function passedOn(run, axis, beforeFloor, catalog, { minWorth } = {}) {
  const floor = minWorth ?? { fd: 12, fb: 10, sd: 3, sb: 3, mo: 2 }[axis];
  const own = String(run.character ?? '').toLowerCase();
  const othersOwn = (id) => {
    const pool = catalog.cards?.[id]?.pool;
    return CHARACTERS.some((c) => c.toLowerCase() === pool) && pool !== own;
  };
  const seen = new Set();
  const out = [];
  for (const f of run.floors) {
    if (f.n >= beforeFloor) break;
    if (!f.offered?.length || f.rooms.some((r) => r.kind === 'shop') || f.type === 'ancient') continue;
    for (const c of f.offered) {
      if (c.picked || seen.has(c.id) || othersOwn(c.id)) continue;
      const worth = cardWorth(axis, cardRolesOf(c, catalog));
      if (worth >= floor) {
        seen.add(c.id);
        out.push({ id: c.id, up: c.up, floor: f.n, worth });
      }
    }
  }
  return out.sort((a, b) => b.worth - a.worth);
}

// Rest sites where you Lifted (Girya), up to a floor.
export function liftsBy(run, floorNumber) {
  return run.floors.filter((f) => f.n <= floorNumber && f.rest?.includes('LIFT')).length;
}

export function potionsUsedBy(run, floorNumber) {
  return run.floors.filter((f) => f.n <= floorNumber).flatMap((f) => f.potionsUsed ?? []);
}

// Why profileAtFloor came back null:
//   'deck'       no cards were recorded for the run
//   'catalog'    no card has roles at all: a catalog from before roles existed
//   'character'  Spire Codex doesn't list this character's cards yet (most of the starting
//                deck is unknown, as with a newly released character)
//   'cards'      Spire Codex doesn't list some of the deck's cards yet
export function missingCardData(run, floorNumber, catalog) {
  const unknown = (deck) => deck.filter((c) => !catalog?.cards?.[c.id]?.roles).length;
  const deck = deckAtFloor(run, floorNumber);
  if (!deck.length) return { reason: 'deck' };
  if (!Object.values(catalog?.cards ?? {}).some((c) => c.roles)) return { reason: 'catalog' };
  const start = deckAtFloor(run, 0);
  const reason = unknown(start) > start.length / 2 ? 'character' : 'cards';
  return { reason, missing: unknown(deck), size: deck.length };
}

// The deck, relics and potions as you left a floor, scored. Null when the catalog has no
// card roles for most of the deck; missingCardData says why.
export function profileAtFloor(run, floorNumber, catalog) {
  const deck = deckAtFloor(run, floorNumber);
  const known = deck.filter((c) => catalog?.cards?.[c.id]?.roles).length;
  if (!deck.length || known / deck.length < 0.8) return null;
  return deckProfile({
    deck,
    relics: relicsAtFloor(run, floorNumber),
    potionsUsed: potionsUsedBy(run, floorNumber),
    catalog,
    floor: floorNumber,
    lifts: liftsBy(run, floorNumber),
  });
}
