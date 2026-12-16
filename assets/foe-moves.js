// A fight's moves as a table: one row per monster (or per phase, or per monster of a group), its
// moves in the order it uses them, the turn each falls on where the order is known, the loop it
// repeats, and each random move's chance where the game lists it. Read from the game's move graph
// (foe-facts.json) and the guide's own cycle when it has one (foes.json), through foe-plan.js's
// rows. Pure: the monster's page draws the table, and the intent icons read moveKind.
import { fightMonsters, fightRows, rowExtras, rowOdds, rowTurns } from './foe-plan.js';

// The parts of a move's intent, as the game writes it: "Attack + Defend" is ['attack', 'defend'].
export const intentParts = (move) => String(move?.intent ?? '').toLowerCase().split('+').map((s) => s.trim());

// The intent a move shows, by the first thing it does: attack, block, heal, buff, debuff, status,
// summon, escape, stun, sleep, or unknown.
export function moveKind(move) {
  if (!move) return 'unknown';
  const parts = intentParts(move);
  if (move.dmg !== null && move.dmg !== undefined) return 'attack';
  if (move.block) return 'block';
  if (move.heal) return 'heal';
  for (const kind of ['buff', 'debuff', 'status', 'summon', 'escape', 'stun', 'sleep']) if (parts.includes(kind)) return kind;
  return 'unknown';
}

// The number on a move's intent: its damage ("12×2" for several hits), its Block, or its heal.
export function moveNumber(move, kind = moveKind(move)) {
  if (kind === 'attack') return `${move.dmg}${move.hits > 1 ? `×${move.hits}` : ''}`;
  if (kind === 'block') return String(move.block);
  if (kind === 'heal') return String(move.heal);
  return '';
}

// How a row reads: in a known order (predictable), at random with the game's odds (chances), at
// random without them (random), or with the order not known (unknown).
function rowRead(row, facts) {
  if (row.random) return rowOdds(row, facts) ? 'chances' : 'random';
  return row.unknown ? 'unknown' : 'predictable';
}

// One move of a row: what the monster does and when. turn: the turn it falls on, or null;
// chance: 0 to 1 for a random move with known odds; repeat: the rule its odds keep (never twice in
// a row, once a fight). A move the facts don't list keeps its id and reads unknown.
function step(id, move, { turn = null, odds = null } = {}) {
  const kind = moveKind(move);
  return {
    id,
    name: move?.name ?? null,
    intent: move?.intent ?? null,
    kind,
    number: move ? moveNumber(move, kind) : '',
    dmg: move?.dmg ?? null,
    hits: move?.hits ?? null,
    block: move?.block ?? null,
    heal: move?.heal ?? null,
    effects: move?.effects ?? [],
    turn,
    chance: odds?.chance ?? null,
    repeat: odds?.repeat ?? null,
  };
}

// The table, a row each: { monster, name, label, first, read, start, starts, opening, pool,
// poolRule, loop, loopFrom, also, note }.
// - label: the row's own name when it isn't the monster's ("At 150 HP", "Followers"), else null.
// - first: the monster's first row, so its turns count from T1; a later row is a later phase.
// - start: null when opening[0] is turn 1, else 'place' (each one's first move depends on its
//   place in the fight: starts, [{ at, step }], step null for a random pick), 'random' (anywhere
//   in its loop) or 'unknown'.
// - opening: the moves in a known order, each with its turn; pool: after them, the moves it picks
//   from at random or in an order not known, once each, with their chances where the game lists
//   them and then, the moves that always follow that pick; poolRule: the repeat rule they all
//   share, if any.
// - loop: the index in opening it repeats from, or null; loopFrom: "T1", or the move's name where
//   the turns aren't known.
// - also: on a monster's last row, its moves no row places (outside its usual order).
export function moveTable(foe, guide, facts) {
  const rows = fightRows(foe, guide, facts);
  const placed = new Map();
  rows.forEach((r) => placed.set(r.monster, new Set([...(placed.get(r.monster) ?? []), ...r.moves, ...rowExtras(r)])));
  const lastRow = new Map(rows.map((r, i) => [r.monster, i]));
  const seen = new Set();
  return rows.map((row, i) => {
    const m = facts.monsters?.[row.monster] ?? null;
    const move = (id) => m?.moves?.[id] ?? null;
    const first = !seen.has(row.monster);
    seen.add(row.monster);
    const turns = rowTurns(row, first);
    const shuffled = Boolean(row.random || row.unknown);
    const lead = shuffled ? row.opening ?? 0 : row.moves.length;
    const odds = rowOdds(row, facts);
    const opening = row.moves.slice(0, lead).map((id, k) => step(id, move(id), { turn: turns[k] }));
    const then = (id) => (row.then?.[id] ?? []).map((next) => step(next, move(next)));
    const pool = shuffled ? [...new Set(row.moves.slice(lead))].map((id) => ({ ...step(id, move(id), { odds: odds?.[id] ?? null }), then: then(id) })) : [];
    const rules = [...new Set(pool.map((s) => s.repeat))];
    const loop = !shuffled && row.loop !== null && row.loop !== undefined ? row.loop : null;
    // Moves no row places, once each by name (a second Precise Smash is the same move).
    const placedNames = new Set([...(placed.get(row.monster) ?? [])].map((id) => move(id)?.name));
    const also = lastRow.get(row.monster) === i
      ? Object.keys(m?.moves ?? {}).filter((id) => !placed.get(row.monster).has(id) && !placedNames.has(m.moves[id].name)).map((id) => step(id, move(id)))
      : [];
    const named = row.label && row.label.toLowerCase() !== m?.name?.toLowerCase();
    return {
      monster: row.monster,
      name: m?.name ?? null,
      label: named ? row.label : null,
      first,
      read: rowRead(row, facts),
      start: Array.isArray(row.start) ? 'place' : row.start ?? null,
      starts: Array.isArray(row.start) ? row.start.map((s) => ({ at: s.at, step: s.move ? step(s.move, move(s.move)) : null })) : [],
      opening,
      pool,
      poolRule: pool.length && rules.length === 1 ? rules[0] : null,
      loop,
      loopFrom: loop === null ? null : first && !row.start ? `T${loop + 1}` : move(row.moves[loop])?.name ?? null,
      also,
      note: row.note ?? null,
    };
  });
}

// Whether a fight's table has rows for more than one monster, so each row should name its monster.
export const isGroup = (foe, facts) => fightMonsters(foe, facts).length > 1;

// ---- A power's words --------------------------------------------------------------------------

// The game's text for a power, with this fight's amount in it. The text the game data gives was
// filled in with the power's default numbers, or left with a gap where a number goes ("Increases
// attack damage by .", "it gains Strength."). Where the default number stands in the text for the
// amount, the amount replaces it (Vantom's Slippery 9: "The next 9 times", not "The next 2 times").
// Which number that is comes from the game's own templates (the Spire Codex's description_raw),
// or, for a power whose template isn't listed, from what the power does (Enrage, Constrict, Vital
// Spark). A number the amount doesn't stand for (Slippery's "loses 1 HP") is left alone.
const plural = (n, one, many) => (n === 1 ? one : many);
const AMOUNT_IN = {
  SLIPPERY: [/\bThe next \d+ times\b/, (n) => `The next ${plural(n, 'time', `${n} times`)}`],
  ASLEEP: [/\bafter \d+ turns\b/, (n) => plural(n, 'next turn', `after ${n} turns`)],
  ESCAPE_ARTIST: [/\bafter \d+ turns\b/, (n) => plural(n, 'this turn', `after ${n} turns`)],
  TANGLED: [/\bfor \d+ turns\b/, (n) => plural(n, 'this turn', `for ${n} turns`)],
  ENRAGE: [/\bgains \d+ Strength\b/, (n) => `gains ${n} Strength`],
  CONSTRICT: [/\btake \d+ damage\b/, (n) => `take ${n} damage`],
  VITAL_SPARK: [/\bTainted \d+\b/, (n) => `Tainted ${n}`],
};
// Gaps where the amount goes, in any power's text.
const GAPS = [
  [/ (by|to) \./, (n, m) => ` ${m[1]} ${n}.`],
  [/\b(gain|gains|deal|deals) (Block|Strength|damage)\b/i, (n, m) => `${m[1]} ${n} ${m[2]}`],
  [/\bfor turns\b/, (n) => `for ${n} ${plural(n, 'turn', 'turns')}`],
  [/\breaches or below\b/, (n) => `reaches ${n} or below`],
  [/\bmore than HP\b/, (n) => `more than ${n} HP`],
  [/\blose Max HP\b/, (n) => `lose ${n} Max HP`],
  [/\bdeals additional damage\b/, (n) => `deals ${n} additional damage`],
  [/\bThe first cards\b/, (n) => `The first ${n} cards`],
  [/\bdamage times\b/, (n) => `damage ${n} ${plural(n, 'time', 'times')}`],
];
// id: the power; facts: foe-facts.json; amount: this fight's; own: the monster's own copy of the
// text, when the game data gives one.
export function powerText(id, facts, amount = null, own = null) {
  const text = own ?? facts?.powers?.[id]?.text ?? '';
  if (amount === null || amount === undefined) return text.replace(/ (by|to) \./, '.');
  const n = Math.abs(amount);
  let out = text;
  const rule = AMOUNT_IN[id];
  if (rule) out = out.replace(rule[0], () => rule[1](n));
  for (const [gap, fill] of GAPS) out = out.replace(gap, (...m) => fill(n, m));
  return out;
}
