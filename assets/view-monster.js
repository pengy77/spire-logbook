// A monster's own page, #monster-<id>[--char-<C>][--tab-<T>] (rebuild-spec §3.7): who it is, as a
// banner over the place you fight it (the monsters, its HP and powers, and your record against
// it, as short as a run's banner), then the main column in
// tabs, one section at a time: Moves (the first turns, then every move, a group per phase or
// monster), Tests, and Counters (one plan per character, in a second, smaller row of tabs). The
// side column has your record by character, your last few fights and your finds about it; the
// foot, fights like it. A hallway fight the guide says nothing about gets Traits (its tags, in
// sentences) in place of Tests and Counters.
//
// One step per level, the same on every tab: the tab, then a group (groupHead: a phase, a way,
// Don't count on), then its rows. A test always looks like its chip (testChip), on Tests and over
// its counters. No boxes: a test or a trait is its words (and icon), not a pill.
//
// Every fact once (the owner's rule: nothing shown twice on a page). The banner owns the HP, the
// powers and your totals; the side column owns your record with each character; the Moves table
// owns the order and the numbers on each intent. So the crumb is only the way back, a tab is only
// a name, a move's words are only what its intents don't show, and a test's reasons are its
// chip's tooltip on Counters (they are written out on Tests).
//
// The page opens on Moves, or on Counters when the address names a character (a link from a
// character, a card or a run means "as this character"); --tab-<T> picks another.
//
// The plan reads as a plan: drafts carry no mark, your own picks a gold star (standing() in
// foe-details.js). Review mode (--review in the address, entered from the Monsters rail's "Show
// unchecked") is for checking them: drafts get Keep and Drop, and the review bar at the end of the
// main column copies your marks as a message for Claude (rebuild-spec §4.2). In review mode only,
// the open character tab's "n to check" turns it off (reviewToggle) and the others show a dot while
// they have drafts left. The character whose plan is open is the one reviewed.
// The tab opens on the character in the address, else the one you fought it with most, else the
// first with a plan (foes.js defaultCharacter).
import {
  KIND_NODE, counterRow, createReview, findFoe, foeContext, foeStage, hpText, intentIcon, powerIcon,
  powerName, powerText, reviewBar, reviewToggle, reviewToggleWords, standing, testChip, zoneLabel,
} from './foe-details.js';
import { src } from './art.js';
import { findRows } from './find-row.js';
import { intentParts, moveTable } from './foe-moves.js';
import { fightMonsters, fightTags, similarFights } from './foe-plan.js';
import {
  avoidFor, countersFor, defaultCharacter, foeFights, foeRecords, notesForFoe, planFor, reviewKey, waysFor, wayOf,
} from './foes.js';
import { charIcon, detailPage, groupHead, nodeArt, recordBars, stats, tabs } from './kit.js';
import { returnHref } from './peek.js';
import { MONSTER_TABS, eventHref, href, monsterHref, testHref } from './routes.js';
import { CHARACTERS } from './stats.js';
import { dateLabel, h, icon } from './ui.js';
import { humanize } from './view-shared.js';

const KIND_WORDS = { boss: 'boss', elite: 'elite', hard: 'hallway fight', easy: 'hallway fight', event: 'event fight' };
const RULE_WORDS = { never: 'never twice in a row', once: 'once a fight' };
const upperFirst = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const pct = (x) => `${Math.round(x * 100)}%`;
const mean = (list) => (list.length ? list.reduce((s, x) => s + x, 0) / list.length : null);
const oneDecimal = (x) => String(Math.round(x * 10) / 10);

// ---- The banner --------------------------------------------------------------------------

// Where you fight it: a boss's own arena over its act's scene (a boss with no arena of its own
// shows the act), another fight its act's scene, an event fight its event's picture.
function sceneOf(foe) {
  if (foe.zone) return [foe.kind === 'boss' ? src.scene(foe.id) : null, src.scene(foe.zone)].filter(Boolean);
  return foe.event ? [src.event(foe.event)] : [];
}

// Its HP: one monster's range, or each monster's in a group. A group whose monsters share one
// range says it once ("46–52 HP each"): their names are already under their figures.
function hpLine(foe, facts) {
  const ids = fightMonsters(foe, facts);
  if (!ids.length) return null;
  const each = [...new Set(ids.map((id) => hpText(facts.monsters[id].hp)))];
  const text = ids.length === 1 ? each[0]
    : each.length === 1 && facts.monsters[ids[0]].hp ? `${each[0]} each`
      : ids.map((id) => `${facts.monsters[id].name} ${hpText(facts.monsters[id].hp)}`).join(' · ');
  return h('span.hero-hp', null, icon('heart', 18), text);
}

const andList = (list) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`);

// The powers it starts with, on the HP's line: the game's icon (its amount in the corner) and the
// name; tap one for what it does. One power several monsters of a group have, doing the same, is
// one mark, its tip naming who has it.
function powerMarks(foe, facts) {
  const ids = fightMonsters(foe, facts);
  const marks = new Map();
  for (const id of ids) {
    const m = facts.monsters[id];
    for (const p of m.powers ?? []) {
      const key = [powerName(p.power, facts), p.amount, powerText(p.power, facts, p.amount ?? null, p.text ?? null)].join('|');
      if (!marks.has(key)) marks.set(key, { p, who: new Set() });
      marks.get(key).who.add(m.name);
    }
  }
  return [...marks.values()].map(({ p, who }) => powerIcon(p, facts, { size: 'sm', named: true, note: ids.length > 1 ? andList([...who]) : null }));
}

// Your record against it: how often it killed you, what it cost and how long it took.
function heroFacts(foe, runs) {
  const fights = foeFights(runs, foe.id);
  if (!fights.length) return h('p.label', null, 'Never fought');
  const deaths = fights.filter((f) => f.fatal).length;
  const turns = mean(fights.map((f) => f.turns).filter(Number.isFinite));
  return stats([
    { value: `${deaths} of ${fights.length}`, label: 'Killed you', tone: deaths ? 'bad' : '', title: `Killed you in ${deaths} of your ${fights.length} fights with it` },
    { value: String(Math.round(mean(fights.map((f) => f.dmg)))), label: 'Avg HP lost' },
    turns !== null ? { value: oneDecimal(turns), label: 'Avg turns' } : null,
  ]);
}

// ---- Moves -------------------------------------------------------------------------------

// A move's intents, the way the game floats them: an attack with its damage, a Block with its
// amount, then what else it does. A move the data doesn't know is the game's "?".
function stepIntents(s) {
  const list = [];
  if (s.dmg !== null && s.dmg !== undefined) list.push({ dmg: s.dmg, hits: s.hits });
  if (s.block) list.push({ block: s.block });
  if (s.heal) list.push({ heal: s.heal });
  const parts = intentParts(s);
  for (const kind of ['buff', 'debuff', 'status', 'summon', 'escape', 'stun', 'sleep']) if (parts.includes(kind)) list.push({ intent: kind });
  return list.length ? list : [null];
}
const intents = (s) => h('span.move-intents', null, stepIntents(s).map((m) => intentIcon(m, { size: 'sm' })));

const PLAIN = { summon: 'calls more monsters', escape: 'runs away', sleep: 'sleeps', stun: 'is stunned' };

// What a move does beyond its intents, in plain words: "Weak 1 on you." Its damage, Block and heal
// are the numbers on its intent icons, so they aren't written again, and two gains of one power
// are one ("gains Strength 3", not "Strength 2 … Strength 1").
function moveWords(s, facts, { rule = null } = {}) {
  const words = [];
  const effects = [];
  for (const e of s.effects) {
    const same = effects.find((x) => x.power === e.power && x.target === e.target);
    if (same && Number.isFinite(same.amount) && Number.isFinite(e.amount)) same.amount += e.amount;
    else effects.push({ ...e });
  }
  for (const e of effects) {
    const amount = e.amount !== null && e.amount !== undefined ? ` ${e.amount}` : '';
    words.push(e.target === 'self' ? `gains ${powerName(e.power, facts)}${amount}` : `${powerName(e.power, facts)}${amount} on you`);
  }
  const parts = intentParts(s);
  if (parts.includes('status')) words.push('adds a Status card to your deck');
  for (const [kind, said] of Object.entries(PLAIN)) if (parts.includes(kind)) words.push(said);
  if (rule) words.push(rule);
  return words.length ? `${upperFirst(words.join(', '))}.` : '';
}

function moveRow(s, facts, turn, { odds = false, rule = null } = {}) {
  return h('div.move-row', null,
    h(`span.move-turn${odds ? '.is-odds' : ''}`, null, turn ?? ''),
    intents(s),
    h('b.move-name', null, s.name ?? humanize(s.id)),
    h('span.move-words', null, moveWords(s, facts, { rule })));
}

// The move a monster's first row makes on turn t, where the order says: its opening, then its
// loop; null once it turns random or the order isn't known.
function moveAt(row, t) {
  const at = row.opening.find((s) => s.turn === t);
  if (at) return at;
  if (row.loop === null || row.pool.length || !row.opening.length) return null;
  const n = row.opening.length;
  if (t - 1 < n || row.opening.some((s) => !s.turn)) return null;
  return row.opening[row.loop + ((t - 1 - row.loop) % (n - row.loop))] ?? null;
}

// The first turns at a glance, for a group: T1 to T6, one intent per monster, as far as the order
// is known, under a group head of their own. One monster's rows already read T1, T2… with the
// loop under them, so for it the strip would say the table twice.
function firstTurns(rows) {
  const firsts = rows.filter((r) => r.first);
  if (firsts.length < 2) return null;
  const turns = [];
  for (let t = 1; t <= 6; t++) {
    const moves = firsts.map((r) => moveAt(r, t));
    if (moves.every((m) => !m)) break;
    turns.push(h('span.first-turn', null,
      h('span.first-turn-n', null, `T${t}`),
      h('span.move-intents', null, moves.map((m) => intentIcon(m ? stepIntents(m)[0] : null, { size: 'sm' })))));
  }
  return turns.length ? [groupHead(`First ${turns.length} turns`), h('div.first-turns', null, turns)] : null;
}

// Where a row starts when that isn't its first move: each one's first move by its place in the
// fight ("1st and 3rd: Nasty Bite"), anywhere in its loop, or not known.
function startWords(r) {
  if (r.start === 'random') return 'Starts anywhere in this order, at random';
  if (r.start === 'unknown') return "Where it starts isn't known";
  if (r.start !== 'place') return null;
  const byMove = new Map();
  for (const { at, step } of r.starts) {
    const name = step ? step.name ?? humanize(step.id) : 'at random';
    byMove.set(name, [...(byMove.get(name) ?? []), at]);
  }
  return ['Opens by place', ...[...byMove].map(([name, places]) => `${upperFirst(places.join(' and '))}: ${name}`)].join(' · ');
}

// The first turns, then every move as a row, in the order it uses them: its opening, then what it
// picks at random, the loop it repeats, and the moves outside its usual order. Each monster of a
// group and each phase of a boss is a group of its own; one monster in one phase is "Every move".
function movesTable(foe, rows, facts) {
  const group = fightMonsters(foe, facts).length > 1;
  const glance = firstTurns(rows);
  const parts = [glance];
  for (const r of rows) {
    const who = (group ? [r.name, r.label].filter(Boolean).join(' · ') : r.label) || (glance && rows.length === 1 ? 'Every move' : null);
    if (who) parts.push(groupHead(who));
    const opens = startWords(r);
    if (opens) parts.push(h('p.move-sub', null, opens));
    for (const s of r.opening) parts.push(moveRow(s, facts, s.turn ? `T${s.turn}` : ''));
    if (r.pool.length) {
      const how = r.read === 'unknown' ? 'in an order not known' : 'at random';
      parts.push(h('p.move-sub', null, [upperFirst(`${r.opening.length ? 'then ' : ''}${how}`), RULE_WORDS[r.poolRule] ?? null].filter(Boolean).join(' · ')));
      for (const s of r.pool) {
        const turn = s.chance !== null ? pct(s.chance) : r.read === 'unknown' ? '?' : 'random';
        parts.push(moveRow(s, facts, turn, { odds: true, rule: r.poolRule ? null : RULE_WORDS[s.repeat] ?? null }));
        // What always follows that pick, before the next one.
        for (const next of s.then) parts.push(moveRow(next, facts, '→'));
      }
    }
    if (r.loopFrom) parts.push(h('p.move-loop', null, `repeats from ${r.loopFrom}`));
    if (r.also.length) {
      parts.push(h('p.move-sub', null, 'Sometimes'));
      for (const s of r.also) parts.push(moveRow(s, facts, ''));
    }
    if (r.note) parts.push(h('p.move-note', null, r.note));
  }
  return h('div.moves', null, parts);
}

// ---- Counters ----------------------------------------------------------------------------

// A character has a plan for a fight when the guide gives it counters or cards to avoid there.
const hasPlan = (guide, foeId, char) => countersFor(guide, foeId, char).length > 0 || avoidFor(guide, foeId, char).length > 0;

// One character's plan: each way with its plan and the character's matchup, then a row per test
// with its counters and standard answers, then what not to count on.
function beatPanel(foe, ctx, char) {
  const { guide, names } = ctx;
  const ways = planFor(guide, foe.id, char);
  const planned = hasPlan(guide, foe.id, char);
  const out = [planned ? null : h('p.no-plan', null, `No ${names.character(char)} plan yet`)];
  for (const w of ways) {
    const rows = w.rows.filter((r) => r.answers.length || r.call || r.bad.length);
    if (!w.call && !rows.length) continue;
    const el = h(`div.way${w.way === 'main' ? '' : '.is-alt'}`, null, w.way === 'main' ? groupHead('Main way', { tone: 'gold' }) : groupHead('Other way'));
    if (w.call?.plan) {
      const plan = h('p.way-plan', null, w.call.plan);
      plan.append(...[standing(w.call, ctx, reviewKey(['way', foe.id, w.way]), plan)].filter(Boolean));
      el.append(plan);
    }
    for (const m of rows.map((r) => r.matchup).filter(Boolean)) {
      const line = h(`p.way-matchup.is-${m.tone === 'strong' ? 'strong' : 'weak'}`, null, m.why);
      line.append(...[standing(m, ctx, reviewKey(['matchup', foe.id, char, wayOf(m), m.test]), line)].filter(Boolean));
      el.append(line);
    }
    for (const row of rows) {
      // A test whose answers an earlier way already shows has none of its own here: reading, it
      // is left out; checking, its head stays so the test itself can be kept or dropped.
      if (!row.answers.length && !(row.call && ctx.reviewing)) continue;
      // The test as its chip, as on Tests, its reasons in the tooltip: written out, they said
      // the way's plan over again.
      const chip = testChip(row.test);
      if (row.call?.why) chip.title = row.call.why;
      const head = h('h4.beat-test', null, chip);
      if (row.call) head.append(...[standing(row.call, ctx, reviewKey(['test', foe.id, w.way, row.test]), head)].filter(Boolean));
      el.append(head);
      el.append(...row.answers.map(({ entry, kind }) => counterRow(entry, kind, row.test, foe.id, ctx)));
    }
    const bad = rows.flatMap((r) => r.bad);
    if (bad.length) el.append(groupHead('Don’t count on', { tone: 'bad' }), ...bad.map((entry) => counterRow(entry, 'avoid', entry.test ?? 'other', foe.id, ctx)));
    out.push(el);
  }
  return out.filter(Boolean);
}

// ---- The side ------------------------------------------------------------------------------

// Your last few fights with it: when, who, how it went, and the run. Only a death is said in
// words; a win is the HP it cost, so "Beat it" doesn't fill every row.
function recentRows(fights, names) {
  return h('div.recent-rows', null, fights.map((f) => h(`div.recent-row${f.fatal ? '.is-died' : ''}`, null,
    h('span.recent-when', null, dateLabel(f.start)),
    charIcon(f.character, names.character(f.character), { size: 'sm' }),
    h('span.recent-what', { title: f.fatal ? null : 'Beat it' }, f.fatal
      ? h('b', null, Number.isFinite(f.turns) ? `Died on turn ${f.turns}` : 'Died')
      : `Lost ${Math.round(f.dmg)} HP${Number.isFinite(f.turns) ? ` · ${f.turns} turns` : ''}`),
    h('a.go', { href: href('run', f.runId, { floor: f.floor }), title: `Floor ${f.floor} of that run` }, 'Run ›'))));
}

// ---- The page ------------------------------------------------------------------------------

function notFound() {
  return {
    nav: 'monsters',
    title: 'Monster',
    content: detailPage({
      crumb: [{ href: returnHref('monsters'), label: 'Monsters' }],
      hero: { title: 'No monster by that name', lede: 'It may have been renamed in a game update.' },
    }),
  };
}

export function renderMonster(store, id, params) {
  const base = foeContext(store, '');
  const foe = findFoe(base, id);
  if (!foe) return notFound();
  const { guide, facts, names } = base;
  const records = foeRecords(base.runs, foe.id);
  const wanted = CHARACTERS.includes(params.get('char')) ? params.get('char') : '';
  const char = wanted || defaultCharacter(records, guide, foe.id);
  const guided = waysFor(guide, foe.id).length > 0;
  const reviewing = guided && params.has('review');
  // The open tab, and each tab's link: the one the page opens on needs no --tab.
  const firstTab = wanted && guided ? 'counters' : 'moves';
  const tab = MONSTER_TABS.includes(params.get('tab')) ? params.get('tab') : firstTab;
  const tabHref = (t) => monsterHref(foe.id, { char: wanted, review: reviewing, tab: t === firstTab ? '' : t });

  // The review is the open tab's character's. Keep and Drop listen only while the page is open.
  const offs = [];
  const own = foeContext(store, char);
  const ctx = { ...own, reviewing, listen: (fn) => offs.push(own.review.onChange(fn)) };

  const rows = moveTable(foe, guide, facts);
  const tags = fightTags(foe, guide, facts);
  const main = [];
  if (rows.length) {
    // No aside: how the order goes (same every time, at random, not known) is what the table's
    // turn column and its "repeats" or "at random" lines already say.
    main.push({ id: 'moves', title: 'Moves', href: tabHref('moves'), body: movesTable(foe, rows, facts) });
  }
  let tabBar = null;
  if (guided) {
    const mainWay = waysFor(guide, foe.id)[0];
    main.push({
      id: 'tests',
      title: 'Tests',
      href: tabHref('tests'),
      // The tests and why, and no Traits line: each trait is told elsewhere on the page (Scales by a
      // test, Predictable by the Moves table, Taxes Attacks by the power in the hero).
      body: h('div.test-rows', null, mainWay.tests.map((t) => h('div.test-row', null, testChip(t.test, { href: testHref(t.test, wanted) }), h('p', null, t.why ?? '')))),
    });
    // A tab per character: its icon and name, dim without a plan of its own. Nothing else: your
    // record with each is the side column's, so a count here would say it twice. Reading, a plan
    // shows no checking at all; review mode (entered from the Monsters rail's "Show unchecked")
    // adds the open tab's "n to check", which turns it off, and a gold dot on the others with
    // drafts left. The tabs keep review mode as you move between characters.
    const todo = (c) => createReview(guide, facts, c, names).unmarkedIn(foe.id);
    tabBar = tabs(CHARACTERS.map((c) => {
      const left = reviewing ? todo(c) : 0;
      const open = c === char;
      return {
        href: monsterHref(foe.id, { char: c, review: reviewing }),
        on: open,
        glyph: charIcon(c, null, { size: 'sm' }),
        label: names.character(c),
        badge: !open && left ? `${left} to check` : null,
        action: open && reviewing ? reviewToggle(monsterHref(foe.id, { char }), true, left) : null,
        dim: !hasPlan(guide, foe.id, c),
      };
    }), { label: 'Plan for', cls: '.char-tabs' });
    // Marks change what is left to check, on this tab and (for a way or a test) on the others.
    if (reviewing) ctx.listen(() => CHARACTERS.forEach((c, i) => {
      const tab = tabBar.children[i];
      const left = todo(c);
      const toggle = tab.querySelector('.review-toggle');
      if (toggle) { toggle.textContent = reviewToggleWords(left); return; }
      let badge = tab.querySelector('.tab-todo');
      if (!left) badge?.remove();
      else if (badge) badge.textContent = `${left} to check`;
      else tab.append(badge = h('span.badge.is-gold.tab-todo', null, `${left} to check`));
    }));
    main.push({ id: 'counters', title: 'Counters', href: tabHref('counters'), body: [tabBar, h('div.ways', null, beatPanel(foe, ctx, char))] });
  } else {
    main.push({
      id: 'traits',
      title: 'Traits',
      href: tabHref('traits'),
      body: h('div.test-rows', null, [tags.clock, tags.read, ...tags.all].map((t) => h('div.test-row', null, h('b.trait', null, t.label), h('p', null, t.tip ?? '')))),
    });
  }

  const recent = records.recent;
  const finds = notesForFoe(store.notebook?.notes ?? [], guide, foe, base.runs);
  const side = [
    {
      title: 'Record by character',
      body: recordBars(records.byCharacter.map((r) => ({
        glyph: charIcon(r.character, null, { size: 'sm' }),
        name: names.character(r.character),
        href: guided ? monsterHref(foe.id, { char: r.character }) : null,
        won: r.n - r.deaths, died: r.deaths, n: r.n,
        title: r.n ? `Beat it ${r.n - r.deaths} of ${r.n} times, died ${r.deaths}` : null,
      }))),
    },
    { title: 'Recent fights', body: recent.length ? recentRows(recent, names) : null },
    { title: 'Your finds', body: findRows(finds, { catalog: base.catalog, names, runs: base.runs }, { compact: true }) },
  ];

  const like = similarFights(foe, guide, facts);
  const act = foe.zone ? zoneLabel(foe.zone, names) : null;
  const kind = KIND_WORDS[foe.kind] ?? 'fight';
  const lede = [hpLine(foe, facts), ...powerMarks(foe, facts),
    foe.event ? h('a.go', { href: eventHref(foe.event) }, `From the event ${names.event(foe.event)} ›`) : null].filter(Boolean);
  const root = detailPage({
    // The way back only: the act and the zone are the kicker's, right under it.
    crumb: [{ href: returnHref('monsters', foe.id), label: 'Monsters' }],
    hero: {
      // A banner over where you fight it. The monsters alone: the words beside them give the HP
      // and the powers, and Moves starts with turn 1, so the stage's intent, HP bar and power
      // icons would say it all twice.
      scene: sceneOf(foe),
      art: foeStage(foe, ctx, { size: 'sm', intent: false, hp: false, powers: false }),
      kicker: [nodeArt(KIND_NODE[foe.kind] ?? 'monster', null, { size: 'sm' }),
        act ? act.replace(/^Act (\d+)/, `Act $1 ${kind}`) : upperFirst(kind)],
      title: foe.name,
      lede: lede.length ? lede : null,
      facts: heroFacts(foe, base.runs),
    },
    main,
    tab,
    side,
    foot: like.length ? [h('span.foot-label', null, 'Fights like this:'), like.map(({ foe: e, shared }) => h('a.go', {
      href: monsterHref(e.id, { char: wanted }), title: shared ? `Also: ${shared.label}` : null,
    }, e.name))] : null,
    // In review mode, your Keep and Drop marks copied as one message for Claude; it shows once you
    // mark one.
    after: reviewing ? reviewBar(ctx.review, { listen: ctx.listen }) : null,
    cls: reviewing ? '.is-reviewing' : '',
  });

  return {
    nav: 'monsters',
    title: foe.name,
    content: root,
    cleanup: () => offs.forEach((off) => off()),
  };
}

