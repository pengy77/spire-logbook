// The pieces a monster is drawn with, shared by the Monsters wall's peek (view-foes.js) and the
// monster's own page (view-monster.js): the fight as you meet it (foeStage), its intents and
// powers as the game draws them, the test tags, how far a counter can be trusted, and the draft
// review: a draft's mark, or Keep and Drop in review mode (standing), and the bar that copies your
// marks as a message for Claude (reviewBar). The counting is in foes.js, the moves in foe-moves.js.
import { art, src } from './art.js';
import { AXES } from './build.js';
import { moveKind, moveNumber as intentNumber, powerText } from './foe-moves.js';
import { fightMonsters, fightRows } from './foe-plan.js';
import {
  RELY, REVIEW_STORE, TESTS, WAYS, ZONE_ACT, characterHasGuide, draftKeysIn, entryKey, monsterEntries, pieceIds, wayOf, reviewKey,
  reviewText,
} from './foes.js';
import { peekName } from './peek.js';
import { thumbs } from './pieces.js';
import { href, noteHref } from './routes.js';
import { CHARACTERS } from './stats.js';
import { thornsMath } from './thorns.js';
import { h, icon, svg, withTip } from './ui.js';
import { humanize, namer } from './view-shared.js';

// ---- Context --------------------------------------------------------------------------

// What every piece below reads. char: the character picked on the wall or the page, or ''.
// Counters are one character's: the picked one, else the first with a guide.
export function foeContext(store, char = '') {
  const { index, catalog } = store;
  const facts = store.foeFacts ?? { encounters: {}, monsters: {}, powers: {} };
  const guide = store.foeGuide ?? { foes: {}, answers: {} };
  const names = namer(catalog);
  const guideChar = char || CHARACTERS.find((c) => characterHasGuide(guide, c)) || '';
  return {
    store, facts, guide, catalog, names, runs: index.runs, char, guideChar,
    review: createReview(guide, facts, guideChar, names),
    // Review mode (--review on the page): drafts get Keep and Drop. Otherwise a draft is only
    // marked as one, and the page reads as a plan.
    reviewing: false,
    // Keep and drop buttons listen to the review; a view that gets replaced passes its own.
    listen: () => {},
  };
}

// A fight with your record against it, or null when neither the facts nor your runs know it.
export function findFoe(ctx, id) {
  return monsterEntries(ctx.facts, ctx.runs, ctx.names).find((e) => e.id === id) ?? null;
}

// ---- Icons ----------------------------------------------------------------------------

const LINE = { fill: 'none', stroke: 'currentColor', 'stroke-width': '1.9', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
const PATHS = {
  crowd: ['M7.5 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z', 'M16.5 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z', 'M2.5 20c0-3 2.2-5.5 5-5.5s5 2.5 5 5.5', 'M11.5 20c0-3 2.2-5.5 5-5.5s5 2.5 5 5.5'],
  // Multi-enemy damage: one blow fanning out to three.
  aoe: ['M3.5 12h5', 'M8.5 12 19 5', 'M8.5 12H20', 'M8.5 12 19 19', 'm16 4.5 3 .5-.5 3', 'm17.5 9.5 2.5 2.5-2.5 2.5', 'm16 19.5 3-.5-.5-3'],
  skills: ['M3.5 5.5h17v13h-17z', 'M4.5 3.5l15 17'],
  cap: ['M4 4.5h16', 'M12 20.5V9', 'm7.5 13.5 4.5-4.5 4.5 4.5'],
  junk: ['M9 3h9a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z', 'm11 8 5 5', 'm16 8-5 5', 'M4 7.5V19a2 2 0 0 0 2 2h9.5'],
  artifact: ['M12 2.5 20 7v10l-8 4.5L4 17V7l8-4.5Z', 'M12 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6Z'],
  hand: ['M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1', 'M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1'],
  block: ['M12 2.5 20 5.5v6c0 5-3.4 8.5-8 10-4.6-1.5-8-5-8-10v-6l8-3Z'],
  buff: ['M12 19.5v-15', 'm6 10.5 6-6 6 6'],
  debuff: ['M12 4.5v15', 'm6 13.5 6 6 6-6'],
  status: ['M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z', 'M12 9v6', 'M9 12h6'],
  sleep: ['M4.5 6h6l-6 7h6', 'M13.5 11h6l-6 7h6'],
  dice: ['M6 3.5h12A2.5 2.5 0 0 1 20.5 6v12a2.5 2.5 0 0 1-2.5 2.5H6A2.5 2.5 0 0 1 3.5 18V6A2.5 2.5 0 0 1 6 3.5Z', 'M8.5 8.5h.01', 'M12 12h.01', 'M15.5 15.5h.01'],
  loop: ['M17 3.5 20.5 7 17 10.5', 'M3.5 12V10a3 3 0 0 1 3-3h14', 'M7 20.5 3.5 17 7 13.5', 'M20.5 12v2a3 3 0 0 1-3 3h-14'],
  keep: ['m4.5 12.5 5 5 10-11'],
  drop: ['m6 6 12 12', 'M18 6 6 18'],
  star: ['M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9L12 3.5Z'],
  pencil: ['M4 20h4L19.5 8.5l-4-4L4 16v4Z', 'm13.5 6.5 4 4'],
  page: ['M14 3h7v7', 'M21 3l-9 9', 'M18 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5'],
};
// The Build tab's five ratings keep the Build tab's icons.
const AXIS_ICONS = Object.fromEntries(AXES.map((a) => [a.key, a.icon]));
// The game's own map icon for each kind of fight.
export const KIND_NODE = { boss: 'boss', elite: 'elite', hard: 'monster', easy: 'monster', event: 'unknown_monster' };

export function glyph(name, size = 16) {
  if (AXIS_ICONS[name]) return icon(AXIS_ICONS[name], size);
  if (!PATHS[name]) return icon(name, size);
  return svg('svg', { width: size, height: size, viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false', class: 'icon', ...LINE },
    ...PATHS[name].map((d) => svg('path', { d })));
}

// ---- Small pieces ---------------------------------------------------------------------

// The five ratings keep their role colours (wall.css); the twists share one.
export const testClass = (key) => (TESTS[key]?.axis ? `t-${key}` : 't-twist');

export function testChip(key, { size = 'md', count = null, href = null, current = false } = {}) {
  const meta = TESTS[key] ?? { label: humanize(key) };
  return h(`${href ? 'a' : 'span'}.test-chip.is-${size}`, { class: testClass(key), href, 'aria-current': current ? 'true' : null, title: meta.label },
    h('span.test-dot', null, glyph(key, size === 'sm' ? 12 : 14)),
    h('span', null, size === 'sm' ? meta.short : meta.label),
    count !== null ? h('span.test-count', null, count) : null,
  );
}

function pieceName(p, names) {
  return p.relic ? names.relic(p.relic) : `${names.card(p.card)}${p.up ? '+' : ''}`;
}

export function entryTitle(entry, names) {
  if (entry.label) return entry.label;
  const list = (entry.items ?? []).map((p) => pieceName(p, names));
  if (list.length <= 2) return list.join(' or ');
  return list.length === 3 ? list.join(', ') : `${list.slice(0, 2).join(', ')} +${list.length - 2} more`;
}

const lowerFirst = (s) => (s ? s[0].toLowerCase() + s.slice(1) : s);

export function hpText(hp) {
  if (!hp) return 'HP not listed';
  return hp[0] === hp[1] ? `${hp[0]} HP` : `${hp[0]}–${hp[1]} HP`;
}

// The monsters of a fight, up to three, overlapping.
function monsterIds(foe, catalog) {
  const ids = foe.monsters?.length ? foe.monsters : (catalog.encounters?.[foe.id]?.monsters ?? []);
  return [...new Set(ids)].slice(0, 3);
}

export function foeArt(foe, ctx, cls) {
  const ids = monsterIds(foe, ctx.catalog);
  return h(`div.${cls}`, { 'data-n': ids.length }, ids.map((id) => art(src.monster(id), '', { cls: 'foe-img' })));
}

export const zoneLabel = (zone, names) => (zone ? `Act ${ZONE_ACT[zone] ?? '?'} · ${names.act(zone)}` : 'Event fights');


// ---- Review marks ---------------------------------------------------------------------

function loadMarks() {
  try {
    return JSON.parse(localStorage.getItem(REVIEW_STORE) ?? '{}') ?? {};
  } catch {
    return {};
  }
}

function saveMarks(marks) {
  try {
    localStorage.setItem(REVIEW_STORE, JSON.stringify(marks));
  } catch {
    // Private windows may refuse storage; the marks then last until the page reloads.
  }
}

// Labels for every draft the guide holds for a character, so the review message can name
// marks made on any monster.
function draftLabels(guide, facts, character, names) {
  const labels = {};
  if (!character) return labels;
  const charName = names.character(character);
  // "unconventional, Block:", so the message says which row a mark was made in.
  const where = (way, test) => `${WAYS[way]?.label.toLowerCase() ?? way}${test ? `, ${TESTS[test]?.label ?? test}` : ''}`;
  for (const [foeId, foe] of Object.entries(guide?.foes ?? {})) {
    const foeName = facts?.encounters?.[foeId]?.name ?? names.encounter(foeId);
    for (const w of foe.ways ?? []) {
      if (w.draft) labels[reviewKey(['way', foeId, w.key])] = { foe: foeName, what: `${where(w.key)} way "${w.plan}"` };
      for (const t of w.tests) {
        if (t.draft) labels[reviewKey(['test', foeId, w.key, t.test])] = { foe: foeName, what: `${where(w.key)} way tests ${TESTS[t.test]?.label ?? t.test}` };
      }
    }
    for (const kind of ['counters', 'avoid']) {
      for (const entry of foe[kind]?.[character] ?? []) {
        if (!entry.draft) continue;
        const named = entry.label ? ` (${pieceIds(entry).map((id) => names.card(id)).join(', ')})` : '';
        const rated = kind === 'avoid' || !RELY[entry.rely] ? '' : `, rated ${RELY[entry.rely].label.toLowerCase()}`;
        const what = `${where(wayOf(entry), entry.test)}: ${kind === 'avoid' ? 'bad here' : 'counter'} ${entryTitle(entry, names)}${named}${rated}`;
        labels[reviewKey([kind === 'avoid' ? 'avoid' : 'counter', foeId, character, wayOf(entry), entryKey(entry)])] = { foe: foeName, what };
      }
    }
    for (const m of foe.matchup?.[character] ?? []) {
      if (m.draft) labels[reviewKey(['matchup', foeId, character, wayOf(m), m.test])] = { foe: foeName, what: `${where(wayOf(m), m.test)}: ${m.tone === 'strong' ? 'strong' : 'weak'} spot for ${charName}` };
    }
  }
  for (const [test, list] of Object.entries(guide?.answers?.[character] ?? {})) {
    for (const entry of list) {
      if (entry.draft) {
        const rated = RELY[entry.rely] ? `, rated ${RELY[entry.rely].label.toLowerCase()}` : '';
        labels[reviewKey(['answer', character, test, entryKey(entry)])] = { foe: `${charName} answers`, what: `${TESTS[test]?.label ?? test}: ${entryTitle(entry, names)}${rated}` };
      }
    }
  }
  return labels;
}

export function createReview(guide, facts, character, names) {
  const marks = loadMarks();
  const labels = draftLabels(guide, facts, character, names);
  const listeners = new Set();
  // The drafts each fight's page shows (draftKeysIn), and all of them across the fights.
  const shown = new Map();
  const onPage = (foeId) => {
    if (!shown.has(foeId)) shown.set(foeId, draftKeysIn(guide, foeId, character));
    return shown.get(foeId);
  };
  const onFights = () => new Set(Object.keys(guide?.foes ?? {}).flatMap(onPage));
  const counts = () => {
    const keys = Object.keys(labels);
    const marked = keys.filter((k) => marks[k]);
    return { total: keys.length, marked: marked.length, keep: marked.filter((k) => marks[k] === 'keep').length, drop: marked.filter((k) => marks[k] === 'drop').length };
  };
  return {
    get: (key) => marks[key] ?? null,
    set(key, mark) {
      if (marks[key] === mark) delete marks[key];
      else marks[key] = mark;
      saveMarks(marks);
      listeners.forEach((fn) => fn());
    },
    clear() {
      Object.keys(labels).forEach((k) => delete marks[k]);
      saveMarks(marks);
      listeners.forEach((fn) => fn());
    },
    // Returns a function that stops listening, for views that get replaced.
    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    counts,
    text: () => reviewText(marks, labels, names.character(character)),
    // The drafts not checked yet among those a fight's page shows, standard answers included.
    unmarkedIn: (foeId) => onPage(foeId).filter((k) => !marks[k]).length,
    // How many of the drafts the fights show you have checked: the Monsters rail's count.
    fightCounts: () => {
      const keys = [...onFights()];
      return { total: keys.length, marked: keys.filter((k) => marks[k]).length };
    },
    // The drafts not checked yet among the keys that pass: the character page's standard answers.
    unmarkedWhere: (pass) => Object.keys(labels).filter((k) => !marks[k] && pass(k)).length,
  };
}

// Your own picks are marked, in gold words with a star (gold is what is yours). A draft is the
// rule, not the exception (nearly every row is one), so reading, it carries no words at all; one
// you dropped fades (.is-drop on its row, card). Review mode (ctx.reviewing) gives every draft
// "Draft" with Keep and Drop.
export function standing(entry, ctx, key, card, { you = 'Your pick' } = {}) {
  const { review } = ctx;
  if (entry.from === 'you') return h('span.badge-you', { title: 'You said this' }, glyph('star', 12), you);
  if (!entry.draft) return null;
  if (!ctx.reviewing) {
    const mark = review.get(key);
    card?.classList.toggle('is-keep', mark === 'keep');
    card?.classList.toggle('is-drop', mark === 'drop');
    return null;
  }
  const paint = () => {
    const mark = review.get(key);
    card?.classList.toggle('is-keep', mark === 'keep');
    card?.classList.toggle('is-drop', mark === 'drop');
    keep.setAttribute('aria-pressed', String(mark === 'keep'));
    drop.setAttribute('aria-pressed', String(mark === 'drop'));
  };
  const keep = h('button.vet.is-keep', { type: 'button', title: 'Keep this', onclick: (e) => { e.stopPropagation(); review.set(key, 'keep'); } }, glyph('keep', 13), 'Keep');
  const drop = h('button.vet.is-drop', { type: 'button', title: 'Drop this', onclick: (e) => { e.stopPropagation(); review.set(key, 'drop'); } }, glyph('drop', 13), 'Drop');
  ctx.listen(paint);
  queueMicrotask(paint);
  return h('span.vets', null, h('span.badge-draft', { title: 'Written by Claude, waiting for your check' }, 'Draft'), keep, drop);
}

// The switch between reading a plan and checking its drafts: this page with --review, or without
// it once on (aria-pressed). left: the drafts not checked yet.
export function reviewToggle(href, reviewing, left) {
  const el = h('a.review-toggle', {
    href, 'aria-pressed': String(reviewing),
    title: reviewing ? 'Done checking: hide Keep and Drop' : 'Check the drafts: Keep or Drop each one',
  });
  el.textContent = reviewToggleWords(left);
  return el;
}
export const reviewToggleWords = (left) => (left ? `${left} to check` : 'All checked');

// listen: how the bar hears of new marks; a page passes its own so the bar stops with the page.
export function reviewBar(review, { listen = (fn) => review.onChange(fn) } = {}) {
  const label = h('span.review-count');
  const copy = h('button.btn.is-primary.review-copy', { type: 'button' }, glyph('copy', 14), 'Copy for Claude');
  const clear = h('button.btn.is-ghost.review-clear', { type: 'button', title: 'Clear your keep and drop marks' }, 'Clear');
  const bar = h('div.review-bar', { role: 'status' }, label, copy, clear);
  const paint = () => {
    const c = review.counts();
    bar.hidden = c.marked === 0;
    label.replaceChildren(h('b', null, `${c.marked}/${c.total}`), ' reviewed · ', h('span.is-keep', null, `${c.keep} keep`), ' · ', h('span.is-drop', null, `${c.drop} drop`));
  };
  copy.addEventListener('click', async () => {
    const text = review.text();
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = h('textarea', { value: text, style: 'position:fixed;opacity:0' });
      document.body.append(area);
      area.select();
      document.execCommand('copy');
      area.remove();
    }
    copy.replaceChildren(glyph('keep', 14), 'Copied, paste it to Claude');
    setTimeout(() => copy.replaceChildren(glyph('copy', 14), 'Copy for Claude'), 2400);
  });
  clear.addEventListener('click', () => review.clear());
  listen(paint);
  paint();
  return bar;
}


// ---- How it fights --------------------------------------------------------------------

// A power's words, with this fight's amount in them, are powerText() in foe-moves.js.
export { powerText } from './foe-moves.js';

// The intent a move shows (moveKind) and its number (intentNumber) come from foe-moves.js.
// The game's own icon for each intent, and a site icon in case one is missing.
const INTENT_ART = { attack: 'attack', block: 'defend', heal: 'heal', buff: 'buff', debuff: 'debuff', status: 'status', summon: 'summon', escape: 'escape', stun: 'stun', sleep: 'sleep', unknown: 'unknown' };
const KIND_GLYPH = { attack: 'damage', block: 'block', heal: 'heart', buff: 'buff', debuff: 'debuff', status: 'status', sleep: 'sleep', stun: 'sleep', summon: 'crowd', escape: 'arrow', unknown: 'event' };

// An intent as the game floats it over a monster: the icon, with its number in the corner.
// No move: the game's "?" (what comes next depends on the fight).
export function intentIcon(move, { size = 'md' } = {}) {
  const kind = move ? moveKind(move) : 'unknown';
  const n = move ? intentNumber(move, kind) : '';
  return h(`span.intent.is-${size}.is-${kind}`, null,
    art(src.intent(INTENT_ART[kind]), '', { cls: 'intent-img', fallback: () => h('span.intent-alt', null, glyph(KIND_GLYPH[kind], 20)) }),
    n ? h('b.intent-num', null, n) : null);
}

export const powerName = (id, facts) => facts.powers?.[id]?.name ?? humanize(id);

// A power as the game draws it, its icon with the amount in the corner. interactive: tap it for
// the game's text; inside a move it is part of the move's own tip instead. named: its name beside
// the icon, the whole of it the thing to tap (a monster page's banner).
export function powerIcon(p, facts, { size = 'md', interactive = true, note = null, named = false } = {}) {
  const name = powerName(p.power, facts);
  const amount = p.amount ?? null;
  const label = `${name}${amount !== null ? ` ${amount}` : ''}`;
  const face = [
    art(src.power(p.power), '', { cls: 'pow-img', fallback: () => h('span.pow-alt', null, name.slice(0, 2)) }),
    amount !== null ? h('b.pow-num', null, amount) : null,
  ];
  if (!interactive) return h(`span.pow.is-${size}`, { title: label }, face);
  const tip = () => h('div.tip-body', null,
    h('strong', null, label),
    note ? h('div.tip-meta', null, note) : null,
    h('p', null, powerText(p.power, facts, amount, p.text)));
  if (named) return withTip(h('button.pow-named', { type: 'button', 'aria-label': label }, h(`span.pow.is-${size}`, null, face), h('span.pow-word', null, name)), tip);
  return withTip(h(`button.pow.is-${size}`, { type: 'button', 'aria-label': label }, face), tip);
}

const hpWords = (hp) => (!hp ? '?' : hp[0] === hp[1] ? String(hp[0]) : `${hp[0]}–${hp[1]}`);

// The fight as you meet it: each monster standing in its act, what it does on turn 1 floating
// over its head, and its HP bar and powers at its feet, the way the game draws a fight. intent,
// hp, powers: false leaves that part off (the monster page's hero says them in words).
export function foeStage(foe, ctx, { size = 'lg', intent = true, hp = true, powers = true } = {}) {
  const { facts } = ctx;
  const ids = fightMonsters(foe, facts).slice(0, 4);
  if (!ids.length) return foeArt(foe, ctx, `stage.is-${size}`);
  const rows = fightRows(foe, ctx.guide, facts);
  return h(`div.stage.is-${size}`, { 'data-n': ids.length }, ids.map((id) => {
    const m = facts.monsters[id];
    const row = rows.find((r) => r.monster === id);
    const firstId = row && !row.start && !((row.random || row.unknown) && !row.opening) ? row.moves[0] : null;
    const first = firstId ? m.moves[firstId] ?? null : null;
    return h('figure.stage-foe', null,
      intent ? h('span.stage-intent', { title: first ? `Turn 1: ${first.name}` : 'Its first move depends on the fight' }, intentIcon(first, { size: size === 'lg' ? 'lg' : 'md' })) : null,
      art(src.monster(id), m.name, { cls: 'stage-img' }),
      hp ? h('span.hpbar', { title: `${m.name}: ${hpText(m.hp)} at Ascension 10, which every recorded run is` }, h('b', null, hpWords(m.hp))) : null,
      powers && m.powers?.length ? h('span.stage-powers', null, m.powers.map((p) => powerIcon(p, facts, { note: ids.length > 1 ? m.name : 'Always on' }))) : null,
      ids.length > 1 ? h('figcaption.stage-name', null, m.name) : null);
  }));
}

// ---- Counters -------------------------------------------------------------------------

// How far a counter can be trusted: three bars, and the word when there's room.
export function relyMeter(rely, { word = true } = {}) {
  const r = RELY[rely];
  if (!r) return null;
  return h(`span.rely.is-${rely}`, { title: `${r.label}: ${r.tip}` },
    h('span.rely-bars', { 'aria-hidden': 'true' }, [1, 2, 3].map((i) => h(i <= r.bars ? 'i.is-on' : 'i'))),
    word ? h('span.rely-word', null, r.label) : null);
}

export const answerKeyOf = (kind, entry, foeId, ctx, test) => (kind === 'answer'
  ? reviewKey(['answer', ctx.guideChar, test, entryKey(entry)])
  : reviewKey([kind, foeId, ctx.guideChar, wayOf(entry), entryKey(entry)]));

export function answerTitle(entry, names) {
  const title = entryTitle(entry, names);
  return entry.plus ? `${title} + ${lowerFirst(entry.plus.label)}` : title;
}

// A Thorns counter's math (thorns.js), under its why: each of the monster's moves before your
// turn `by`, its intent as the game floats it and what Thorns hits back for, then the sum and
// what is left for you to deal. Nothing when the order isn't known that far.
function thornsLine(entry, foeId, ctx) {
  const foe = entry.thorns && foeId ? findFoe(ctx, foeId) : null;
  const math = foe ? thornsMath(foe, ctx.guide, ctx.facts, entry.thorns) : null;
  if (!math) return null;
  const hit = (t) => `${t.step.name}: ${t.hits ? `${t.hits} ${t.hits === 1 ? 'hit' : 'hits'} × ${math.amount} Thorns` : 'no attack'}`;
  return h('div.thorns-math', null,
    h('div.first-turns.thorns-turns', null,
      math.turns.map((t) => h('span.first-turn', { title: hit(t) },
        h('span.first-turn-n', null, `T${t.turn}`),
        intentIcon(t.step, { size: 'sm' }),
        h(`b.thorns-dmg${t.dmg ? '' : '.is-none'}`, null, `+${t.dmg}`))),
      h('span.thorns-total', null, h('b', null, `= ${math.total}`), `by your turn ${math.by}`)),
    h('p.thorns-left', null, h('b', null, String(math.left)), ` of its ${math.hp} HP left for you: `, h('b', null, String(math.each)), ' a turn'));
}

// One counter, standard answer or card not to count on. Reading the plan, a row is a glance: its
// cards, its name and how far to trust it (and your star, for your own call); a tap opens its peek
// with the rest: the cards' names when the row has a label, why it works, the Thorns math, what it
// needs, and where it came from. Checking drafts (ctx.reviewing), the row keeps all of it in place,
// with Keep and Drop, because judging a draft needs its why. A dropped row fades (standing()).
// kind: 'counter', 'answer' or 'avoid'; foeId: the fight it is for (null for a standard answer).
// Used by the monster page's Counters, the character page's Answers by need and Discoveries.
export function counterRow(entry, kind, test, foeId, ctx) {
  const { names, catalog } = ctx;
  const avoid = kind === 'avoid';
  const items = [...(entry.items ?? []), ...(entry.plus?.items ?? [])];
  const at = entry.items?.length ?? 0;
  const row = h(`div.counter-row${avoid ? '.is-avoid' : ''}`);
  const note = entry.note ? (ctx.store.notebook?.notes ?? []).find((n) => n.id === entry.note) : null;
  const title = answerTitle(entry, names);
  // The cards' names, when the title is a label ("Big Block") rather than the names themselves.
  const pieces = entry.label ? items.map((p) => pieceName(p, names)).join(', ') : null;
  const links = () => [
    note ? h('a.go', { href: noteHref(note.id), title: note.title }, 'From your finds ›') : null,
    entry.seen ? h('a.go', { href: href('run', entry.seen.run, { floor: entry.seen.floor }) }, 'Where you saw it ›') : null,
  ].filter(Boolean);
  const mark = standing(entry, ctx, answerKeyOf(kind, entry, foeId, ctx, test), row);
  const art = thumbs(items, catalog, { op: (i) => (i && i === at ? '+' : null) });

  if (ctx.reviewing) {
    const foot = [
      // "Needs setup" loses its word when "Needs: …" follows it: the two said it twice.
      avoid ? null : relyMeter(entry.rely, { word: !(entry.rely === 'setup' && entry.needs) }),
      entry.needs ? h('span.counter-tag', null, `Needs: ${entry.needs}`) : null,
      // Where a row comes from matters when you check it, not when you read the plan.
      kind === 'answer' && foeId ? h('span.counter-tag', null, 'standard answer') : null,
      ...links(),
      mark,
    ].filter(Boolean);
    row.append(art, h('div.counter-words', null,
      h('h4.counter-title', null, title),
      pieces ? h('span.counter-names', null, pieces) : null,
      entry.why ? h('p.counter-why', null, entry.why) : null,
      thornsLine(entry, foeId, ctx),
      foot.length ? h('div.counter-foot', null, foot) : null));
    return row;
  }

  const more = Boolean(pieces || entry.why || entry.needs || (entry.thorns && foeId) || note || entry.seen);
  const peekView = () => ({
    name: title,
    kicker: pieces,
    body: [
      entry.why ? h('p.peek-desc', null, entry.why) : null,
      thornsLine(entry, foeId, ctx),
      entry.needs ? h('p.peek-line', null, h('b', null, 'Needs: '), entry.needs) : null,
      links().length ? h('div.peek-links', null, links()) : null,
    ],
  });
  const foot = [avoid ? null : relyMeter(entry.rely), mark].filter(Boolean);
  const words = h('div.counter-words');
  words.append(
    h('h4.counter-title', null, more ? peekName(title, row, peekView, { by: words }) : title),
    foot.length ? h('div.counter-foot', null, foot) : null);
  row.append(art, words);
  return row;
}

export const testLabel = (key) => TESTS[key]?.label ?? (key === 'other' ? 'Also helps' : humanize(key));
