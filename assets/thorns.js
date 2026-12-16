// Thorns math for one fight: how much a counter's Thorns hits back before your turn N, so you know
// how much damage is left for you to deal by then. Read from the monster's move order (moveTable),
// so it follows the game data. Pure: the counter row draws it (foe-details.js counterRow), for a
// counter with "thorns": { amount, by } in foes.json, where amount is the Thorns you have from
// turn 1 and by is the turn of yours the fight should end on.
//
// Thorns hits back once for every hit of an attack, and the monster attacks after each of your
// turns, so before your turn 4 it has made 3 moves.
import { moveTable } from './foe-moves.js';
import { fightMonsters } from './foe-plan.js';

// The move a monster's first row makes on its turn t: its opening, then its loop; null where the
// order isn't known (a random pick, a start that depends on its place or is random, or a gap in
// the game data).
function stepOn(row, t) {
  if (row.start) return null;
  const at = row.opening.find((s) => s.turn === t);
  if (at) return at;
  if (row.loop === null || row.pool.length || !row.opening.length) return null;
  const n = row.opening.length;
  if (t - 1 < n || row.opening.some((s) => !s.turn)) return null;
  return row.opening[row.loop + ((t - 1 - row.loop) % (n - row.loop))] ?? null;
}

const hitsOf = (step) => (step.dmg !== null && step.dmg !== undefined ? step.hits ?? 1 : 0);

// { amount, by, turns: [{ turn, step, hits, dmg, total }], total, hp, left, each }: each of its
// moves before your turn `by` with the Thorns damage it takes, the sum, its HP (the top of its
// range), what is left for you, and that spread over your turns (rounded up). null for a fight of
// several monsters, or when the order isn't known that far.
export function thornsMath(foe, guide, facts, { amount, by } = {}) {
  const ids = fightMonsters(foe, facts);
  if (ids.length !== 1 || !(amount > 0) || !(by > 1)) return null;
  const row = moveTable(foe, guide, facts).find((r) => r.first && r.monster === ids[0]);
  const hp = facts.monsters[ids[0]].hp?.[1] ?? facts.monsters[ids[0]].hp?.[0] ?? null;
  if (!row || !hp) return null;
  const turns = [];
  let total = 0;
  for (let t = 1; t < by; t++) {
    const step = stepOn(row, t);
    if (!step) return null;
    const hits = hitsOf(step);
    total += hits * amount;
    turns.push({ turn: t, step, hits, dmg: hits * amount, total });
  }
  const left = Math.max(0, hp - total);
  return { amount, by, turns, total, hp, left, each: Math.ceil(left / by) };
}
