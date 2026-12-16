// The Monsters tab: every fight, sorted into kinds (bosses, elites, hard and easy pool, event
// fights) and acts, and for bosses and elites what each tests and how to counter it, by
// character. Pure functions over the guide (docs/data/foes.json, written by hand), the fight
// facts (docs/data/foe-facts.json, from scripts/foe-facts.mjs) and your runs. The page is in
// view-foes.js.
import { AXES } from './build.js';
import { collectFoes } from './collection-stats.js';
import { inKindOrder } from './discoveries.js';
import { CHARACTERS, FIGHT_KINDS, GAME_ORDER, ZONES, ZONE_ACT, fightOrder } from './order.js';
import { countable } from './stats.js';

// Acts and zones are the game's order (order.js); the Monsters and Events tabs ask for them here.
export { ZONES, ZONE_ACT };

// What a fight can test. The first five are the Build tab's five ratings, so a fight's
// tests line up with how your deck stood going in. Multi-enemy damage is the question a fight of
// several enemies asks: hitting all of them at once. The rest are twists that change how you
// have to play.
export const TESTS = {
  ...Object.fromEntries(AXES.map((a) => [a.key, { label: a.label, short: a.short ?? a.label, axis: true }])),
  aoe: { label: 'Multi-enemy damage', short: 'Multi-enemy dmg' },
  skills: { label: 'Punishes Skills', short: 'Punishes Skills' },
  cap: { label: 'Caps your damage', short: 'Caps damage' },
  junk: { label: 'Clogs your deck', short: 'Clogs deck' },
  artifact: { label: 'Shrugs off debuffs', short: 'Shrugs off debuffs' },
  hand: { label: 'Messes with your hand', short: 'Messes with hand' },
};
export const TEST_KEYS = Object.keys(TESTS);
export const AXIS_KEYS = TEST_KEYS.filter((k) => TESTS[k].axis);

// The kinds of fight, in the order the climb meets them (order.js): the easy pool is an act's
// first few hallway fights, the hard pool the rest, then elites and the boss.
const KIND_NAMES = {
  easy: { label: 'Easy pool', one: 'Easy' },
  hard: { label: 'Hard pool', one: 'Hard' },
  elite: { label: 'Elites', one: 'Elite' },
  boss: { label: 'Bosses', one: 'Boss' },
  event: { label: 'Event fights', one: 'Event' },
};
export const KINDS = FIGHT_KINDS.map((key) => ({ key, ...KIND_NAMES[key] }));
export const KIND_KEYS = KINDS.map((k) => k.key);

// Without fight facts, the encounter id says which pool: TOADPOLES_WEAK is the easy pool.
export function kindFromId(id, fightKind = null) {
  if (/_BOSS$/.test(id) || fightKind === 'boss') return 'boss';
  if (/_ELITE$/.test(id) || fightKind === 'elite') return 'elite';
  if (/_WEAK$/.test(id)) return 'easy';
  if (/_EVENT/.test(id)) return 'event';
  return 'hard';
}

// Every fight, in the order the climb meets them: by zone, then easy, hard, elite, boss, then
// name. Event fights belong to no zone and come last.
export function foeList(facts) {
  return Object.entries(facts?.encounters ?? {}).map(([id, e]) => ({ id, ...e })).sort(fightOrder);
}

// The Monsters wall: every fight the facts know, plus any you fought that they don't, each with
// your record against it. runs: already narrowed to one character, or not.
export function monsterEntries(facts, runs, names = null) {
  const stats = new Map(collectFoes(runs).map((f) => [f.id, f]));
  const list = foeList(facts);
  for (const [id, f] of stats) {
    if (facts?.encounters?.[id]) continue;
    list.push({ id, name: names?.encounter(id) ?? id, kind: kindFromId(id, f.kind), act: null, zone: null, monsters: [] });
  }
  return list.map((foe) => ({ ...foe, stats: stats.get(foe.id) ?? null })).sort(fightOrder);
}

// The Monsters wall's search: the fight's name or any of its monsters' (the rail's filters are
// monsterFacets in facets.js).
export function foeMatches(foe, query, facts = null) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [foe.name, ...(foe.monsters ?? []).map((m) => facts?.monsters?.[m]?.name)].some((n) => n && n.toLowerCase().includes(q));
}

// How the wall can be sorted. The game's order comes first and is the default: Act 1 to 3,
// and in each the easy pool, hard pool, elites and boss, fought or not. The others rank what
// you have fought by your numbers, with what you haven't met after it in the game's order.
// Old links to "climb" mean the game's order.
export const FOE_SORTS = [
  GAME_ORDER,
  { key: 'avg', label: 'Hits hardest', by: (s) => s.avgDmg },
  { key: 'n', label: 'Most fought', by: (s) => s.n },
  { key: 'worst', label: 'Worst single fight', by: (s) => s.worst },
  { key: 'kills', label: 'Killed you most', by: (s) => s.killedYou },
];
export const foeSortKey = (key) => (key === 'climb' ? GAME_ORDER.key : FOE_SORTS.find((s) => s.key === key)?.key ?? GAME_ORDER.key);

export function sortFoes(entries, sortKey) {
  const sort = FOE_SORTS.find((s) => s.key === foeSortKey(sortKey));
  if (!sort.by) return { sort, met: [...entries].sort(fightOrder), unmet: [] };
  const met = entries.filter((f) => f.stats).sort((a, b) => sort.by(b.stats) - sort.by(a.stats) || fightOrder(a, b));
  const unmet = entries.filter((f) => !f.stats).sort(fightOrder);
  return { sort, met, unmet };
}

// ---- What the guide says ------------------------------------------------------------

export const guideFor = (guide, foeId) => guide?.foes?.[foeId] ?? {};

// Two ways to beat a boss or elite, each with its own plan and the tests it asks: the way most
// decks do it, and another for a deck that can't (block until Stone Calendar fires instead of
// racing the Decimillipede). foes.json "ways", conventional first. A counter, bad card or weak
// spot names its way; one that doesn't belongs to the conventional one.
export const WAYS = {
  main: { label: 'Conventional', tip: 'How most decks beat it' },
  alt: { label: 'Unconventional', tip: 'Another way, for a deck that can\'t do the usual' },
};
export const WAY_KEYS = Object.keys(WAYS);
export const wayOf = (entry) => entry?.way ?? WAY_KEYS[0];
export const waysFor = (guide, foeId) => guideFor(guide, foeId).ways ?? [];
// The fight in one line, for its title: the conventional way's plan.
export const planLine = (guide, foeId) => waysFor(guide, foeId)[0]?.plan ?? null;
// Every test the fight asks, either way, once each, conventional way first.
export const testsOf = (guide, foeId) => [...new Set(waysFor(guide, foeId).flatMap((w) => w.tests.map((t) => t.test)))];
export const countersFor = (guide, foeId, character) => guideFor(guide, foeId).counters?.[character] ?? [];
export const avoidFor = (guide, foeId, character) => guideFor(guide, foeId).avoid?.[character] ?? [];
// Where a character is naturally weak (or strong) against a fight's test: { test, tone, why }.
export const matchupFor = (guide, foeId, character) => guideFor(guide, foeId).matchup?.[character] ?? [];

// How far a counter can be trusted, as a rule of thumb. "rely" on a counter or answer.
export const RELY = {
  solid: { rank: 0, bars: 3, label: 'Reliable', tip: 'Does the job the turn you draw it' },
  setup: { rank: 1, bars: 2, label: 'Needs setup', tip: 'Needs another piece, or a few turns, first' },
  risky: { rank: 2, bars: 1, label: 'Risky', tip: 'Only works if it comes together fast' },
};
export const RELY_KEYS = Object.keys(RELY);
const relyRank = (entry) => RELY[entry.rely]?.rank ?? RELY_KEYS.length;
// The order counters and answers are listed in: the most dependable first, and your own calls
// before Claude's drafts among equals. Compares two guide entries.
export const byReliance = (a, b) => relyRank(a) - relyRank(b) || Number(b.from === 'you') - Number(a.from === 'you');

// The character's standard answers for the tests this fight sets, in the fight's order.
export function answersFor(guide, foeId, character) {
  const answers = guide?.answers?.[character] ?? {};
  return testsOf(guide, foeId)
    .filter((test) => answers[test]?.length)
    .map((test) => ({ test, answers: answers[test] }));
}

// How to beat a fight, one character's version: each way with its plan, then a row per test it
// asks, each with that character's answers: the counters written for this fight first, then the
// character's standard answers to that test, unless a counter in any way already names every card
// in one, one of its cards is bad here, or an earlier way already shows it: a card is on the page
// once (two ways asking the same test showed Compact twice). A counter for a test the way leaves out gets a row of its own
// after the rest. The most dependable counters lead each row, and your own picks lead among
// equals. Ways: [{ way, call, rows }], call being the guide's way (its plan). Rows: { test, call,
// answers: [{ entry, kind }], bad: [entry], matchup }, where call is the guide's line on the test
// (null for an added row), kind is 'counter' or 'answer', bad lists the cards that are weak
// against this test, and matchup says if the character itself is naturally weak (or strong)
// against it.
export function planFor(guide, foeId, character) {
  const ways = waysFor(guide, foeId).map((w) => ({
    way: w.key, call: w, rows: w.tests.map((t) => ({ test: t.test, call: t, answers: [], bad: [], matchup: null })),
  }));
  if (!character) return ways;
  const rowFor = (entry) => {
    let way = ways.find((w) => w.way === wayOf(entry));
    if (!way) ways.push(way = { way: wayOf(entry), call: null, rows: [] });
    const test = entry.test ?? 'other';
    let row = way.rows.find((r) => r.test === test);
    if (!row) way.rows.push(row = { test, call: null, answers: [], bad: [], matchup: null });
    return row;
  };
  for (const entry of countersFor(guide, foeId, character)) rowFor(entry).answers.push({ entry, kind: 'counter' });
  for (const entry of avoidFor(guide, foeId, character)) rowFor(entry).bad.push(entry);
  for (const m of matchupFor(guide, foeId, character)) rowFor(m).matchup = m;
  const standard = guide?.answers?.[character] ?? {};
  const named = new Set(countersFor(guide, foeId, character).flatMap(pieceIds));
  const shown = new Set();
  for (const { way, rows } of ways) {
    const badHere = new Set(avoidFor(guide, foeId, character).filter((e) => wayOf(e) === way).flatMap(pieceIds));
    for (const row of rows) {
      for (const entry of standard[row.test] ?? []) {
        const ids = pieceIds(entry);
        if (shown.has(entry) || ids.every((id) => named.has(id)) || ids.some((id) => badHere.has(id))) continue;
        shown.add(entry);
        row.answers.push({ entry, kind: 'answer' });
      }
      row.answers.sort((a, b) => byReliance(a.entry, b.entry));
    }
  }
  return ways;
}

// The review keys of the drafts a fight's Counters tab shows for a character, each once:
// its ways, tests and matchups, the counters and cards not to count on, and the standard answers
// filling in for a missing counter (an answer's key has no fight in it, so a mark on it counts
// on every fight that shows it). The same rows beatPanel() in view-monster.js draws, so a tab's
// "n to check", the Monsters rail's count and Plans to check all agree with the page.
export function draftKeysIn(guide, foeId, character) {
  const keys = new Set();
  if (!character) return [];
  const add = (entry, parts) => { if (entry?.draft && entry.from !== 'you') keys.add(reviewKey(parts)); };
  for (const w of planFor(guide, foeId, character)) {
    const rows = w.rows.filter((r) => r.answers.length || r.call || r.bad.length);
    if (!w.call && !rows.length) continue;
    if (w.call?.plan) add(w.call, ['way', foeId, w.way]);
    for (const m of rows.map((r) => r.matchup).filter(Boolean)) add(m, ['matchup', foeId, character, wayOf(m), m.test]);
    for (const row of rows) {
      if (!row.answers.length && !row.call) continue;
      if (row.call) add(row.call, ['test', foeId, w.way, row.test]);
      for (const { entry, kind } of row.answers) {
        add(entry, kind === 'answer' ? ['answer', character, row.test, entryKey(entry)] : [kind, foeId, character, wayOf(entry), entryKey(entry)]);
      }
    }
    for (const entry of rows.flatMap((r) => r.bad)) add(entry, ['avoid', foeId, character, wayOf(entry), entryKey(entry)]);
  }
  return [...keys];
}

// The bosses and elites a discovery is a counter for, and the tests it is a standard answer to,
// from the "note" on counters and answers.
export function countersWithNote(guide, noteId) {
  const foes = [];
  for (const [foeId, g] of Object.entries(guide?.foes ?? {})) {
    for (const [character, list] of Object.entries(g.counters ?? {})) {
      for (const entry of list) if (entry.note === noteId) foes.push({ foeId, character, way: wayOf(entry), test: entry.test, entry });
    }
  }
  const tests = [];
  for (const [character, byTest] of Object.entries(guide?.answers ?? {})) {
    for (const [test, list] of Object.entries(byTest)) if (list.some((e) => e.note === noteId)) tests.push({ character, test });
  }
  return { foes, tests };
}

// Where a card or relic shows up in the guide, for its own page: the bosses and elites it is a
// counter for, the tests it is a standard answer to, and the fights where it is bad. A piece
// counts when it is one of an entry's items or one of the "plus" pieces it needs.
export function guideUsesOf(guide, id) {
  const has = (entry) => pieceIds(entry).includes(id) || (entry.plus ? pieceIds(entry.plus).includes(id) : false);
  const counters = [];
  const avoid = [];
  for (const [foeId, g] of Object.entries(guide?.foes ?? {})) {
    for (const [character, list] of Object.entries(g.counters ?? {})) {
      for (const entry of list) if (has(entry)) counters.push({ foeId, character, test: entry.test ?? null, entry });
    }
    for (const [character, list] of Object.entries(g.avoid ?? {})) {
      for (const entry of list) if (has(entry)) avoid.push({ foeId, character, test: entry.test ?? null, entry });
    }
  }
  const answers = [];
  for (const [character, byTest] of Object.entries(guide?.answers ?? {})) {
    for (const [test, list] of Object.entries(byTest)) {
      for (const entry of list) if (has(entry)) answers.push({ character, test, entry });
    }
  }
  const byRely = (a, b) => relyRank(a.entry) - relyRank(b.entry);
  return { counters: counters.sort(byRely), answers: answers.sort(byRely), avoid };
}

// The discoveries about a fight, for its page: a note that pictures one of its monsters, any note
// a counter for it links to (whichever character's counter), and, given the run index, a note
// learned in a run this fight ended. Combos, then traps, then lessons (inKindOrder). foe: a fight
// with its monsters, from foeList or monsterEntries.
export function notesForFoe(notes, guide, foe, runs = []) {
  const monsters = new Set(foe?.monsters ?? []);
  const linked = new Set(Object.values(guideFor(guide, foe?.id).counters ?? {}).flat().map((entry) => entry.note).filter(Boolean));
  const ended = new Set(runs.filter((r) => !r.win && r.killedBy?.kind === 'encounter' && r.killedBy.id === foe?.id).map((r) => String(r.id)));
  return inKindOrder(notes.filter((note) => monsters.has(note.monster) || linked.has(note.id) || (note.from?.run != null && ended.has(String(note.from.run)))));
}

export const characterHasGuide =(guide, character) => Object.values(guide?.foes ?? {}).some((f) => f.counters?.[character]?.length)
  || Boolean(guide?.answers?.[character]);

const pieceId = (p) => p.card ?? p.relic;
export const pieceIds = (entry) => (entry.items ?? []).map(pieceId);
export const entryKey = (entry) => pieceIds(entry).join('+') + (entry.plus ? `&${pieceIds(entry.plus).join('+')}` : '');

// A deck holds an entry when it has one of its pieces, and also one of its "plus" pieces
// when it has them (Pagestorm needs an Ethereal card to draw).
export function holds(entry, owned) {
  const any = (list) => list.some((id) => owned.has(id));
  return any(pieceIds(entry)) && (!entry.plus || any(pieceIds(entry.plus)));
}

// ---- Your fights --------------------------------------------------------------------

// Every time you fought this, from the run index. A fight is fatal when it ended the run.
export function foeFights(runs, foeId, character = null) {
  const out = [];
  for (const run of countable(runs)) {
    if (character && run.character !== character) continue;
    (run.fights ?? []).forEach((fight, i) => {
      if (fight.id !== foeId) return;
      const fatal = !run.win && !run.abandoned && i === run.fights.length - 1 && run.killedBy?.id === fight.id;
      out.push({ runId: run.id, character: run.character, start: run.start, floor: fight.floor, dmg: fight.dmg, turns: fight.turns, fatal, win: run.win });
    });
  }
  return out.sort((a, b) => b.start - a.start);
}

const mean = (list) => (list.length ? list.reduce((s, x) => s + x, 0) / list.length : null);

export function record(fights) {
  if (!fights.length) return { n: 0, avg: null, deaths: 0, best: null, worst: null };
  const byDmg = [...fights].sort((a, b) => Number(a.fatal) - Number(b.fatal) || a.dmg - b.dmg);
  return {
    n: fights.length,
    avg: mean(fights.map((f) => f.dmg)),
    deaths: fights.filter((f) => f.fatal).length,
    best: byDmg[0],
    worst: byDmg.at(-1),
  };
}

// Your record against a fight for its page: over every character, each character's in the game's
// order (all six, so a page can show who never met it), and the last few fights, newest first.
// A record is record()'s { n, avg, deaths, best, worst }; a fight is foeFights's.
export function foeRecords(runs, foeId, { recent = 5 } = {}) {
  const fights = foeFights(runs, foeId);
  return {
    all: record(fights),
    byCharacter: CHARACTERS.map((character) => ({ character, ...record(fights.filter((f) => f.character === character)) })),
    recent: fights.slice(0, recent),
  };
}

// Whose plan a fight's page (and its peek) opens on when the address picks no one: the character
// you fought it with most (the first in the game's order on a tie), else the first the guide has
// counters for, else the first character. records: foeRecords(...).
export function defaultCharacter(records, guide, foeId) {
  const most = (records?.byCharacter ?? []).reduce((best, c) => (c.n > (best?.n ?? 0) ? c : best), null);
  return most?.character ?? CHARACTERS.find((c) => countersFor(guide, foeId, c).length) ?? CHARACTERS[0];
}

// fights carry `owned`: the set of card and relic ids held going in (see view-foes.js).
export function compare(fights, entry) {
  const withIt = fights.filter((f) => holds(entry, f.owned));
  const without = fights.filter((f) => !holds(entry, f.owned));
  return {
    with: { n: withIt.length, avg: mean(withIt.map((f) => f.dmg)), deaths: withIt.filter((f) => f.fatal).length },
    without: { n: without.length, avg: mean(without.map((f) => f.dmg)), deaths: without.filter((f) => f.fatal).length },
  };
}

// fights carry `ratings`: the Build tab's rating on each axis going in, or null.
export function axisSplit(fights, axis) {
  const side = (rating) => {
    const list = fights.filter((f) => f.ratings?.[axis] === rating);
    return { n: list.length, avg: mean(list.map((f) => f.dmg)) };
  };
  return { strong: side('strong'), fair: side('fair'), weak: side('weak') };
}

// Enough fights on both sides to show a comparison at all.
export const MIN_SIDE = 2;
export const comparable = (a, b) => a.n >= MIN_SIDE && b.n >= MIN_SIDE;

// Cards that kept showing up when the fight went well and not when it went badly. A hint
// from a handful of fights, not proof. Needs at least 4 fights; starter cards are skipped.
export function bestFightCards(fights, { skip = () => false, limit = 6 } = {}) {
  if (fights.length < 4) return [];
  const ranked = [...fights].sort((a, b) => Number(a.fatal) - Number(b.fatal) || a.dmg - b.dmg);
  const half = Math.floor(ranked.length / 2);
  const best = ranked.slice(0, half);
  const worst = ranked.slice(-half);
  const ids = new Set(best.flatMap((f) => [...(f.cards ?? [])]));
  const out = [];
  for (const id of ids) {
    if (skip(id)) continue;
    const inBest = best.filter((f) => f.cards.has(id)).length;
    const inWorst = worst.filter((f) => f.cards.has(id)).length;
    if (inBest >= 2 && inBest - inWorst >= 2) out.push({ id, inBest, inWorst, of: half });
  }
  return out.sort((a, b) => (b.inBest - b.inWorst) - (a.inBest - a.inWorst) || b.inBest - a.inBest).slice(0, limit);
}

// ---- Your review of the drafts ------------------------------------------------------
// Drafts get a keep or drop mark, kept in this browser. "Copy for Claude" turns the marks
// into a message, and the guide is updated from it.

export const REVIEW_STORE = 'spire-logbook:foe-review:v1';

export function reviewKey(parts) {
  return parts.filter((p) => p !== undefined && p !== null && p !== '').join('|');
}

// marks: { key: 'keep' | 'drop' }, labels: { key: { foe, what } }
export function reviewText(marks, labels, character) {
  const rows = Object.entries(marks).filter(([key, mark]) => labels[key] && (mark === 'keep' || mark === 'drop'));
  if (!rows.length) return '';
  const byFoe = new Map();
  for (const [key, mark] of rows) {
    const { foe, what } = labels[key];
    if (!byFoe.has(foe)) byFoe.set(foe, { keep: [], drop: [] });
    byFoe.get(foe)[mark].push(what);
  }
  const lines = [`Bosses & Elites review${character ? ` (${character})` : ''}:`];
  for (const [foe, { keep, drop }] of byFoe) {
    const parts = [];
    if (keep.length) parts.push(`keep ${keep.join('; ')}`);
    if (drop.length) parts.push(`drop ${drop.join('; ')}`);
    lines.push(`- ${foe}: ${parts.join(' · ')}`);
  }
  return lines.join('\n');
}
