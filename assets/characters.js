// A character's page, #character-<ID>, and the Characters page that leads to them: the record,
// what stayed in the decks that won, the fights that end runs, and Answers by need, where your own
// discoveries come before the guide's standard answers and the need your losses lacked most comes
// first. Pure functions over the run index, the notebook (discoveries.js) and the guide (foes.js);
// the page draws them.
import { ROUTE, notesByNeed } from './discoveries.js';
import { TESTS, TEST_KEYS, byReliance } from './foes.js';
import { cardOrder, relicOrder } from './order.js';
import { outcomeKey } from './outcomes.js';
import { byCharacter, countable, nemeses, recentForm } from './stats.js';

const mine = (runs, character) => countable(runs).filter((r) => r.character === character);

// The character's row of byCharacter (runs, wins, win rate, Act 3 boss rate, average floor,
// fastest win), every run as how it ended, oldest first (strip: [{ id, outcome }], outcome being
// outcomes.js's key), and the last few results with the streak it is on (form, recentForm's).
export function characterRecord(runs, character) {
  const own = [...mine(runs, character)].sort((a, b) => a.start - b.start);
  const row = byCharacter(runs).find((c) => c.id === character)
    ?? { id: character, runs: 0, wins: 0, losses: 0, winRate: null, reachedBoss: 0, bossRate: null, avgFloor: null, fastest: null };
  return { ...row, strip: own.map((r) => ({ id: r.id, outcome: outcomeKey(r) })), form: recentForm(own) };
}

// Never a pick, so never worth listing: the starter cards and relics, and curses and statuses.
const NOT_PICKED = { cards: new Set(['Basic', 'Curse', 'Status', 'Quest']), relics: new Set(['Starter']) };

// What stayed in the decks that won: each card and relic with the number of winning runs that
// ended with it (once a run, however many copies), most first, ties in the game's order.
// Returns { wins, cards: [{ id, n }], relics: [{ id, n }] }, each list cut to its limit.
export function keptInWins(runs, character, catalog, { cards = 8, relics = 6 } = {}) {
  const wins = mine(runs, character).filter((r) => r.win);
  const count = (held, skip, order) => {
    const n = new Map();
    for (const run of wins) for (const id of new Set(held(run))) if (!skip(id)) n.set(id, (n.get(id) ?? 0) + 1);
    return [...n].map(([id, times]) => ({ id, n: times })).sort((a, b) => b.n - a.n || order(a, b));
  };
  return {
    wins: wins.length,
    cards: count((r) => r.deck ?? [], (id) => NOT_PICKED.cards.has(catalog?.cards?.[id]?.rarity), cardOrder(catalog)).slice(0, cards),
    relics: count((r) => r.relics ?? [], (id) => NOT_PICKED.relics.has(catalog?.relics?.[id]?.rarity), relicOrder(catalog)).slice(0, relics),
  };
}

// The fights that ended this character's runs most, with how often you met them: nemeses's
// { kind, id, kills, faced }, where kind is 'encounter' (a fight) or 'event'.
export function hardestFights(runs, character, { limit = 4 } = {}) {
  return nemeses(mine(runs, character)).slice(0, limit);
}

// Answers by need: for each of the five things a deck needs, your discoveries for it (combos, then
// traps, then lessons) and then the guide's standard answers (foes.json answers[character], most
// dependable first). lack: lackCounts(runs, character) from needs.js; with it, each need says how
// many losses lacked it and the worst gap comes first (ties in the game's order). The route
// group holds the lessons about choices on the map. twists: the standard answers to a fight's
// twists (Multi-enemy damage, Artifact and the rest) that the guide has for the character.
// Returns { needs: [{ key, label, question, finds, answers, lacked }], route: { key, label, finds },
// twists: [{ test, label, answers }], losses }.
export function answersByNeed({ notes = [], guide = null, character, lack = null }) {
  const standard = guide?.answers?.[character] ?? {};
  const answers = (test) => [...(standard[test] ?? [])].sort(byReliance);
  const groups = notesByNeed(notes, { character });
  const needs = groups.filter((g) => g.key !== ROUTE).map((g) => ({
    key: g.key, label: g.label, question: g.question, finds: g.notes, answers: answers(g.key), lacked: lack ? lack.counts[g.key] ?? 0 : null,
  }));
  if (lack) needs.sort((a, b) => b.lacked - a.lacked);
  const route = groups.find((g) => g.key === ROUTE);
  return {
    needs,
    route: { key: route.key, label: route.label, finds: route.notes },
    twists: TEST_KEYS.filter((test) => !TESTS[test].axis && standard[test]?.length).map((test) => ({ test, label: TESTS[test].label, answers: answers(test) })),
    losses: lack ? lack.losses : null,
  };
}
