// What kind of fight it is, read from the game's facts (foe-facts.json) and the guide (foes.json).
// Pure functions: the monster's page and the Monsters wall's peek draw them (view-monster.js,
// view-foes.js).
//
// Tags say what kind of fight it is. Every fight has a clock (it scales, it scales if you let
// it, or it's steady) and a read (predictable, chances, random, or order not known), then at
// most two extras in game words ("Attacks cost +1", "Plating"). Fights that share a twist are
// fights like it (similarFights). The rows of moves the table is drawn from are here too
// (fightRows; the table itself is foe-moves.js).
import { foeList, guideFor } from './foes.js';

// ---- Words for the game's powers ------------------------------------------------------------

const num = (n, fallback = '') => (n === null || n === undefined ? fallback : String(n));
const s = (n) => (n === 1 ? '' : 's');

// Powers that limit what you can play, on the turn a move puts them on you.
export const LIMITS = {
  TANGLED: 'Attacks cost +1',
  RINGING: '1 card that turn',
  SMOGGY: '1 Skill a turn',
  CHAINS_OF_BINDING: 'First cards drawn are Bound',
  TENDER: 'Each card costs Str and Dex',
  HEX: 'All your cards are Ethereal',
  CONSTRICT: '1 damage a turn',
};
const PLAYER_DEBUFFS = ['VULNERABLE', 'WEAK', 'FRAIL'];

// A move that makes it hard to hurt for a while.
const SHIELDS = {
  FLUTTER: 'half damage from Attacks',
  INTANGIBLE: 'every hit does 1',
  SOAR: 'half damage till it lands',
  BURROWED: 'it keeps its Block',
  NEMESIS: 'Intangible every other turn',
};

// Powers a monster gives itself that make it stronger as the fight goes on.
const SCALE_SELF = new Set(['STRENGTH', 'RITUAL', 'VITAL_SPARK', 'VIGOR', 'DEXTERITY']);
// Powers it starts with: some always make it stronger, some only from what you do.
const SCALE_ALWAYS = { TERRITORIAL: (n) => `+${num(n, 'more')} Strength every turn`, ADAPTABLE: () => 'it revives stronger' };
const SCALE_IF = {
  SUCK: 'Block its hits: each one that lands gives it Strength',
  ENRAGE: 'Play few Skills: each one gives it Strength',
  RAVENOUS: 'Kill it first: it grows on the dead',
  CRAB_RAGE: 'Kill them together: the last one rages',
};

// Its rule: a power it starts with that changes how every turn plays. test: the guide's test
// that answers it, for the character's standard answers; taxes: the card type it punishes.
export const RULES = {
  VITAL_SPARK: { words: () => 'Each Skill makes its Attacks hit harder', test: 'skills', taxes: 'Skills' },
  ENRAGE: { words: (n) => `Each Skill you play gives it ${num(n, 'more')} Strength`, test: 'skills', taxes: 'Skills' },
  PERSONAL_HIVE: { words: () => 'Hit it with an Attack: a Dazed in your deck', test: 'junk', taxes: 'Attacks' },
  GALVANIC: { words: () => 'Your Powers are Galvanized', taxes: 'Powers' },
  PAINFUL_STABS: { words: () => 'Hits that land shuffle in Wounds', test: 'fb', taxes: 'unblocked hits' },
  SUCK: { words: () => 'Hits that land give it Strength', test: 'fb', taxes: 'unblocked hits' },
  PAPER_CUTS: { words: () => 'Hits that land cost you Max HP', test: 'fb', taxes: 'unblocked hits' },
  THORNS: { words: (n) => `Hits you back for ${num(n, 'some')} per Attack` },
  BACK_ATTACK_LEFT: { words: () => 'Hits from behind do 50% more' },
  BACK_ATTACK_RIGHT: { words: () => 'Hits from behind do 50% more' },
  POSSESS_STRENGTH: { words: () => 'Steals your Strength till it dies' },
  POSSESS_SPEED: { words: () => 'Steals your Dexterity till it dies' },
  SLOW: { words: () => 'Each card you play: it takes 10% more' },
  IMBALANCED: { words: () => 'Block a whole attack and it is Stunned', test: 'fb' },
  ARTIFACT: { words: (n) => `Shrugs off ${num(n, 'your')} debuff${s(n)}`, test: 'artifact', tanky: true },
  PLATING: { words: (n) => `${num(n, 'Some')} Block every turn, 1 less each time`, tanky: true },
  SLIPPERY: { words: (n) => (n === 1 ? 'The next hit it takes does 1' : `The next ${num(n, 'few')} hits it takes do 1`), test: 'cap', tanky: true },
  HARDENED_SHELL: { words: (n) => `Loses ${n ? `at most ${n}` : 'only so much'} HP a turn`, test: 'cap', tanky: true },
  HARD_TO_KILL: { words: (n) => `Each hit does ${n ? `at most ${n}` : 'only a little'}`, test: 'cap', tanky: true },
  SKITTISH: { words: (n) => `First hit each turn gives it ${num(n, 'some')} Block`, tanky: true },
  CURL_UP: { words: (n) => `First hit: it curls up for ${num(n, 'some')} Block`, tanky: true },
  FLUTTER: { words: (n) => `Half damage from Attacks${n ? `; ${n} hits Stun it` : ''}`, test: 'cap', tanky: true },
  SOAR: { words: () => 'Half damage from Attacks till it lands', test: 'cap', tanky: true },
  INTANGIBLE: { words: () => 'Every hit does 1', test: 'cap', tanky: true },
  NEMESIS: { words: () => 'Intangible every other turn', test: 'cap', tanky: true },
  BURROWED: { words: () => 'Keeps its Block; break it all to Stun it', tanky: true },
  RAMPART: { words: (n) => `${num(n, 'Some')} Block every turn`, tanky: true },
  ILLUSION: { words: () => 'Revives once at full HP', tanky: true },
};

// Powers that decide whom to kill first.
const KILL_RULES = {
  CRAB_RAGE: (n) => `Keep them level: when one dies the other gets +${num(n === 1 ? 6 : n, 6)} Strength`,
  MINION: () => 'Kill the leader and its Minions leave',
  STOCK: () => 'Each one killed is replaced',
  INFESTED: () => 'Dies into something else',
  RAVENOUS: () => 'It eats the dead: Stunned, then stronger',
  STEAM_ERUPTION: () => 'Explodes the turn after it dies',
};
const SUMMON_POWERS = new Set(['MINION', 'STOCK', 'INFESTED']);
const TIMER_POWERS = new Set(['ESCAPE_ARTIST', 'BATTLEWORN_DUMMY_TIME_LIMIT']);
const SLEEP_POWERS = { ASLEEP: 'Wakes when it loses HP', SLUMBER: 'Wakes after 3 turns or 3 hits' };
// Powers that mark a change partway through.
const PHASE_POWERS = {
  PLOW: (n) => `At ${num(n, 'an')} HP: Stunned, loses its Strength`,
  SHRIEK: (n) => `At ${num(n, 'an')} HP: Stunned`,
  ADAPTABLE: () => 'Revives stronger when killed',
};

// The clock and the read, with what each means.
export const CLOCKS = {
  scales: { label: 'Scales', tip: 'Gets stronger on its own. Race it.' },
  'scales-if': { label: 'Scales if you let it', tip: 'Grows from what you do: hits that land, Skills, kills.' },
  steady: { label: 'Steady', tip: 'Never gets stronger. No rush.' },
};
export const READS = {
  predictable: { label: 'Predictable', tip: 'Same order every fight. Plan turn by turn.' },
  chances: { label: 'Chances', tip: 'Picks at random, at odds the game lists.' },
  random: { label: 'Random', tip: 'Picks at random, odds not listed. Plan for its worst move.' },
  unknown: { label: 'Order not known', tip: 'The game data does not say what comes when. A gap in the data, not the game.' },
};
// Worst first: one random monster makes the whole fight random.
const READ_ORDER = ['random', 'unknown', 'chances', 'predictable'];

// ---- The fight's moves, turn by turn -----------------------------------------------------------

// The monsters of a fight that the facts know, each once.
export const fightMonsters = (foe, facts) => [...new Set(foe.monsters ?? [])].filter((id) => facts.monsters?.[id]);

// The guide's rows for the fight when it has them, else each monster's: its own rows in the guide
// (guide.monsters, where what it does next depends on the fight), else one row from the game's
// move graph. A row: { monster, moves, loop } repeats from moves[loop]; random: after `opening`
// moves, any order (odds: each one's chance, when the game lists them); unknown: after `opening`
// moves, the order isn't known; then: the moves that always follow one it picks ({ MANDIBLES:
// ['ENRAGE'] }); start: where it starts when that isn't moves[0], by its place in the fight
// ([{ move, at }]), 'random' or 'unknown'. label: whose row it is, or which phase.
export function fightRows(foe, guide, facts) {
  const g = guideFor(guide, foe.id);
  if (g.cycle?.length) return g.cycle;
  return fightMonsters(foe, facts).flatMap((id) => {
    const own = guide?.monsters?.[id]?.cycle;
    if (own?.length) return own;
    return facts.monsters[id].cycle ? [{ monster: id, ...facts.monsters[id].cycle }] : [];
  });
}

// The moves a row names besides its own order: what follows a pick, and where each one starts.
export const rowExtras = (row) => [
  ...Object.values(row.then ?? {}).flat(),
  ...(Array.isArray(row.start) ? row.start.map((s) => s.move).filter(Boolean) : []),
];

// The turn each move of a row falls on, or null where it can't be known: a random stretch, a row
// whose start varies, or a row for a later phase of a monster (first: this is its first row).
export function rowTurns(row, first = true) {
  return row.moves.map((_, i) => {
    if (!first || row.start) return null;
    if (row.random || row.unknown) return i < (row.opening ?? 0) ? i + 1 : null;
    return i + 1;
  });
}

// A random row's odds, when the game lists one for every move it can pick.
export function rowOdds(row, facts) {
  if (!row.random) return null;
  const odds = row.odds ?? facts.monsters?.[row.monster]?.cycle?.odds ?? null;
  const pool = row.moves.slice(row.opening ?? 0);
  return odds && pool.every((id) => odds[id]) ? odds : null;
}

function rowRead(row, facts) {
  if (row.random) return rowOdds(row, facts) ? 'chances' : 'random';
  return row.unknown ? 'unknown' : 'predictable';
}

const intentParts = (move) => String(move?.intent ?? '').toLowerCase().split('+').map((x) => x.trim());
const totalDamage = (move) => (move?.dmg ?? 0) * (move?.hits || 1);

// Every move of the fight once, where it first comes: { monster, id, move, turn, phase }. turn:
// the turn it falls on when the order is known; phase: the label of the later phase it is in.
// Moves no row places come last, with neither.
export function fightMoves(foe, guide, facts) {
  const out = [];
  const placed = new Set();
  const seen = new Set();
  for (const row of fightRows(foe, guide, facts)) {
    const m = facts.monsters?.[row.monster];
    if (!m) continue;
    const first = !seen.has(row.monster);
    seen.add(row.monster);
    const turns = rowTurns(row, first);
    [...row.moves, ...rowExtras(row)].forEach((id, i) => {
      const key = `${row.monster}:${id}`;
      if (!m.moves?.[id] || placed.has(key)) return;
      placed.add(key);
      out.push({ monster: row.monster, id, move: m.moves[id], turn: turns[i] ?? null, phase: first ? null : row.label ?? null });
    });
  }
  for (const monster of fightMonsters(foe, facts)) {
    for (const [id, move] of Object.entries(facts.monsters[monster].moves ?? {})) {
      if (placed.has(`${monster}:${id}`)) continue;
      placed.add(`${monster}:${id}`);
      out.push({ monster, id, move, turn: null, phase: null });
    }
  }
  return out;
}

// A move's big hit: well over that monster's usual attack (1.6 times its middle one) and 14 or
// more. A monster with one attack has no spike.
function spikesOf(moves) {
  const out = new Set();
  const byMonster = new Map();
  for (const mo of moves) {
    const d = totalDamage(mo.move);
    if (d) byMonster.set(mo.monster, [...(byMonster.get(mo.monster) ?? []), d]);
  }
  for (const mo of moves) {
    const all = [...(byMonster.get(mo.monster) ?? [])].sort((a, b) => a - b);
    if (all.length < 2) continue;
    const middle = all[Math.floor(all.length / 2)];
    const d = totalDamage(mo.move);
    if (d >= 14 && d >= 1.6 * middle) out.add(mo);
  }
  return out;
}

// ---- Traits: what kind of fight it is ------------------------------------------------------

const traitCache = new WeakMap();

// Everything the tags and slots are read from. Kept per facts object, since a page asks for every
// fight's traits to find similar ones.
export function fightTraits(foe, guide, facts) {
  let byFoe = traitCache.get(facts);
  if (!byFoe) traitCache.set(facts, byFoe = new Map());
  const key = `${foe.id}|${guide ? 'g' : ''}`;
  if (!byFoe.has(key)) byFoe.set(key, readTraits(foe, guide, facts));
  return byFoe.get(key);
}

function readTraits(foe, guide, facts) {
  const ids = fightMonsters(foe, facts);
  const rows = fightRows(foe, guide, facts);
  const moves = fightMoves(foe, guide, facts);
  const spikes = spikesOf(moves);
  const passives = ids.flatMap((id) => (facts.monsters[id].powers ?? []).map((p) => ({ monster: id, power: p.power, amount: p.amount ?? null })));
  const has = (set) => passives.filter((p) => (set instanceof Set ? set.has(p.power) : p.power in set));
  const intent = (word) => moves.filter((mo) => intentParts(mo.move).includes(word));
  const selfEffects = (test) => moves.flatMap((mo) => (mo.move.effects ?? []).filter((e) => e.target === 'self' && test(e.power)).map((e) => ({ ...mo, effect: e })));

  // Danger: each move once, with every reason it stands out.
  const danger = [];
  for (const mo of moves) {
    const reasons = [];
    for (const e of mo.move.effects ?? []) {
      if (e.target !== 'self' && LIMITS[e.power]) reasons.push({ kind: 'limit', rank: 0, power: e.power, words: LIMITS[e.power] });
      if (e.target !== 'self' && PLAYER_DEBUFFS.includes(e.power)) reasons.push({ kind: 'debuff', rank: 2, power: e.power, amount: e.amount ?? null });
      if (e.target === 'self' && SHIELDS[e.power]) reasons.push({ kind: 'shield', rank: 3, power: e.power, words: SHIELDS[e.power] });
    }
    if (spikes.has(mo)) reasons.push({ kind: 'spike', rank: 1 });
    if (reasons.length) danger.push({ ...mo, reasons, rank: Math.min(...reasons.map((r) => r.rank)) });
  }
  danger.sort((a, b) => a.rank - b.rank || (a.turn ?? 99) - (b.turn ?? 99));

  // Free: it sleeps or is stunned, it starts asleep, or nothing attacks on turn 1.
  const free = [...intent('sleep').map((mo) => ({ ...mo, state: 'sleep' })), ...intent('stun').map((mo) => ({ ...mo, state: 'stun' }))]
    .sort((a, b) => (a.turn ?? 99) - (b.turn ?? 99));
  const asleep = has(SLEEP_POWERS);
  const firsts = moves.filter((mo) => mo.turn === 1);
  const quietStart = ids.length > 0 && firsts.length >= ids.length && !firsts.some((mo) => totalDamage(mo.move))
    && firsts.every((mo) => ['buff', 'defend', 'sleep'].some((w) => intentParts(mo.move).includes(w)));

  // The clock: what makes it stronger, first one found.
  // A Buff whose effects the data leaves out (Vantom's Prepare) is taken to make it stronger.
  const blankBuffs = moves.filter((mo) => intentParts(mo.move).includes('buff') && !(mo.move.effects ?? []).length && !totalDamage(mo.move) && !mo.move.heal && !mo.move.block)
    .map((mo) => ({ ...mo, effect: { power: 'BUFF', amount: null, target: 'self' } }));
  const scaleSelf = [...selfEffects((p) => SCALE_SELF.has(p)), ...blankBuffs];
  const scaleAlways = has(SCALE_ALWAYS);
  const scaleIf = has(SCALE_IF);
  const clock = scaleSelf.length || scaleAlways.length ? 'scales' : scaleIf.length ? 'scales-if' : 'steady';

  // Phases: an HP mark, reviving, a monster with rows for later phases, or sleeping first.
  const phaseRows = [];
  const seen = new Set();
  for (const row of rows) {
    if (seen.has(row.monster) && row.label) phaseRows.push(row);
    seen.add(row.monster);
  }
  const phasePowers = [...has(PHASE_POWERS), ...selfEffects((p) => p in PHASE_POWERS).map((mo) => ({ monster: mo.monster, power: mo.effect.power, amount: mo.effect.amount ?? null }))];

  const readList = rows.length ? rows.map((r) => rowRead(r, facts)) : ['unknown'];
  const hp = (foe.monsters ?? []).map((id) => facts.monsters?.[id]?.hp).filter(Boolean);

  return {
    monsters: ids,
    count: foe.monsters?.length ?? ids.length,
    hp: hp.length ? [hp.reduce((t, x) => t + x[0], 0), hp.reduce((t, x) => t + x[1], 0)] : null,
    rows,
    moves,
    read: READ_ORDER.find((r) => readList.includes(r)),
    clock,
    scaleSelf,
    scaleAlways,
    scaleIf,
    danger,
    limits: danger.filter((d) => d.reasons.some((r) => r.kind === 'limit')),
    debuffs: [...new Set(danger.flatMap((d) => d.reasons.filter((r) => r.kind === 'debuff').map((r) => r.power)))],
    free,
    asleep,
    quietStart: quietStart ? firsts : null,
    rules: passives.filter((p) => RULES[p.power]),
    killRules: has(KILL_RULES),
    summons: intent('summon'),
    summonPowers: has(SUMMON_POWERS),
    group: (foe.monsters?.length ?? 0) > 1,
    escapes: intent('escape'),
    timers: has(TIMER_POWERS),
    phaseRows,
    phasePowers,
    junk: intent('status').length > 0,
  };
}

// ---- Tags -----------------------------------------------------------------------------------

const powerName = (id, facts) => facts.powers?.[id]?.name ?? id;

// The fight's tags: its clock, its read, then at most two extras in game words. Each extra has
// what to draw it with: { power } (the game's power icon), { intent } or { mark } (a sign).
export function fightTags(foe, guide, facts, { extras: max = 2 } = {}) {
  const t = fightTraits(foe, guide, facts);
  const extras = [];
  const add = (key, label, face, tip = null) => {
    if (!extras.some((x) => x.key === key)) extras.push({ key, label, tip, ...face });
  };
  for (const d of t.limits) for (const r of d.reasons) if (r.kind === 'limit') add(`limit:${r.power}`, r.words, { power: r.power }, `${d.move.name}: ${powerName(r.power, facts)}`);
  for (const p of t.rules) if (RULES[p.power].taxes) add(`taxes:${RULES[p.power].taxes}`, /^[A-Z]/.test(RULES[p.power].taxes) ? `Taxes ${RULES[p.power].taxes}` : 'Hits that land cost you', { power: p.power }, RULES[p.power].words(p.amount));
  if (t.escapes.length || t.timers.length) add('timer', 'Runs away', { intent: 'escape' }, 'Escapes after a few turns');
  const firstSleep = t.free.find((mo) => mo.state === 'sleep' && mo.turn === 1);
  if (t.asleep.length) add('sleeps', 'Sleeps first', { power: t.asleep[0].power }, SLEEP_POWERS[t.asleep[0].power]);
  else if (firstSleep) add('sleeps', 'Sleeps first', { intent: 'sleep' }, `${firstSleep.move.name} on turn 1`);
  else if (t.phaseRows.length || t.phasePowers.length) add('phases', 'Phases', { mark: '◐' }, 'Changes partway through');
  if (t.summons.length || t.summonPowers.length) add('summons', 'Summons', { intent: 'summon' }, 'More keep coming');
  else if (t.group) add('group', 'Group', { intent: 'summon' }, `${t.count} monsters`);
  for (const p of t.rules) if (RULES[p.power].tanky) add(`tanky:${p.power}`, powerName(p.power, facts), { power: p.power }, RULES[p.power].words(p.amount));
  for (const power of t.debuffs) add(`debuff:${power}`, powerName(power, facts), { power }, `Puts ${powerName(power, facts)} on you`);
  return {
    clock: { key: t.clock, ...CLOCKS[t.clock] },
    read: { key: t.read, ...READS[t.read] },
    extras: extras.slice(0, max),
    all: extras,
  };
}

// ---- Fights like it --------------------------------------------------------------------------------

// How much sharing an extra says: a limit on your plays or a taxed card type most, a debuff least.
const SHARE_WEIGHT = { limit: 3, taxes: 3, tanky: 2, timer: 2, sleeps: 2, phases: 2, debuff: 1 };

// Fights like this one, to prepare for next: the same kind in the same act, and one from anywhere
// that shares its twist (another that taxes Skills). Each as { foe, shared }, shared being the
// extra they share, or null.
export function similarFights(foe, guide, facts, { limit = 3 } = {}) {
  const mine = new Map(fightTags(foe, guide, facts).all.map((x) => [x.key, x]));
  const weigh = (key) => SHARE_WEIGHT[key.split(':')[0]] ?? 0;
  const others = foeList(facts).filter((e) => e.id !== foe.id && e.kind !== 'event').map((e) => {
    const shared = fightTags(e, guide, facts).all.filter((x) => mine.has(x.key) && weigh(x.key)).sort((a, b) => weigh(b.key) - weigh(a.key))[0] ?? null;
    return { foe: e, shared, weight: shared ? weigh(shared.key) : 0 };
  });
  const byWeight = (a, b) => b.weight - a.weight;
  const sameAct = others.filter((x) => x.foe.kind === foe.kind && x.foe.act === foe.act).sort(byWeight);
  const kin = others.filter((x) => x.weight >= 2 && !sameAct.slice(0, limit - 1).includes(x))
    .sort((a, b) => b.weight - a.weight || Number(b.foe.kind === foe.kind) - Number(a.foe.kind === foe.kind));
  const sameKind = others.filter((x) => x.foe.kind === foe.kind).sort(byWeight);
  const out = [];
  for (const x of [...sameAct.slice(0, limit - 1), ...kin.slice(0, 1), ...sameAct, ...sameKind]) {
    if (out.length < limit && !out.includes(x)) out.push(x);
  }
  return out.map(({ foe: e, shared, weight }) => ({ foe: e, shared: weight >= 2 ? shared : null }));
}
