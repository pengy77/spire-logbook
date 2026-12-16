// Discoveries: what real runs taught, written by hand in data/notebook.json. Combos that
// win runs, traps that end them, and lessons: a belief a run proved wrong. These are the
// rules shared by the Discoveries page, the run page and the tests; nothing here touches
// the page.
//
// A combo's or trap's pieces come in groups, and each group means "any one of these". A run
// held the interaction when its final deck and relics have at least one piece from every
// group. In a trap, the last group is what breaks the build. A lesson is about a decision,
// not a deck, so it belongs only to the run it came from.
//
// Any note can say where it was learned: "from": { "run": "<run id>", "floor": <n> }.
//
// "math" is one row of steps, or a list of rows, { "label": "...", "steps": [...] }, when a
// number is worked out one effect at a time. A step can open with "op": "+" or "×"; a step
// marked "result" follows an "=", and one marked "vs" is compared with the step before.
//
// Every note says what it answers, "need": one of the five things a deck needs (the Build tab's
// ratings: fd Damage, fb Block, sd Scaling damage, sb Scaling block, mo Draw & energy), or
// "route" when the lesson is a choice on the map, not a card problem. Discoveries are grouped by
// it, and a character's page lists them under its Answers by need.
import { AXES } from './build.js';

export const KINDS = ['combo', 'trap', 'lesson'];
export const MATH_OPS = ['+', '×'];

export const ROUTE = 'route';
// The question each need answers, in a player's words (Discoveries and a character's page).
export const QUESTION = {
  fd: 'Kill a fight before it hurts you',
  fb: 'Take a big hit',
  sd: "Keep up with a boss's HP",
  sb: 'Outlast attacks that keep growing',
  mo: 'Momentum: do more each turn',
};
export const NEED_GROUPS = [
  ...AXES.map((a) => ({ key: a.key, label: a.label, question: QUESTION[a.key] })),
  { key: ROUTE, label: 'Choices & route', question: null },
];
export const NOTE_NEEDS = NEED_GROUPS.map((g) => g.key);
// A note's group. The tests make every note name one; an unknown one reads as a choice.
export const needOfNote = (note) => (NOTE_NEEDS.includes(note?.need) ? note.need : ROUTE);

export function mathRows(note) {
  const math = note.math ?? [];
  if (!math.length) return [];
  return math.every((row) => Array.isArray(row?.steps)) ? math : [{ steps: math }];
}

// The pieces a find's row pictures (find-row.js). A group of pieces means "any one of these": up
// to two of each stand for it, the second after a "/". Groups join with "+", except a trap's last
// group, what breaks the rest, which joins with "✕". The row holds at most four pieces, so they stay
// big enough to recognise: every group gets one first (a trap's breaker always among them), then a
// second, in order, while there is room. left: how many the row leaves for the open find to show.
const PER_GROUP = 2;
export const MAX_PIECES = 4;
export function findPieces(note) {
  const all = (note.pieces ?? []).filter((g) => g.items?.length);
  const breakerAt = note.kind === 'trap' && all.length > 1 ? all.length - 1 : -1;
  const firsts = all.map((g, i) => i);
  // More groups than room: the first ones, and a trap's breaker in the last place.
  const shown = all.length <= MAX_PIECES ? firsts
    : breakerAt < 0 ? firsts.slice(0, MAX_PIECES) : [...firsts.slice(0, MAX_PIECES - 1), breakerAt];
  const take = shown.map(() => 1);
  let room = MAX_PIECES - take.length;
  shown.forEach((gi, k) => {
    const extra = Math.min(PER_GROUP, all[gi].items.length) - 1;
    if (room > 0 && extra > 0) { take[k] += 1; room -= 1; }
  });
  const items = [];
  const signs = [];
  shown.forEach((gi, k) => all[gi].items.slice(0, take[k]).forEach((p, j) => {
    items.push(p);
    signs.push(j ? '/' : k ? (gi === breakerAt ? '✕' : '+') : null);
  }));
  const total = all.reduce((n, g) => n + g.items.length, 0);
  return { items, signs, left: total - items.length };
}

const idOf = (x) => (typeof x === 'string' ? x : x?.id);
const pieceId = (p) => p.card ?? p.relic;

export function pieceGroups(note) {
  return (note.pieces ?? []).map((g) => (g.items ?? []).map(pieceId).filter(Boolean)).filter((g) => g.length);
}

// run: an index entry (deck and relics as ids) or a run file (as objects); both work.
export function hasInteraction(note, run) {
  if (note.kind === 'lesson') return false;
  if (note.character && run.character !== note.character) return false;
  const held = new Set([...(run.deck ?? []), ...(run.relics ?? [])].map(idOf));
  const groups = pieceGroups(note);
  return groups.length > 0 && groups.every((g) => g.some((id) => held.has(id)));
}

// The notes a card or relic is one of the pieces of.
export const notesWith = (notes, id) => notes.filter((note) => pieceGroups(note).some((g) => g.includes(id)));

export const learnedIn = (note, run) => note.from?.run != null && String(note.from.run) === String(run.id);

export const runsWith = (note, runs) => runs.filter((run) => hasInteraction(note, run));
// For a run page: the notes learned in this run, then the interactions its deck held.
export const notesIn = (run, notes) => [
  ...notes.filter((note) => learnedIn(note, run)),
  ...notes.filter((note) => !learnedIn(note, run) && hasInteraction(note, run)),
];

// Newest first. New notes go at the end of the file, so on the same day the later one leads.
export function newestFirst(notes) {
  return notes
    .map((note, i) => ({ note, i }))
    .sort((a, b) => String(b.note.added ?? '').localeCompare(String(a.note.added ?? '')) || b.i - a.i)
    .map(({ note }) => note);
}

// Combos, then traps, then lessons, newest first within each: what wins runs before what ends them.
export function inKindOrder(notes) {
  const rank = (note) => (KINDS.includes(note.kind) ? KINDS.indexOf(note.kind) : KINDS.length);
  return newestFirst(notes).sort((a, b) => rank(a) - rank(b));
}

// The notes under each need, in NEED_GROUPS order (the five needs, then route), every group
// listed even when it holds none. character: only that character's notes, and any written for
// every character. Each group is { key, label, notes }.
export function notesByNeed(notes, { character = '' } = {}) {
  const mine = notes.filter((note) => !character || !note.character || note.character === character);
  return NEED_GROUPS.map((group) => ({ ...group, notes: inKindOrder(mine.filter((note) => needOfNote(note) === group.key)) }));
}

// The order of Discoveries' groups: the ones holding finds first, then the need your losses lacked
// most (lack: lackCounts' { counts }; the route group lacks nothing), then the game's order.
export function orderGroups(groups, lack = null) {
  const lacked = (g) => lack?.counts?.[g.key] ?? -1;
  const held = (g) => (g.notes.length ? 1 : 0);
  return groups.map((g, i) => ({ g, i }))
    .sort((a, b) => held(b.g) - held(a.g) || lacked(b.g) - lacked(a.g) || a.i - b.i)
    .map(({ g }) => g);
}
