// A run told act by act, for its page (view-run.js): where the HP went and where it came back
// from, the closest shave and what got you through it, the engines and how each was built, and
// what else you took. Pure data, no page: the tests run it on real runs.
//
// A run file records HP between floors only (hpBefore, dmg, healed, hp), so a floor's low point
// is hpBefore, plus what healed you as the fight began (Pantograph, Blood Vial…), less its damage:
// the rest of its heals are taken to come at its end. A fight that healed you midway some other way
// can cost more than you went in with; one you lived through counts as 1 (see lowRange).
import { mathRows, learnedIn } from './discoveries.js';
import { roomKind } from './nodes.js';
import { relicsAtFloor } from './timeline.js';

const COMBAT = new Set(['monster', 'elite', 'boss']);
const isFight = (f) => COMBAT.has(roomKind(f));
const maxOf = (f) => f.maxHpBefore || f.maxHp || 0;

// The relics you held going into floor n, as ids, those you later lost included (run.relics lists
// only what you ended with). A lost relic no floor gave you is one you started with.
export function relicsHeld(run, n) {
  const held = new Set(relicsAtFloor(run, n - 1).map((r) => r.id));
  for (const f of run.floors) {
    if (f.n < n) continue;
    for (const id of f.relicsRemoved ?? []) {
      const got = run.floors.find((g) => g.n <= f.n && (g.relicsOffered ?? []).some((r) => r.id === id && r.picked));
      if ((got?.n ?? 0) < n) held.add(id);
    }
  }
  return held;
}

// ---- HP lost ---------------------------------------------------------------------------------

// What took HP, in the order the lists show them: elites and bosses are the fights you choose or
// can't skip, so they lead.
export const LOST_KINDS = ['elite', 'boss', 'monster', 'event', 'other'];

function lostKind(f) {
  const kind = roomKind(f);
  return COMBAT.has(kind) || kind === 'event' ? kind : 'other';
}

// The act's HP lost, by kind of room: [{ kind, total, floors: [floor] }], biggest hit first within
// a kind (a boss's in floor order), kinds with nothing left out.
export function lostIn(floors) {
  return LOST_KINDS.map((kind) => {
    const hit = floors.filter((f) => f.dmg > 0 && lostKind(f) === kind)
      .sort((a, b) => (kind === 'boss' ? a.n - b.n : b.dmg - a.dmg || a.n - b.n));
    return { kind, total: hit.reduce((s, f) => s + f.dmg, 0), floors: hit };
  }).filter((p) => p.total > 0);
}

// ---- HP healed -------------------------------------------------------------------------------

// Relics whose heal in a fight is a fixed amount, in the order the game applies them: at the start
// of the fight (start, no more than the HP you were missing), then at its end. boss: in a boss
// fight only; unknown: in a ? room only; half: only when the fight ends at half HP or less, before
// the other end-of-fight heals.
export const FIGHT_HEALS = [
  { id: 'PANTOGRAPH', amount: 25, start: true, boss: true },
  { id: 'PLANISPHERE', amount: 5, start: true, unknown: true },
  { id: 'BATH_TOWEL', amount: 8, start: true },
  { id: 'BLOOD_VIAL', amount: 2, start: true },
  { id: 'FAKE_BLOOD_VIAL', amount: 1, start: true },
  { id: 'BURNING_BLOOD', amount: 6 },
  { id: 'BLACK_BLOOD', amount: 12 },
  { id: 'MEAT_ON_THE_BONE', amount: 12, half: true },
];

// Relics that heal in a fight by an amount the file can't check (a Doom kill, HP lost on your
// turn). The heal a fight has left after the fixed ones is put on one of these only when it is the
// only one you held: otherwise it stays "in fights".
export const LOOSE_HEALS = ['BOOK_REPAIR_KNIFE', 'DEMON_TONGUE'];

// Potions that bring you back from 0, so a fight that would have killed you didn't.
const REVIVES = new Set(['FAIRY_IN_A_BOTTLE']);
const revived = (f) => [...(f.potionsUsed ?? []), ...(f.potionsDiscarded ?? [])].some((p) => REVIVES.has(p?.id ?? p));

// A floor's heal, less the max HP it gained (the file counts that as healed too).
const healOf = (f) => Math.max(0, (f.healed ?? 0) - (f.maxHpGained ?? 0));

// The heals that came as a fight began: [{ source: 'relic', id, v, start: true }].
function startHeals(run, f, held = relicsHeld(run, f.n)) {
  let left = healOf(f);
  let room = Math.max(0, maxOf(f) - (f.hpBefore ?? 0));
  const out = [];
  for (const r of FIGHT_HEALS) {
    if (!r.start || !held.has(r.id) || (r.boss && roomKind(f) !== 'boss') || (r.unknown && f.type !== 'unknown')) continue;
    const v = Math.min(r.amount, left, room);
    if (v <= 0) continue;
    out.push({ source: 'relic', id: r.id, v, start: true });
    left -= v;
    room -= v;
  }
  return out;
}
const sum = (parts) => parts.reduce((s, p) => s + p.v, 0);

// The fight Lizard Tail saved you in, if it did: the first one it was held for that took you to 0
// with no potion to bring you back. It works once.
const lizardCache = new WeakMap();
function lizardFloor(run) {
  if (!lizardCache.has(run)) {
    const f = run.floors.find((g) => isFight(g) && g.hp > 0 && !revived(g) && relicsHeld(run, g.n).has('LIZARD_TAIL')
      && (g.hpBefore ?? 0) + sum(startHeals(run, g)) - (g.dmg ?? 0) <= 0);
    lizardCache.set(run, f?.n ?? null);
  }
  return lizardCache.get(run);
}

// A fight's heal, split by source: [{ source: 'relic', id, v, start } | { source: 'fight', v }].
export function fightHeals(run, f) {
  if (healOf(f) <= 0 || !isFight(f)) return [];
  const held = relicsHeld(run, f.n);
  const out = startHeals(run, f, held);
  let left = healOf(f) - sum(out);
  const max = maxOf(f);
  // Lizard Tail heals you to half as you'd drop to 0.
  if (left > 0 && lizardFloor(run) === f.n) {
    const v = Math.min(left, Math.floor(max / 2));
    out.push({ source: 'relic', id: 'LIZARD_TAIL', v });
    left -= v;
  }
  let ended = 0;
  for (const r of FIGHT_HEALS) {
    if (r.start || !held.has(r.id) || left <= 0) continue;
    if (r.half && !(left >= r.amount && f.hp - ended - r.amount <= max / 2)) continue;
    const v = Math.min(r.amount, left);
    out.push({ source: 'relic', id: r.id, v });
    ended += v;
    left -= v;
  }
  if (left > 0) {
    const loose = LOOSE_HEALS.filter((id) => held.has(id));
    const potion = (f.potionsUsed ?? []).length > 0;
    out.push(loose.length === 1 && !potion ? { source: 'relic', id: loose[0], v: left } : { source: 'fight', v: left });
  }
  return out;
}

// Where a floor's heal came from, outside a fight: the room it was.
const ROOM_HEAL = { rest_site: 'rest', ancient: 'ancient', event: 'event', shop: 'shop', treasure: 'treasure' };

// The act's HP healed, by source: [{ key, source, id, total, floors: [{ floor, v }] }], biggest
// first. source: 'relic' (id is the relic), 'fight' (in fights, by something else), or the room:
// 'rest', 'ancient' (an act's start, id the Ancient), 'event', 'shop', 'treasure'. Max HP gained
// isn't a heal.
export function healedIn(run, floors) {
  const groups = new Map();
  const add = (key, part, floor, v) => {
    if (!groups.has(key)) groups.set(key, { key, ...part, total: 0, floors: [] });
    const g = groups.get(key);
    g.total += v;
    g.floors.push({ floor, v });
  };
  for (const f of floors) {
    const healed = healOf(f);
    if (!(healed > 0)) continue;
    if (isFight(f)) {
      for (const p of fightHeals(run, f)) {
        if (p.source === 'relic') add(`relic:${p.id}`, { source: 'relic', id: p.id }, f, p.v);
        else add('fight', { source: 'fight', id: null }, f, p.v);
      }
      continue;
    }
    // Planisphere heals as you walk into a ? room, whatever is in it.
    let left = healed;
    if (f.type === 'unknown' && relicsHeld(run, f.n).has('PLANISPHERE')) {
      const v = Math.min(5, left, Math.max(0, maxOf(f) - (f.hpBefore ?? 0)));
      if (v > 0) add('relic:PLANISPHERE', { source: 'relic', id: 'PLANISPHERE' }, f, v);
      left -= v;
    }
    if (left <= 0) continue;
    const source = ROOM_HEAL[roomKind(f)] ?? 'other';
    const id = source === 'ancient' ? f.rooms[0]?.id ?? null : null;
    add(source === 'ancient' ? `ancient:${id}` : source, { source, id }, f, left);
  }
  return [...groups.values()].sort((a, b) => b.total - a.total);
}

// How low a floor took you, as far as the file can tell: { low, upTo }. low is where you went in,
// plus the heals at the fight's start, less its damage; 0 on the floor you died on. They are the
// same, except for a fight that healed you midway and cost more than that: its low is somewhere
// from 1 up to where the fight left you before its end-of-fight heals.
export function lowRange(run, f) {
  if (f.hp <= 0) return { low: 0, upTo: 0 };
  const raw = (f.hpBefore ?? f.hp) + (isFight(f) ? sum(startHeals(run, f)) : 0) - (f.dmg ?? 0);
  if (raw > 0) return { low: raw, upTo: raw };
  const end = sum(fightHeals(run, f).filter((p) => p.source === 'relic' && !p.start));
  return { low: 1, upTo: Math.max(1, f.hp - end) };
}

// The lowest HP a floor took you to (lowRange's low).
export const lowOf = (run, f) => lowRange(run, f).low;

// ---- Acts ------------------------------------------------------------------------------------

// The run's acts as you played them: [{ n (1 to 3), id (the act's name in the file), floors,
// first, last, hpIn, hpOut, maxOut, lows: Map(floor → lowRange), lowest: { hp, upTo, n, max } (of
// the floors that cost HP and that you lived through; null with none), lost, healed, lostTotal, healedTotal }].
export function actsOf(run) {
  const byAct = new Map();
  for (const f of run.floors) {
    if (!byAct.has(f.act)) byAct.set(f.act, []);
    byAct.get(f.act).push(f);
  }
  return [...byAct].map(([i, floors]) => {
    const first = floors[0];
    const last = floors.at(-1);
    const lows = new Map(floors.map((f) => [f.n, lowRange(run, f)]));
    // The lowest a floor took you that you lived through: one that cost nothing only carries the
    // HP you came in with, and the floor you died on is the banner's.
    const hurt = floors.filter((f) => f.hp > 0 && f.dmg > 0);
    const at = hurt.reduce((best, f) => (!best || lows.get(f.n).low < lows.get(best.n).low ? f : best), null);
    const lowest = at ? { hp: lows.get(at.n).low, upTo: lows.get(at.n).upTo, n: at.n, max: maxOf(at) } : null;
    const lost = lostIn(floors);
    const healed = healedIn(run, floors);
    return {
      n: i + 1, id: run.acts?.[i] ?? null, floors, first, last,
      hpIn: first.hpBefore ?? first.hp, hpOut: last.hp, maxOut: last.maxHp,
      lows, lowest, lost, healed,
      lostTotal: lost.reduce((s, p) => s + p.total, 0),
      healedTotal: healed.reduce((s, p) => s + p.total, 0),
    };
  });
}

// The scale every act's HP line is drawn on: the run's highest max HP, so the acts compare.
export const hpScale = (run) => Math.max(1, ...run.floors.map((f) => Math.max(f.maxHp ?? 0, f.maxHpBefore ?? 0)));

// ---- The close shave -------------------------------------------------------------------------

// A close shave: a floor that cost HP and left you low, that you lived through (the floor a run
// ended on is its banner's, not a shave). A floor that cost nothing only carries a low over from
// the one before. The lowest floor at a quarter of your max HP or less is looked at; it is a shave
// when a healing relic got you through it (without it you'd have died or dropped to a tenth or
// less), or when it left you at a sixth or less on its own.
export const SHAVE_SHARE = 0.25;
export const SAVED_SHARE = 0.1;
export const NEAR_SHARE = 0.15;
// The floors drawn around it, either side.
const SHAVE_REACH = 2;
// A relic that replaced a starter heals on top of what the starter would have: without it, you'd
// still have had the starter's heal.
const REPLACES = { BLACK_BLOOD: 'BURNING_BLOOD' };

// The act's closest shave, or null: { n (its floor), hp (how low), upTo and approx (see lowRange),
// max, hit (the floor in the stretch up to it that cost the most), floors (the stretch drawn
// around it), relics: [{ id, total }] (the fixed-heal relics that got you through it: the one that
// healed most in that stretch, and any that healed at least half as much; empty when none did),
// line: [{ n, hpIn, low, hpOut, wIn, wLow, wOut }] (your HP on each floor, with those relics and
// without them; the same with none), worst: { n, hp } (the lowest the line without them goes; null
// with none), dies (whether it goes to 0) }.
export function closeShave(run, act) {
  const end = run.win ? null : run.floors.at(-1)?.n;
  const lived = act.floors.filter((f) => f.n !== end);
  const low = (f) => act.lows.get(f.n);
  let at = null;
  for (const f of lived) {
    if (f.dmg > 0 && maxOf(f) && low(f).low <= maxOf(f) * SHAVE_SHARE && (!at || low(f).low < low(at).low)) at = f;
  }
  if (!at) return null;
  const i = lived.indexOf(at);
  const floors = lived.slice(Math.max(0, i - SHAVE_REACH), i + SHAVE_REACH + 1);
  // What each fixed-heal relic gave back on each floor of the stretch, at the fight's start and at
  // its end, less what a starter it replaced would have.
  const healsBy = new Map();
  for (const f of floors) {
    for (const p of fightHeals(run, f)) {
      if (p.source !== 'relic' || !FIGHT_HEALS.some((r) => r.id === p.id)) continue;
      const base = REPLACES[p.id] && relicsHeld(run, firstHeld(run, p.id)).has(REPLACES[p.id])
        ? Math.min(p.v, FIGHT_HEALS.find((r) => r.id === REPLACES[p.id]).amount) : 0;
      if (p.v - base <= 0) continue;
      if (!healsBy.has(p.id)) healsBy.set(p.id, new Map());
      healsBy.get(p.id).set(f.n, { v: p.v - base, start: !!p.start });
    }
  }
  const ranked = [...healsBy].map(([id, by]) => ({ id, by, total: [...by.values()].reduce((s, c) => s + c.v, 0) }))
    .sort((a, b) => b.total - a.total);
  const credited = ranked.filter((r) => r.total * 2 >= (ranked[0]?.total ?? 0));
  const line = lineWithout(floors, credited, low);
  // They got you through only if, without them, you'd have gone lower than you did, and low
  // enough to matter. A potion that brings you back from 0 means you'd have lived anyway; a low
  // the file can only bound counts at its top.
  const max = maxOf(at);
  const saved = credited.length > 0 && !floors.some(revived) && line.worst.hp < low(at).upTo
    && (line.dies || line.worst.hp <= max * SAVED_SHARE);
  if (!saved && low(at).low > max * NEAR_SHARE) return null;
  const { points, worst, dies } = saved ? line : lineWithout(floors, [], low);
  const hit = floors.filter((f) => f.n <= at.n).reduce((best, f) => ((f.dmg ?? 0) > (best.dmg ?? 0) ? f : best), at);
  return {
    n: at.n, hp: low(at).low, upTo: low(at).upTo, max, hit: hit.n,
    // A fight that cost more than you went in with healed you midway: how low it went isn't known.
    approx: low(at).upTo > low(at).low,
    floors: floors.map((f) => f.n),
    relics: saved ? credited.map(({ id, total }) => ({ id, total })) : [],
    line: points, worst, dies,
  };
}

// The first floor a relic was held on.
function firstHeld(run, id) {
  const f = run.floors.find((g) => relicsHeld(run, g.n + 1).has(id));
  return f ? f.n : 1;
}

// Your HP over the stretch, as it went and as it would have without the relics' heals: a heal at a
// fight's start lifts its low too. A low the file can only bound is taken at its top, so the line
// without them never claims more than the file shows. low(f): the floor's lowRange.
function lineWithout(floors, relics, low) {
  let w = floors[0].hpBefore;
  let dies = false;
  const points = [];
  for (const f of floors) {
    const cuts = relics.map((r) => r.by.get(f.n)).filter(Boolean);
    const startCut = cuts.filter((c) => c.start).reduce((s, c) => s + c.v, 0);
    const cut = cuts.reduce((s, c) => s + c.v, 0);
    const wIn = w;
    const wLow = dies ? 0 : w - (f.hpBefore - low(f).upTo) - startCut;
    if (wLow <= 0) dies = true;
    const wOut = dies ? 0 : Math.max(0, w + (f.hp - f.hpBefore) - cut);
    if (wOut <= 0) dies = true;
    points.push({ n: f.n, hpIn: f.hpBefore, low: low(f).low, hpOut: f.hp, wIn, wLow: Math.max(0, wLow), wOut });
    w = wOut;
  }
  const worst = relics.length ? points.reduce((lo, p) => (p.wLow < lo.hp ? { n: p.n, hp: p.wLow } : lo), { n: null, hp: Infinity }) : null;
  return { points, worst, dies };
}

// ---- Engines ---------------------------------------------------------------------------------

// The floor each copy of a card came into the deck: gained, bought, or transformed into. A card
// you started with came on floor 0.
function cardArrivals(run, id) {
  const out = [];
  const starting = run.deck.filter((c) => c.id === id).length
    - run.floors.reduce((n, f) => n
      + (f.gained ?? []).filter((c) => c.id === id).length
      + (f.transformed ?? []).filter((t) => t.to?.id === id).length
      - (f.removed ?? []).filter((c) => c.id === id).length
      - (f.transformed ?? []).filter((t) => t.from?.id === id).length, 0);
  for (let k = 0; k < starting; k += 1) out.push({ n: 0, up: 0 });
  for (const f of run.floors) {
    for (const c of f.gained ?? []) if (c.id === id) out.push({ n: f.n, up: c.up ?? 0 });
    for (const t of f.transformed ?? []) if (t.to?.id === id) out.push({ n: f.n, up: t.to.up ?? 0 });
  }
  return out;
}

// What upgraded a card on a floor: a Smith at a campfire, Fishing Rod after a fight, or the room.
function upgradeBy(run, f) {
  if (f.rest?.includes('SMITH')) return { kind: 'smith' };
  if (roomKind(f) === 'monster' && relicsHeld(run, f.n).has('FISHING_ROD')) return { kind: 'relic', id: 'FISHING_ROD' };
  return { kind: 'room' };
}

// What you passed on when you took a piece: the other cards offered with a card, the other relics
// with a relic. [{ kind, id, up }]
function passedWith(f, kind) {
  if (!f) return [];
  if (kind === 'card') return (f.offered ?? []).filter((c) => !c.picked).map((c) => ({ kind: 'card', id: c.id, up: c.up ?? 0 }));
  const relics = [...(f.relicsOffered ?? []), ...(f.ancient ?? [])];
  const seen = new Set();
  return relics.filter((r) => !r.picked && !seen.has(r.id) && seen.add(r.id)).map((r) => ({ kind: 'relic', id: r.id, up: 0 }));
}

// An engine: a combo from your notebook, learned in this run, that keeps working turn after turn.
// A combo note with math is one big play (a finisher) and is the act's moment instead.
export const isEngineNote = (note) => note.kind === 'combo' && !mathRows(note).length;
// With no such note, the combos the site finds in the final deck stand in, this many at most.
export const COMBO_ENGINES = 2;

// Each copy of each piece you took, and the floor the engine first had a piece of every group.
// groups: [[{ card, up } | { relic }]], a group meaning any one of its pieces.
function trace(run, groups) {
  const floorOf = new Map(run.floors.map((f) => [f.n, f]));
  const starters = new Set(startingRelics(run));
  const pieces = [];
  const firsts = groups.map((items) => {
    let first = null;
    for (const item of items) {
      if (item.relic) {
        const held = run.relics.find((r) => r.id === item.relic);
        if (!held) continue;
        // One you started with came on floor 0, like a starting card.
        const n = starters.has(item.relic) ? 0 : held.floor;
        first = Math.min(first ?? Infinity, n);
        if (pieces.some((p) => p.key === `relic:${item.relic}`)) continue;
        pieces.push({ key: `relic:${item.relic}`, kind: 'relic', id: item.relic, up: 0, n, passed: n ? passedWith(floorOf.get(n), 'relic') : [], ups: [] });
      } else if (item.card) {
        const arrivals = cardArrivals(run, item.card);
        arrivals.forEach((a, k) => {
          const key = `card:${item.card}:${a.n}:${k}`;
          // A piece two groups name (a card at two upgrades) counts for both.
          first = Math.min(first ?? Infinity, a.n);
          if (pieces.some((p) => p.key === key)) return;
          const later = arrivals[k + 1]?.n ?? Infinity;
          // An upgrade belongs to the copy that was in the deck, and not already upgraded.
          const ups = a.up ? [] : run.floors.filter((f) => f.n > a.n && f.n < later && (f.upgraded ?? []).includes(item.card))
            .slice(0, 1).map((f) => ({ n: f.n, by: upgradeBy(run, f) }));
          // A card you started with or turned another into wasn't picked from an offer.
          const picked = (floorOf.get(a.n)?.gained ?? []).some((c) => c.id === item.card);
          pieces.push({ key, kind: 'card', id: item.card, up: a.up, n: a.n, passed: picked ? passedWith(floorOf.get(a.n), 'card') : [], ups });
        });
      }
    }
    return first;
  });
  pieces.sort((a, b) => a.n - b.n || (a.kind === 'relic' ? -1 : 1));
  const working = firsts.length && firsts.every((n) => n !== null) ? Math.max(...firsts) : null;
  return { pieces, working };
}

// The run's engines: [{ id, title, need, note, pieces, working }]. need: the test it serves (a
// note's need, a combo's axis), for its colour. note: the notebook note, or null for a combo the
// site found. Each piece is one copy you took: { key, kind, id, up, n (the floor; 0 for one you
// started with), passed: [{ kind, id, up }], ups: [{ n, by }] }, in floor order. working: the
// floor every group first had a piece in the deck, or null; for a combo the site found, the floor
// it first found it (since: build.js comboFloors), as its pieces are "any one of" two kinds.
export function enginesOf(run, notes, combos = [], { since = {} } = {}) {
  const noted = notes.filter((note) => learnedIn(note, run) && isEngineNote(note)).map((note) => ({
    id: note.id, title: note.title, need: note.need ?? null, note,
    ...trace(run, (note.pieces ?? []).map((g) => g.items ?? [])),
  }));
  const found = noted.length ? [] : combos.slice(0, COMBO_ENGINES).map((c) => {
    const traced = trace(run, c.pieces.map((p) => [p.kind === 'relic' ? { relic: p.id } : { card: p.id }]));
    return { id: c.id, title: c.name, need: c.axis ?? null, note: null, ...traced, working: since[c.id] ?? traced.working };
  });
  return [...noted, ...found].filter((e) => e.pieces.length);
}

// ---- What else you took -----------------------------------------------------------------------

// Which copy of a card each removal took, as Map(`${floor}:${k}` → the floor it went), k counting
// the copies gained on that floor. The file doesn't say which copy went: a starting copy is taken
// to go first, then the oldest.
function cardsGone(run) {
  const copies = new Map();
  const gone = new Map();
  const copiesOf = (id) => {
    if (!copies.has(id)) copies.set(id, cardArrivals(run, id).filter((a) => a.n === 0).map(() => ({ key: null })));
    return copies.get(id);
  };
  for (const f of run.floors) {
    const leaving = [...(f.removed ?? []), ...(f.transformed ?? []).map((t) => t.from)].filter(Boolean);
    for (const c of leaving) {
      const list = copiesOf(c.id);
      const k = list.findIndex((x) => !x.gone);
      if (k < 0) continue;
      list[k].gone = f.n;
      if (list[k].key) gone.set(list[k].key, f.n);
    }
    (f.gained ?? []).forEach((c, k) => copiesOf(c.id).push({ key: `${f.n}:${k}` }));
  }
  return gone;
}

// The cards and relics you took in an act that aren't an engine's piece (those are shown with
// their engine): { cards: [{ id, up, n, gone }], relics: [{ id, n, gone }] }. gone: the floor it
// left you, if it did.
export function tookIn(run, act, engines = []) {
  const inEngine = new Set(engines.flatMap((e) => e.pieces.map((p) => (p.kind === 'relic' ? p.key : `card:${p.id}:${p.n}`))));
  // A card you started with is in the Started-with strip, so it is never "took".
  const nums = new Set(act.floors.map((f) => f.n));
  const gone = cardsGone(run);
  const cards = [];
  for (const f of act.floors) {
    (f.gained ?? []).forEach((c, k) => {
      if (inEngine.has(`card:${c.id}:${f.n}`)) return;
      cards.push({ id: c.id, up: c.up ?? 0, n: f.n, gone: gone.get(`${f.n}:${k}`) ?? null });
    });
  }
  const start = new Set(startingRelics(run));
  const kept = (id) => !start.has(id) && !inEngine.has(`relic:${id}`);
  const relics = run.relics.filter((r) => nums.has(r.floor) && kept(r.id)).map((r) => ({ id: r.id, n: r.floor, gone: null }));
  // Relics you took here and later lost (traded, given up): run.relics lists only the ones kept.
  for (const f of run.floors) {
    for (const id of f.relicsRemoved ?? []) {
      const got = act.floors.find((g) => g.n <= f.n && [...(g.relicsOffered ?? []), ...(g.ancient ?? [])].some((r) => r.id === id && r.picked));
      if (got && kept(id) && !relics.some((r) => r.id === id)) relics.push({ id, n: got.n, gone: f.n });
    }
  }
  relics.sort((a, b) => a.n - b.n);
  return { cards, relics };
}

// The relics you started with, as ids: those held after floor 1 that nothing on it gave you.
export function startingRelics(run) {
  const first = run.floors[0];
  const given = new Set([...(first?.relicsOffered ?? []), ...(first?.ancient ?? [])].filter((r) => r.picked).map((r) => r.id));
  return [...relicsHeld(run, 2)].filter((id) => !given.has(id) && (run.relics.find((r) => r.id === id)?.floor ?? 0) <= 1);
}

// ---- Moments and findings ---------------------------------------------------------------------

// Each act's moments, in floor order: its close shave, with the lesson you wrote about it if one
// was learned in its stretch, then the other notes you learned in the act that aren't engines (a
// finisher, a lesson, a trap). [[{ kind: 'shave' | 'note', n (the floor it is flagged on), k (its
// number across the run), shave, note }]], one list per act.
export function momentsOf(run, acts, notes) {
  const learned = notes.filter((note) => learnedIn(note, run) && !isEngineNote(note) && Number(note.from?.floor));
  let k = 0;
  return acts.map((act) => {
    const inAct = (n) => act.floors.some((f) => f.n === n);
    const mine = learned.filter((note) => inAct(Number(note.from.floor)));
    const list = [];
    const shave = closeShave(run, act);
    if (shave) {
      const [from, to] = [shave.floors[0], shave.floors.at(-1)];
      const note = mine.find((x) => x.kind === 'lesson' && Number(x.from.floor) >= from && Number(x.from.floor) <= to) ?? null;
      list.push({ kind: 'shave', n: shave.n, shave, note });
    }
    for (const note of mine) if (!list.some((m) => m.note === note)) list.push({ kind: 'note', n: Number(note.from.floor), shave: null, note });
    list.sort((a, b) => a.n - b.n);
    for (const m of list) { k += 1; m.k = k; }
    return list;
  });
}

// The review's findings the page doesn't show some other way. The ending and what the deck was
// short on are the banner's; fights that hit harder than usual are in the HP lost lists.
export const SHOWN_ELSEWHERE = new Set(['ended', 'lacking', 'hallways', 'worse', 'biggest']);

// What a lost run could have done better, act by act: each finding in the act most of its floors
// are in (the later one on a tie; the last act for one with no floors). A win's page shows what
// went right, so it has none. [[finding]], one list per act.
export function findingsIn(run, acts) {
  const out = acts.map(() => []);
  if (run.win || !acts.length) return out;
  for (const x of run.review?.review ?? []) {
    if (x.ending || SHOWN_ELSEWHERE.has(x.id)) continue;
    const counts = acts.map((a) => (x.floors ?? []).filter((n) => a.floors.some((f) => f.n === n)).length);
    const most = Math.max(...counts);
    out[most > 0 ? counts.lastIndexOf(most) : acts.length - 1].push(x);
  }
  return out;
}
