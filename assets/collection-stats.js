// Everything you have met across your runs, and every time you met it, for the walls, the
// detail pages and Runs. Pure functions over the run index.
import { needOf, strength } from './needs.js';
import { GAME_ORDER } from './order.js';
import { GATES, countable } from './stats.js';

const STARTERS = /^(STRIKE|DEFEND)_/;

// A card or relic in the game that none of your runs has met: no numbers, no runs.
export const unmetItem = (id) => ({ id, took: 0, refused: 0, seen: 0, inDecks: 0, winsWith: 0, runs: new Set(), wins: new Set(), sightings: [] });
export const isMet = (entry) => entry.seen > 0 || entry.runs.size > 0;

// Every card or relic in the game, once each: those your runs met with your numbers, the rest
// with none, so the walls show the whole library (rebuild-spec §3.3).
export function allItems(allRuns, catalog, kind) {
  const met = (kind === 'card' ? collectCards(allRuns) : collectRelics(allRuns)).filter((e) => isItemId(e.id, catalog, kind));
  const metIds = new Set(met.map((e) => e.id));
  const table = (kind === 'card' ? catalog.cards : catalog.relics) ?? {};
  return [...met, ...Object.keys(table).filter((id) => !metIds.has(id) && isItemId(id, catalog, kind)).map(unmetItem)];
}

// An Ancient can offer a character in place of a relic (the run file lists it with the relics, so
// the sync's catalog has "relics" named Ironclad and so on). Those are no relic of the game.
export const isItemId = (id, catalog, kind) => kind === 'card' || !catalog?.characters?.[id];

// The Cards and Relics walls' sorts: the game's order first, then your numbers. With exactly one
// need picked under Does, the strongest for it can come first (needs.js ranks them as a run's
// Build tab counts). by(entry) is the number to sort on, highest first.
const ITEM_SORTS = {
  card: [
    { key: 'seen', label: 'Most seen', by: (e) => e.seen ?? 0 },
    { key: 'took', label: 'Most taken', by: (e) => e.took ?? 0 },
    { key: 'refused', label: 'Most skipped', by: (e) => e.refused ?? 0 },
    { key: 'crowd', label: 'Community pick rate', by: (e, catalog) => catalog.cards?.[e.id]?.score ?? -1 },
  ],
  relic: [
    { key: 'took', label: 'Most held', by: (e) => e.inDecks ?? 0 },
    { key: 'refused', label: 'Most skipped', by: (e) => e.refused ?? 0 },
    { key: 'crowd', label: 'Community pick rate', by: (e, catalog) => catalog.relics?.[e.id]?.score ?? -1 },
  ],
};

export function itemSorts(kind, does, catalog) {
  const need = does.length === 1 ? needOf(does[0]) : null;
  const strongest = need && {
    key: 'strong', label: `Strongest for ${need.label.toLowerCase()} first`,
    by: (e) => strength(kind, e.id, need.key, catalog),
  };
  return [{ ...GAME_ORDER }, strongest, ...ITEM_SORTS[kind].map((s) => ({ ...s, by: (e) => s.by(e, catalog) }))].filter(Boolean);
}

function tally(map, id) {
  if (!map.has(id)) map.set(id, { id, took: 0, refused: 0, runs: new Set(), wins: new Set(), sightings: [] });
  return map.get(id);
}

function meet(entry, run, floor, took) {
  if (took) entry.took += 1;
  else entry.refused += 1;
  entry.sightings.push({ runId: run.id, character: run.character, win: run.win, floor, took });
}

export function collectCards(allRuns) {
  const cards = new Map();
  for (const run of countable(allRuns)) {
    for (const offer of run.offers ?? []) {
      offer.took.forEach((id) => meet(tally(cards, id), run, offer.floor, true));
      offer.refused.forEach((id) => meet(tally(cards, id), run, offer.floor, false));
    }
    for (const id of new Set(run.deck)) {
      const entry = tally(cards, id);
      entry.runs.add(run.id);
      if (run.win) entry.wins.add(run.id);
    }
  }
  return [...cards.values()].map((e) => ({ ...e, seen: e.took + e.refused, inDecks: e.runs.size, winsWith: e.wins.size }));
}

export function collectRelics(allRuns) {
  const relics = new Map();
  for (const run of countable(allRuns)) {
    for (const offer of run.relicOffers ?? []) {
      offer.refused.forEach((id) => meet(tally(relics, id), run, offer.floor, false));
    }
    run.relics.forEach((id, i) => {
      const entry = tally(relics, id);
      entry.took += 1;
      entry.runs.add(run.id);
      if (run.win) entry.wins.add(run.id);
      entry.sightings.push({ runId: run.id, character: run.character, win: run.win, floor: run.relicFloors?.[i] ?? 1, took: true });
    });
  }
  return [...relics.values()].map((e) => ({ ...e, seen: e.took + e.refused, inDecks: e.runs.size, winsWith: e.wins.size }));
}

// Every reward screen a card or relic was on, newest first, for its own page. kind: 'card' or
// 'relic'. Each: { run, floor, node, took, refused, tookIt }, where node is that floor's map
// icon (from the run's route), and took and refused list everything on the screen. A relic you
// got with no choice (your starter, a shop's, an event's) is a screen of its own, marked alone.
export function rewardsWith(id, allRuns, kind) {
  const out = [];
  for (const run of countable(allRuns)) {
    const node = (floor) => run.route?.[floor - 1] ?? null;
    const offers = (kind === 'card' ? run.offers : run.relicOffers) ?? [];
    const on = offers.filter((o) => o.took.includes(id) || o.refused.includes(id));
    for (const o of on) out.push({ run, floor: o.floor, node: node(o.floor), took: o.took, refused: o.refused, tookIt: o.took.includes(id), alone: false });
    if (kind !== 'relic') continue;
    run.relics.forEach((rid, i) => {
      const floor = run.relicFloors?.[i] ?? 1;
      if (rid === id && !on.some((o) => o.took.includes(id))) out.push({ run, floor, node: node(floor), took: [id], refused: [], tookIt: true, alone: true });
    });
  }
  return out.sort((a, b) => b.run.start - a.run.start || b.floor - a.floor);
}

// What you chose around it: when you skipped it, what you took instead (and how often you
// skipped the whole screen); when you took it, what you left. Lists of { id, n }, most often
// first.
export function tradeoffs(id, rewards) {
  const count = (lists) => {
    const n = new Map();
    for (const other of lists.flat()) if (other !== id) n.set(other, (n.get(other) ?? 0) + 1);
    return [...n].map(([other, times]) => ({ id: other, n: times })).sort((a, b) => b.n - a.n || a.id.localeCompare(b.id));
  };
  const skipped = rewards.filter((r) => !r.tookIt);
  return {
    instead: count(skipped.map((r) => r.took)),
    skippedAll: skipped.filter((r) => !r.took.length).length,
    over: count(rewards.filter((r) => r.tookIt && !r.alone).map((r) => r.refused)),
  };
}

// Your runs with it at the end (in the final deck, or held) against the same characters' runs
// without it, as two lists of runs. Only characters who ever had it count, so a card from
// another pool doesn't pile up "without" runs.
export function withAndWithout(id, allRuns, kind) {
  const runs = countable(allRuns).filter((r) => !r.abandoned);
  const has = (run) => (kind === 'card' ? run.deck : run.relics).includes(id);
  const chars = new Set(runs.filter(has).map((r) => r.character));
  const mine = runs.filter((r) => chars.has(r.character)).sort((a, b) => a.start - b.start);
  return { with: mine.filter(has), without: mine.filter((r) => !has(r)) };
}

// A card's or relic's numbers, for its page and its peek: how often a reward screen offered it
// and you took it (a relic you got with no choice, your starter or a shop's, is `given`), and the
// win rate of your runs that ended with it against the baseline, the same characters' runs with
// it or without (withAndWithout). character: one character's numbers only. enough: held in
// enough runs (GATES.perItem) for the win rates to say something.
export function itemOdds(id, allRuns, kind, { character = '' } = {}) {
  const mine = (run) => !character || run.character === character;
  const rewards = rewardsWith(id, allRuns, kind).filter((r) => mine(r.run));
  const offers = rewards.filter((r) => !r.alone);
  const took = offers.filter((r) => r.tookIt).length;
  const split = withAndWithout(id, allRuns, kind);
  const held = split.with.filter(mine);
  const base = [...held, ...split.without.filter(mine)];
  const wins = (runs) => runs.filter((r) => r.win).length;
  const rate = (runs) => (runs.length ? wins(runs) / runs.length : null);
  const winRate = rate(held);
  const baseRate = rate(base);
  return {
    offered: offers.length,
    took,
    skipped: offers.length - took,
    takeRate: offers.length ? took / offers.length : null,
    given: rewards.length - offers.length,
    held: held.length,
    wins: wins(held),
    winRate,
    base: { runs: base.length, wins: wins(base), winRate: baseRate },
    lift: winRate === null || baseRate === null ? null : winRate - baseRate,
    enough: held.length >= GATES.perItem,
  };
}

export function collectFoes(allRuns) {
  const foes = new Map();
  for (const run of countable(allRuns)) {
    run.fights.forEach((fight, i) => {
      if (!foes.has(fight.id)) foes.set(fight.id, { id: fight.id, kind: fight.kind, n: 0, dmg: 0, worst: 0, turns: 0, killedYou: 0, sightings: [] });
      const foe = foes.get(fight.id);
      foe.n += 1;
      foe.dmg += fight.dmg;
      foe.turns += fight.turns;
      foe.worst = Math.max(foe.worst, fight.dmg);
      const fatal = !run.win && !run.abandoned && i === run.fights.length - 1 && run.killedBy?.id === fight.id;
      if (fatal) foe.killedYou += 1;
      foe.sightings.push({ runId: run.id, character: run.character, win: run.win, floor: fight.floor, dmg: fight.dmg, turns: fight.turns, fatal });
    });
  }
  return [...foes.values()].map((f) => ({ ...f, avgDmg: f.dmg / f.n, avgTurns: f.turns / f.n }));
}

// The headline fun facts for the home page.
export function tendencies(allRuns) {
  const cards = collectCards(allRuns).filter((c) => !STARTERS.test(c.id));
  const foes = collectFoes(allRuns);
  const top = (list, score) => list.reduce((best, item) => (score(item) > score(best ?? item) ? item : best ?? item), null);
  const mostTaken = top(cards.filter((c) => c.took > 0), (c) => c.took);
  const mostRefused = top(cards.filter((c) => c.refused > 0), (c) => c.refused);
  const toughest = top(foes, (f) => f.avgDmg);
  return { mostTaken, mostRefused, toughest };
}
