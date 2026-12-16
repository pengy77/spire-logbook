// The Monsters wall, #monsters: every fight in the game, an act at a time, each act a row of
// bosses, a row of elites and a row of hallway fights, then the fights a "?" room can start.
// The rail narrows by act, fight, what it tests your deck for and how it went for you; the
// character picks whose fights the numbers count and whose plan the peek shows, and hides
// nothing. Tapping a fight opens its peek: your record, its first moves, what it tests, the plan
// and a few counters, and its full page (view-monster.js). The frame is view-wall.js, the
// filters facets.js; the markup is design/rebuild-spec.md §3.5 and §2.6.
import { monsterFacets } from './facets.js';
import { createReview, foeArt, hpText, intentIcon, testChip, testClass } from './foe-details.js';
import { moveTable } from './foe-moves.js';
import { fightTags } from './foe-plan.js';
import {
  FOE_SORTS, ZONES, ZONE_ACT, defaultCharacter, foeMatches, foeRecords, monsterEntries, notesForFoe, planFor, sortFoes, waysFor,
} from './foes.js';
import { charIcon, nodeArt, tile } from './kit.js';
import { CHARACTERS } from './order.js';
import { thumbs } from './pieces.js';
import { monsterHref, noteHref, wallHref } from './routes.js';
import { h, icon, plural } from './ui.js';
import { groupedWall, wallView, youSwatch } from './view-wall.js';
import { namer } from './view-shared.js';

// The rows of an act, biggest first, each with the game's map icon.
const ROWS = [
  { key: 'boss', label: 'Bosses', size: 'boss', node: 'boss', kinds: ['boss'] },
  { key: 'elite', label: 'Elites', size: 'elite', node: 'elite', kinds: ['elite'] },
  { key: 'hall', label: 'Hallway fights', size: 'hall', node: 'monster', kinds: ['easy', 'hard'] },
];
const FIGHT_NODE = { hall: 'monster', elite: 'elite', boss: 'boss', event: 'unknown_monster' };
const KIND_WORD = { boss: 'boss', elite: 'elite', easy: 'hallway fight', hard: 'hallway fight' };
const actOf = (foe) => ZONE_ACT[foe.zone] ?? foe.act ?? null;

// What the rail draws beside each option: a character's icon, the map's icon for a fight, a test's
// dot, a swatch for how it went for you. An act needs nothing beside "Act 1".
function foeIco(key, value) {
  if (key === 'char') return charIcon(value, null, { size: 'sm' });
  if (key === 'fight') return nodeArt(FIGHT_NODE[value] ?? 'monster', null, { size: 'sm' });
  if (key === 'test') return h(`span.test-dot.${testClass(value)}`);
  if (key === 'you') return youSwatch(value);
  return null;
}

export function renderMonsters(store, params) {
  const { index, catalog } = store;
  const facts = store.foeFacts ?? { encounters: {}, monsters: {}, powers: {} };
  const guide = store.foeGuide ?? { foes: {}, answers: {} };
  const notes = store.notebook?.notes ?? [];
  const names = namer(catalog);

  // The character counts whose fights the tiles show and whose plan the peek and the drafts are.
  // It is the rail's own pick, read ahead so the facets can count that character's drafts.
  const char = CHARACTERS.includes(params.get('char')) ? params.get('char') : '';
  const review = char ? createReview(guide, facts, char, names) : null;
  const facets = monsterFacets(guide, { catalog, unchecked: review ? (id) => review.unmarkedIn(id) : null });
  const runs = char ? index.runs.filter((r) => r.character === char) : index.runs;
  const entries = monsterEntries(facts, runs, names);
  const ctx = { catalog, facts, guide };
  const findOf = new Map();
  const finds = (foe) => {
    if (!findOf.has(foe.id)) findOf.set(foe.id, notesForFoe(notes, guide, foe, index.runs));
    return findOf.get(foe.id);
  };
  // Showing the unchecked fights ("Show unchecked" in the rail's foot) opens them in review mode,
  // Keep and Drop ready.
  const checking = Boolean(review) && String(params.get('you') ?? '').split(',').includes('drafts');
  const hrefOf = (id) => monsterHref(id, { char, review: checking });

  // ---- Tiles: the monsters standing together and the name, nothing under it, so the wall reads
  // as the game's bestiary. Dim when you never fought it. How it went is the peek's to say, and
  // the rail's "Killed you" and the "Killed you most" sort find the ones that beat you.
  function foeTile(foe, onclick) {
    const list = finds(foe);
    return tile({
      id: foe.id, href: hrefOf(foe.id), onclick, expanded: false,
      cls: foe.stats ? '' : '.is-dim',
      picture: foeArt(foe, ctx, 'tile-foes'),
      name: foe.name,
      find: !list.length ? null : list[0].kind === 'trap' ? 'trap' : 'find',
    });
  }

  // ---- Layout: in the climb's order, a section per act, a row per kind of fight; the fights a
  // "?" room starts after Act 3, and any the game data doesn't place after them. Sorted by your
  // numbers, one wall: the fights you met first, then the rest under their own heading.
  function climbLayout(list, tileOf) {
    const section = (title, sub, rows) => h('section.wall-sec', null,
      h('header.wall-sec-head', null, h('h2.wall-sec-title', null, title), sub ? h('span.wall-sec-sub', null, sub) : null),
      rows);
    const row = (r, fights) => [
      h('p.wall-row-label', null, nodeArt(r.node, null, { size: 'sm' }), r.label),
      h(`div.wall.is-${r.size}`, null, fights.map(tileOf)),
    ];
    const acts = [...new Set(Object.values(ZONE_ACT))].sort();
    const out = acts.map((act) => {
      const fights = list.filter((f) => f.kind !== 'event' && actOf(f) === act);
      if (!fights.length) return null;
      const zones = ZONES.filter((z) => ZONE_ACT[z] === act).map((z) => names.act(z)).join(' · ');
      return section(`Act ${act}`, zones, ROWS.map((r) => {
        const here = fights.filter((f) => r.kinds.includes(f.kind));
        return here.length ? row(r, here) : null;
      }));
    });
    const events = list.filter((f) => f.kind === 'event');
    if (events.length) out.push(section('Event fights', 'A "?" room that turned into a fight', h('div.wall.is-hall', null, events.map(tileOf))));
    const placed = new Set([...out.flatMap((s) => (s ? [...s.querySelectorAll('.tile[data-id]')].map((t) => t.dataset.id) : []))]);
    const rest = list.filter((f) => !placed.has(f.id));
    if (rest.length) out.push(section('Other fights', 'From your runs; the game data does not place them', h('div.wall.is-hall', null, rest.map(tileOf))));
    return out;
  }
  const unmetLevel = { key: (foe) => Boolean(foe.stats), head: (met) => (met ? null : { label: 'Not fought yet' }) };

  // ---- The peek
  // HP: the fight's monsters added up, as the game's numbers at Ascension 10.
  function fightHp(foe) {
    const hps = (foe.monsters ?? []).map((m) => facts.monsters?.[m]?.hp).filter(Boolean);
    if (!hps.length || hps.length !== (foe.monsters ?? []).length) return null;
    return [hps.reduce((s, x) => s + x[0], 0), hps.reduce((s, x) => s + x[1], 0)];
  }
  function recordLine(foe) {
    const s = foe.stats;
    const who = char ? ` as ${names.character(char)}` : '';
    if (!s) return h('p.peek-record', null, `Never fought${who}`);
    if (s.killedYou) return h('p.peek-record.is-bad', null, icon('skull', 14), `Killed you ${s.killedYou} of ${plural(s.n, 'time')}${who}`);
    return h('p.peek-record.is-good', null, `Beat it ${s.n === 1 ? 'once' : s.n === 2 ? 'twice' : `${s.n} times`}${who}`);
  }
  // Its first moves, from the first row of its move table: up to four, ↻ when they repeat.
  function firstMoves(foe) {
    const first = moveTable(foe, guide, facts)[0];
    if (!first) return null;
    const steps = (first.opening.length ? first.opening : first.pool).slice(0, 4);
    if (!steps.length) return null;
    const moveOf = (s) => facts.monsters?.[first.monster]?.moves?.[s.id] ?? null;
    const loops = first.opening.length && first.loop !== null && first.opening.length <= 4;
    const label = first.opening.length ? (first.opening[0].turn ? 'First moves' : 'Moves in order')
      : first.read === 'unknown' ? 'Moves, order not known' : 'Moves, at random';
    return h('div.peek-moves', { 'aria-label': label },
      steps.map((s) => h('span.peek-move', { title: s.turn ? `Turn ${s.turn}: ${s.name ?? 'unknown'}` : s.name ?? null },
        h('span.peek-intent', null, intentIcon(moveOf(s), { size: 'sm' })),
        h('span.peek-move-name', null, s.name ?? '?'))),
      loops ? h('span.peek-loop', { title: `Repeats from ${first.loopFrom}` }, '↻') : null);
  }
  function foePeek(foe) {
    const act = actOf(foe);
    const kicker = foe.kind === 'event'
      ? 'Event fight'
      : [`${act ? `Act ${act} ` : ''}${KIND_WORD[foe.kind] ?? 'fight'}`, foe.zone ? names.act(foe.zone) : null].filter(Boolean).join(' · ');
    const hp = fightHp(foe);
    const way = waysFor(guide, foe.id)[0] ?? null;
    const who = char || defaultCharacter(foeRecords(index.runs, foe.id), guide, foe.id);
    const plan = way ? planFor(guide, foe.id, who)[0] : null;
    // A counter per test, its first piece, up to three.
    const pieces = [];
    for (const r of plan?.rows ?? []) {
      const p = r.answers[0]?.entry.items?.[0];
      if (p && !pieces.some((x) => (x.card ?? x.relic) === (p.card ?? p.relic))) pieces.push(p);
      if (pieces.length === 3) break;
    }
    const tags = way ? null : fightTags(foe, guide, facts);
    const note = finds(foe)[0] ?? null;
    return {
      name: foe.name,
      kicker: kicker.charAt(0).toUpperCase() + kicker.slice(1),
      num: hp ? [icon('heart', 16), h('span', { title: `${hpText(hp)} at Ascension 10` }, hp[0] === hp[1] ? hp[0] : `${hp[0]}–${hp[1]}`)] : null,
      body: [
        recordLine(foe),
        firstMoves(foe),
        way ? h('div.test-chips', null, way.tests.map((t) => testChip(t.test, { size: 'sm', href: wallHref('monsters', { char, test: t.test }) }))) : null,
        way?.plan ? h('p.peek-plan', null, h('b.peek-who', null, `${names.character(who)}:`), ' ', way.plan) : null,
        pieces.length ? thumbs(pieces, catalog) : null,
        tags ? h('div.peek-tags', null, [tags.clock, tags.read].map((t) => h('span.badge', { title: t.tip }, t.label))) : null,
        note ? h(`a.peek-find${note.kind === 'trap' ? '.is-trap' : ''}`, { href: noteHref(note.id) },
          h('span.peek-find-mark', { 'aria-hidden': 'true' }, note.kind === 'trap' ? '!' : '✦'), `In a ${note.kind === 'trap' ? 'trap' : 'find'}: `, h('b', null, note.title)) : null,
      ],
      href: hrefOf(foe.id),
    };
  }

  // ---- The rail's last line: how many of the drafts the picked character's fights show you have
  // checked, by the same rule as Plans to check and each page's "n to check".
  function reviewFoot(picks) {
    const c = review?.fightCounts();
    if (!c?.total) return null;
    const left = c.total - c.marked;
    return [
      h('span', null, h('b', null, `${c.marked}/${c.total}`), ` checked for ${names.character(char)}`),
      left && !picks.you.includes('drafts') ? h('a.go', { href: wallHref('monsters', { char, you: 'drafts' }) }, 'Show unchecked') : null,
    ];
  }

  const climb = { ...FOE_SORTS[0], label: 'Climb order' };
  return wallView(store, params, 'monsters', {
    title: 'Monsters',
    noun: (n) => (n === 1 ? 'fight' : 'fights'),
    searchLabel: 'Find a fight',
    facets,
    entries,
    matches: (foe, q) => foeMatches(foe, q, facts),
    sorts: () => [climb, ...FOE_SORTS.slice(1)],
    order: (list, sortKey) => {
      const { met, unmet } = sortFoes(list, sortKey);
      return [...met, ...unmet];
    },
    layout: (list, { sortKey, tileOf }) => (sortKey === climb.key
      ? climbLayout(list, tileOf)
      : groupedWall(list, { size: 'elite', level: unmetLevel, tileOf })),
    tile: foeTile,
    peek: foePeek,
    ico: foeIco,
    foot: reviewFoot,
    empty: 'No fights yet: the game data (foe-facts.json) and your runs are both empty.',
  });
}
