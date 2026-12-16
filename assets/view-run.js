// A single run, act by act. The banner says how it ended, over the place it ended: a win beside the
// boss it beat, a loss beside what killed it. A strip under it gives the whole climb's cost and what
// you started with. Then one column per act, its rows lined up across the three: the act's HP over
// its scene, where its HP went and where it came back from, its moments (a close shave, a combo, a
// lesson; for a lost run, what to do better), the deck's shape at its end, and what else you took.
// Last, the engines, each a line along the climb with its pieces at the floors you took them.
// What explains a number waits in a peek (peek.js): a floor's icon, a list's row, a piece.
// The numbers are run-acts.js's; the drawings run-lines.js's; the look run-page.css's.
import { art, src } from './art.js';
import { AXES, RATING_LABEL, comboFloors, combosAtFloor, profileAtFloor } from './build.js';
import { meterBody, meterName, meterTitle, meterTrack } from './build-panel.js';
import { findPieces, mathRows } from './discoveries.js';
import { findFoe, foeContext, foeStage } from './foe-details.js';
import { KIND_WORDS, findKind, mathLine } from './find-row.js';
import { floorHref, floorPeek } from './floor-card.js';
import { charIcon, detailPage, groupHead, mark, nodeArt, stat, stats } from './kit.js';
import { leadUpFloors, nodeIcon, roomKind } from './nodes.js';
import { OUTCOMES, outcomeKey } from './outcomes.js';
import { peekOn } from './peek.js';
import { cardView, cardWithUpgrade, relicView, thumbs } from './pieces.js';
import { cardHref, noteHref, relicHref } from './routes.js';
import { actsOf, enginesOf, findingsIn, hpScale, momentsOf, startingRelics, tookIn } from './run-acts.js';
import { PANEL_H, actPanel, engineLines, floorArt, shaveChart } from './run-lines.js';
import { deckAtFloor, relicsAtFloor } from './timeline.js';
import { cardOrder } from './order.js';
import { dateLabel, duration, fullDate, h, icon, plural, richText } from './ui.js';
import { badgeChip, floorKindLabel, floorTitle, humanize, kindMark, memory, namer, resultOf } from './view-shared.js';

const COMBAT = new Set(['monster', 'elite', 'boss']);
const ACTS_SHOWN = 3;

// ---- Small pieces -------------------------------------------------------------------------------

const turnsOf = (f) => f.rooms.reduce((sum, r) => sum + (r.turns ?? 0), 0);
const gain = (v, tone) => h(`span.gain.is-${tone}`, null, v);

// A row in a peek: a picture, a name (a link when there is a page), a line under it, a number, and
// a quiet note under the number.
function peekRow(pic, name, sub, value, tone, { href = null, note = null } = {}) {
  return h('div.run-peek-row', null,
    h('span.run-peek-pic', null, pic),
    h('span.run-peek-words', null, href ? h('a.go', { href }, name) : h('b', null, name), sub ? h('span', null, sub) : null),
    h('span.run-peek-num', null, gain(value, tone), note ? h('span', null, note) : null));
}

// What you fought or did on a floor, as words: "Boss reward · Waterfall Giant".
function sourceWords(floor, names) {
  if (!floor) return 'You started with it';
  const kind = roomKind(floor);
  if (COMBAT.has(kind)) return `${{ monster: 'Fight', elite: 'Elite', boss: 'Boss' }[kind]} reward · ${floorTitle(floor, names)}`;
  if (kind === 'shop') return 'Bought at the shop';
  if (kind === 'ancient') return `From ${floorTitle(floor, names)}, as the act began`;
  if (kind === 'event') return `From ${floorTitle(floor, names)}`;
  if (kind === 'treasure') return 'From a chest';
  return floorKindLabel(floor);
}

// The damage you usually take from each fight, from your other runs: Map(encounter → mean), for
// fights seen at least three times.
function usualDamage(index, runId) {
  const seen = new Map();
  for (const r of index.runs) {
    if (r.id === runId) continue;
    for (const f of r.fights ?? []) {
      if (!seen.has(f.id)) seen.set(f.id, []);
      seen.get(f.id).push(f.dmg ?? 0);
    }
  }
  const out = new Map();
  for (const [id, list] of seen) if (list.length >= 3) out.set(id, Math.round(list.reduce((s, v) => s + v, 0) / list.length));
  return out;
}

// ---- The banner ---------------------------------------------------------------------------------

// The floors that set up a death: each a chip that opens the floor's peek. (The fight itself is the
// banner's line.)
function floorChip(f, names, openFloor) {
  const max = f.maxHpBefore || f.maxHp;
  let what = null;
  let title = `Floor ${f.n}: ${floorTitle(f, names)}`;
  if (f.rest?.includes('SMITH')) {
    what = h('span.hf-what.is-warn', null, icon('smith', 12), 'Smith');
    title += `. Smithed at ${f.hpBefore}/${max} HP instead of resting`;
  } else if (f.dmg > 0) {
    what = h('span.hf-what.is-bad', null, `−${f.dmg}`);
    title += `. Lost ${f.dmg} HP`;
  }
  return h('button.hero-floor', { type: 'button', title, onclick: () => openFloor(f.n) }, kindMark(f, 14), h('b', null, `F${f.n}`), what);
}

// The run's marks: Ascension, time, date, co-op, mode, the seed (tap to copy) and its badges.
function runMarks(run, catalog, names) {
  const seed = run.seed ? h('button.btn.is-ghost.is-sm.seed', {
    type: 'button',
    title: 'Copy seed',
    onclick: async (e) => {
      const button = e.currentTarget;
      try {
        await navigator.clipboard.writeText(run.seed);
        button.dataset.copied = 'true';
        setTimeout(() => { delete button.dataset.copied; }, 1400);
      } catch {
        // Clipboard can be blocked. The seed stays visible on the button either way.
      }
    },
  }, icon('copy', 13), h('span', null, run.seed)) : null;
  return h('div.run-marks', null,
    mark('spire', `A${run.ascension}`, `Ascension ${run.ascension}`, { cls: '.hero-mark' }),
    mark('clock', duration(run.runTime), 'Run time', { cls: '.hero-mark' }),
    mark('flag', dateLabel(run.start), fullDate(run.start), { cls: '.hero-mark' }),
    run.coop ? mark(h('span.hero-chars', null, run.partners.map((id) => charIcon(id, names.character(id), { size: 'sm' }))), null,
      `Co-op with ${run.partners.map(names.character).join(', ')}`, { cls: '.hero-mark' }) : null,
    run.mode !== 'standard' ? mark(null, humanize(run.mode), 'Mode', { cls: '.hero-mark' }) : null,
    seed,
    run.badges.map((b) => badgeChip(b, catalog)));
}

// How far up the Spire the run got: one bar per act, filled as far as the run went, in the
// banner's colour. A full act has this many floors.
const ACT_FLOORS = [17, 16, 16];
function climbBar(run, acts) {
  const last = run.floors.at(-1);
  const total = ACT_FLOORS.reduce((s, n) => s + n, 0);
  const bossEnd = outcomeKey(run) !== 'early';
  return h('span.run-climb', { role: 'img', 'aria-label': last ? `Reached floor ${last.n} of ${total}` : 'No floors', title: last ? `Floor ${last.n} of ${total}` : null },
    ACT_FLOORS.map((n, i) => {
      const act = acts[i];
      const fill = !act ? 0 : i < acts.length - 1 || bossEnd ? 1 : Math.min(1, act.floors.length / n);
      return h('i', { style: `--fill:${Math.round(fill * 100)}%` });
    }));
}

// The banner, one of three: a win beside the boss it beat, over that boss's arena; a loss at the
// Act 3 boss beside the boss; a loss before it beside what killed you, over where it happened,
// with the floors that led up to it. Under the words, how far up the Spire the run got. Its facts
// are the last fight's: what you went in with, and how long it lasted.
function banner(run, acts, store, page, openFloor) {
  const { catalog, names } = page;
  const key = outcomeKey(run);
  const outcome = OUTCOMES.find((o) => o.key === key);
  const last = run.floors.at(-1);
  const fight = last?.rooms.find((r) => COMBAT.has(r.kind)) ?? null;
  const eventRoom = !fight ? last?.rooms.find((r) => r.kind === 'event' && r.id) : null;
  const ctx = foeContext(store);
  const foe = fight ? findFoe(ctx, fight.id) : null;
  const href = last ? page.floorHref(last) : null;
  const actId = acts.at(-1)?.id;
  const scene = [
    fight && roomKind(last) === 'boss' ? src.scene(fight.id) : null,
    eventRoom ? src.event(eventRoom.id) : null,
    actId ? src.scene(actId) : null,
  ].filter(Boolean);
  const max = last ? last.maxHpBefore || last.maxHp : 0;
  const where = last ? ` on floor ${last.n}` : '';
  // What beat you, or what you beat, links to its page.
  const named = (text) => (href ? h('a.run-killer', { href }, text) : text);
  const lede = h('span', null, !last ? 'No floors recorded'
    : run.win ? (fight ? ['Beat ', named(floorTitle(last, names)), where] : `Won${where}`)
      : run.killedBy ? [run.abandoned ? 'Abandoned at ' : 'Killed by ', named(names.killer(run.killedBy)), where]
        : `${run.abandoned ? 'Abandoned' : 'Died'}${where}`);
  const facts = last && COMBAT.has(roomKind(last)) ? stats([
    { value: `${last.hpBefore}/${max}`, label: 'Went in at', tone: last.hpBefore / max <= 0.5 ? 'bad' : '' },
    turnsOf(last) ? { value: String(turnsOf(last)), label: plural(turnsOf(last), 'turn').replace(/^\d+ /, '') } : null,
  ]) : null;
  const leadUp = run.win || !last ? [] : leadUpFloors(run).map((n) => run.floors.find((f) => f.n === n)).filter(Boolean);
  const stage = foe ? foeStage(foe, ctx, { size: 'sm', intent: false, hp: false, powers: false }) : null;
  return {
    cls: `.run-banner.is-${key}`,
    scene,
    art: h('div.run-duel', null,
      art(src.character(run.character), names.character(run.character), { cls: 'run-char' }),
      stage ? (href ? h('a.run-foe', { href, title: floorTitle(last, names) }, stage) : h('span.run-foe', null, stage)) : null),
    // A loss before the Act 3 boss names its act: an Act 1 loss reads differently from an Act 3 one.
    kicker: [icon(outcome.icon, 14), key === 'early' && acts.length ? `Lost in Act ${acts.at(-1).n}` : outcome.about],
    title: names.character(run.character),
    lede,
    more: [
      climbBar(run, acts),
      leadUp.length ? h('div.run-hero-floors', null, leadUp.map((f) => floorChip(f, names, openFloor))) : null,
      runMarks(run, catalog, names),
    ],
    facts,
  };
}

// ---- The strip ----------------------------------------------------------------------------------

// The whole climb in a line: HP lost and healed (the acts' totals), fights that cost nothing, the
// cards you smithed and the gold you spent.
function runStrip(run, acts, catalog) {
  const fights = run.floors.filter((f) => COMBAT.has(roomKind(f)));
  const clean = fights.filter((f) => !f.dmg);
  const smithed = run.floors.filter((f) => f.rest?.includes('SMITH')).flatMap((f) => (f.upgraded ?? []).map((id) => ({ id, n: f.n })));
  const spent = run.floors.reduce((s, f) => s + (f.goldSpent ?? 0), 0);
  return h('div.run-strip', null,
    stats([
      { value: String(acts.reduce((s, a) => s + a.lostTotal, 0)), label: 'HP lost', tone: 'bad' },
      { value: String(acts.reduce((s, a) => s + a.healedTotal, 0)), label: 'HP healed', tone: 'good' },
      { value: String(clean.length), label: 'Fights without a scratch', title: `${clean.length} of your ${fights.length} fights cost no HP` },
      { value: String(spent), label: 'Gold spent', tone: 'gold' },
    ]),
    smithed.length ? h('div.run-smithed', null,
      h('div.run-smithed-cards', null, smithed.map((s) => h('span', { title: `Floor ${s.n}` }, cardView({ id: s.id, up: 1 }, catalog, { size: 'mini', interactive: true })))),
      h('span.label', null, 'Smithed')) : null);
}

// Cards as the deck groups them: one of each, with its count, in the game's order.
function grouped(deck, catalog) {
  const by = new Map();
  for (const c of deck) {
    const key = `${c.id}|${c.up ?? 0}`;
    if (!by.has(key)) by.set(key, { card: c, count: 0 });
    by.get(key).count += 1;
  }
  return [...by.values()].sort(cardOrder(catalog, (e) => e.card.id, { pools: false }));
}

// What you started with, and how the deck and relics grew: each opens to show what you ended with.
function startStrip(run, catalog, names) {
  const start = grouped(deckAtFloor(run, 0), catalog);
  const relics = startingRelics(run);
  const finalDeck = grouped(run.deck, catalog);
  const deckBtn = h('button.btn.is-ghost.is-sm.run-grew', { type: 'button' }, 'Deck ', h('b', null, deckAtFloor(run, 0).length), ' → ', h('b', null, run.deck.length));
  const relicBtn = h('button.btn.is-ghost.is-sm.run-grew', { type: 'button' }, 'Relics ', h('b', null, run.relics.length));
  peekOn(deckBtn, () => ({
    name: 'Your deck at the end',
    num: String(run.deck.length),
    body: h('div.run-deck', null, finalDeck.map((e) => cardView(e.card, catalog, { size: 'mini', interactive: true, count: e.count }))),
  }));
  peekOn(relicBtn, () => ({
    name: 'Your relics at the end',
    num: String(run.relics.length),
    body: h('div.run-relics', null, run.relics.map((r) => h('span', { title: `${names.relic(r.id)} · floor ${r.floor}` }, relicView(r.id, catalog, { compact: true, interactive: true })))),
  }));
  return h('div.run-start', null,
    h('span.label', null, 'Started with'),
    h('div.run-start-cards', null, start.map((e) => cardView(e.card, catalog, { size: 'mini', interactive: true, count: e.count }))),
    relics.length ? h('div.run-start-relics', null, relics.map((id) => relicView(id, catalog, { compact: true, interactive: true }))) : null,
    h('div.run-grew-row', null, deckBtn, relicBtn));
}

// ---- An act ---------------------------------------------------------------------------------

const LOST_NAMES = { elite: ['Elite', 'Elites'], boss: ['Boss', 'Bosses'], monster: ['Fight', 'Fights'], event: ['Event', 'Events'], other: ['Other room', 'Other rooms'] };

// What each row of the lists shows as its picture.
function lostIcon(part) {
  if (part.kind === 'boss') return nodeArt(nodeIcon(part.floors[0]), null, { size: 'sm' });
  return nodeArt({ elite: 'elite', monster: 'monster', event: 'event' }[part.kind] ?? 'treasure', null, { size: 'sm' });
}
function healIcon(part, catalog) {
  if (part.source === 'relic') return relicView(part.id, catalog, { compact: true });
  const node = { rest: 'rest_site', event: 'event', shop: 'shop', treasure: 'treasure', fight: 'monster' }[part.source];
  return nodeArt(part.source === 'ancient' ? String(part.id ?? 'ancient').toLowerCase() : node ?? 'event', null, { size: 'sm' });
}
function healName(part, names) {
  if (part.source === 'relic') return names.relic(part.id);
  if (part.source === 'ancient') return names.event(part.id);
  if (part.source === 'event') return part.floors.length > 1 ? 'Events' : 'Event';
  return { rest: 'Rest', shop: 'Shop', treasure: 'Chest', fight: 'In fights' }[part.source] ?? 'Other';
}

// The act's HP lost and healed, each a total over its parts. A part opens to the floors behind it.
function hpLists(act, page) {
  const { run, catalog, names, usual } = page;
  const row = (pic, name, value, tone, render) => {
    const b = h('button.hp-row', { type: 'button' }, h('span.hp-row-pic', null, pic), h('span.hp-row-name', null, name), h(`b.hp-row-num.is-${tone}`, null, value));
    return peekOn(b, render);
  };
  const lost = act.lost.map((p) => {
    const [one, many] = LOST_NAMES[p.kind];
    return row(lostIcon(p), p.floors.length > 1 ? many : one, p.total, 'bad', () => ({
      name: `${p.floors.length > 1 ? many : one} in Act ${act.n}`,
      num: gain(`−${p.total}`, 'bad'),
      body: p.floors.map((f) => {
        const fight = f.rooms.find((r) => COMBAT.has(r.kind));
        const u = fight ? usual.get(fight.id) : null;
        const turns = turnsOf(f);
        const { low, upTo } = act.lows.get(f.n);
        return peekRow(floorArt(f, catalog), floorTitle(f, names),
          [`F${f.n}`, turns ? plural(turns, 'turn') : null, `${f.hpBefore} → ${upTo > low ? `≤${upTo}` : low}`].filter(Boolean).join(' · '),
          `−${f.dmg}`, 'bad', { href: page.floorHref(f), note: Number.isFinite(u) ? `usually ${u}` : null });
      }),
    }));
  });
  const healed = act.healed.map((p) => row(healIcon(p, catalog), healName(p, names), p.total, 'good', () => {
    const desc = p.source === 'relic' ? catalog.relics?.[p.id]?.desc : p.source === 'fight' ? 'Potions, cards or relics: the game doesn’t record which.' : null;
    return {
      name: healName(p, names),
      kicker: `Act ${act.n}`,
      num: gain(`+${p.total}`, 'good'),
      body: [
        desc ? h('p.peek-desc', null, richText(desc)) : null,
        p.floors.map(({ floor: f, v }) => peekRow(floorArt(f, catalog), floorTitle(f, names),
          `F${f.n} · ${f.hpBefore} → ${f.hp}`, `+${v}`, 'good', { href: page.floorHref(f) })),
      ],
      href: p.source === 'relic' ? relicHref(p.id) : null,
      go: 'Open the relic →',
    };
  }));
  const term = (total, label, tone, rows) => h('div.hp-term', null, stat(String(total), label, { tone }), h('div.hp-rows', null, rows));
  return h('div.act-lists', null,
    term(act.lostTotal, 'Lost', 'bad', lost.length ? lost : h('p.quiet', null, 'Nothing')),
    term(act.healedTotal, 'Healed', 'good', healed.length ? healed : h('p.quiet', null, 'Nothing')));
}

// A moment's line: its number (the flag on the act's HP line), what it is, and its floors.
const momentTag = (k, label, floors, tone) => h('p.moment-tag', null,
  h('b.moment-k', null, k), h(`span.label.is-${tone}`, null, label), h('span', null, floors));

const story = (note) => (note.story ? h('figure.find-story', null, h('blockquote', null, note.story)) : null);

// A note's title as a button: its peek holds the working and your words, and the way to the note.
function noteTitle(note, { sub = false } = {}) {
  return peekOn(h('button.moment-open', { type: 'button' }, note.title), () => ({
    name: note.title,
    kicker: KIND_WORDS[findKind(note)],
    body: [sub && note.subtitle ? h('p.find-sub', null, note.subtitle) : null, mathRows(note).map((row) => mathLine(note, row.steps)), story(note)],
    href: noteHref(note.id),
    go: 'Open the note →',
  }));
}

// "A, B and C", for a title.
const and = (list) => list.flatMap((x, i) => (i ? [i === list.length - 1 ? ' and ' : ', ', x] : [x]));

// A close shave: the relics that got you through it, their HP line with and without them; or, with
// none, the fight that cost the most on the way down (the act's line already draws the low). A
// lesson you wrote about it is its title.
function shaveMoment(m, page) {
  const { run, catalog, names, scale } = page;
  const s = m.shave;
  const floorOf = (n) => run.floors.find((f) => f.n === n);
  const saved = s.relics.length > 0;
  const hit = floorOf(s.hit);
  const hitHref = page.floorHref(hit);
  const title = m.note ? noteTitle(m.note, { sub: true })
    : saved ? ['Saved by ', ...and(s.relics.map((r) => h('a', { href: relicHref(r.id) }, names.relic(r.id))))]
      : [hitHref ? h('a', { href: hitHref }, floorTitle(hit, names)) : floorTitle(hit, names), ' nearly killed you'];
  const [from, to] = saved ? [s.floors[0], s.floors.at(-1)] : [s.hit, s.n];
  return h('div.moment', null,
    momentTag(m.k, 'Close shave', from === to ? `F${to}` : `F${from}–${to}`, 'warn'),
    h('p.moment-title', null, title),
    saved ? shaveChart(s, run, {
      scale,
      relicName: s.relics.map((r) => names.relic(r.id)).join(' and '),
      withMark: h('span.shave-with', null, s.relics.map((r) => relicView(r.id, catalog, { compact: true }))),
      foeArt: (f) => floorArt(f, catalog),
      floorPeek: page.floorPeek,
      floorName: (f) => floorTitle(f, names),
    }) : null);
}

// A note learned in the act: what it is, its pieces, and its one line; the rest in its peek.
function noteMoment(m, page) {
  const { note } = m;
  const { items, signs } = findPieces(note);
  return h('div.moment', null,
    momentTag(m.k, KIND_WORDS[findKind(note)], `F${m.n}`, note.kind === 'trap' ? 'bad' : 'gold'),
    h('p.moment-title', null, noteTitle(note)),
    items.length ? thumbs(items, page.catalog, { op: (i) => signs[i] }) : null,
    note.subtitle ? h('p.find-sub', null, note.subtitle) : null);
}

// What a lost run could have done better in the act: each a row that opens to the review's words.
// Unused potions are shown, not told: their pictures in the row, so it opens nothing.
function findingRows(list, catalog) {
  if (!list.length) return null;
  const potionIds = (detail) => String(detail ?? '').replace(/\.$/, '').split(/,\s*/)
    .map((name) => Object.keys(catalog.potions ?? {}).find((id) => catalog.potions[id].name === name)).filter(Boolean);
  return h('div.findings', null,
    groupHead('To do better', { tone: 'bad' }),
    list.map((x) => {
      const potions = x.id === 'unused-potions' ? potionIds(x.detail) : [];
      if (potions.length) {
        return h('p.finding', null, icon(x.icon ?? 'flag', 14), h('span', null, x.title),
          h('span.finding-art', null, potions.map((id) => art(src.potion(id), catalog.potions[id].name, { cls: 'finding-potion' }))));
      }
      return peekOn(h('button.finding', { type: 'button' }, icon(x.icon ?? 'flag', 14), h('span', null, x.title)), () => ({
        name: x.title,
        kicker: x.floors?.length ? `Floor${x.floors.length > 1 ? 's' : ''} ${[...x.floors].sort((a, b) => a - b).join(', ')}` : null,
        body: h('p.peek-desc', null, x.detail),
      }));
    }));
}

// The deck's shape as the act ended: the site's five tests as bars. A bar opens to what is behind it.
function shapeRows(act, page) {
  const { run, catalog } = page;
  const at = act.last.n;
  const profile = profileAtFloor(run, at, catalog);
  if (!profile) return h('div.act-shape', null, groupHead('Deck shape'), h('p.quiet', null, 'No card data for this deck'));
  const have = new Set([...deckAtFloor(run, at).map((c) => c.id), ...relicsAtFloor(run, at).map((r) => r.id)]);
  const ctx = { run, at, catalog, have };
  return h('div.act-shape', null,
    h('div.act-group', null, groupHead('Deck shape'), h('span.act-group-aside', null, plural(profile.size, 'card'))),
    AXES.map((a) => {
      const axis = profile.axes[a.key];
      const rating = (tag) => h(`${tag}.label${axis.rating === 'weak' ? '.is-bad' : axis.rating === 'strong' ? '.is-strong' : ''}`, null, RATING_LABEL[axis.rating]);
      const b = h(`button.shape-row.is-${axis.rating}`, { type: 'button', title: meterTitle(a, axis) },
        meterName(a), rating('span'), meterTrack(a, axis, at));
      return peekOn(b, () => ({
        name: a.label,
        kicker: `End of Act ${act.n}`,
        num: rating('span'),
        body: meterBody(a, axis, ctx),
      }));
    }));
}

// What else you took in the act: the cards (a removed one dimmed) and the relics. Engine pieces
// are on their engine's line, so they aren't here.
function tookRows(act, page) {
  const { run, catalog, engines } = page;
  const { cards, relics } = tookIn(run, act, engines);
  if (!cards.length && !relics.length) return h('div.act-took');
  return h('div.act-took', null,
    groupHead(engines.length ? 'Also took' : 'Took'),
    cards.length ? h('div.took-cards', null, cards.map((c) => h(`span.took${c.gone ? '.is-gone' : ''}`, {
      title: c.gone ? `Floor ${c.n}, removed on floor ${c.gone}` : `Floor ${c.n}`,
    }, cardView({ id: c.id, up: c.up }, catalog, { size: 'mini', interactive: true })))) : null,
    relics.length ? h('div.took-relics', null, relics.map((r) => h(`span.took${r.gone ? '.is-gone' : ''}`, {
      title: r.gone ? `Floor ${r.n}, gone on floor ${r.gone}` : `Floor ${r.n}`,
    }, relicView(r.id, catalog, { compact: true, interactive: true })))) : null);
}

// One act's column: five cells, lined up with the other acts' by the grid (run-page.css).
function actColumn(act, i, page) {
  const { moments, findings, marks, death, run, names } = page;
  const flags = new Map();
  for (const m of moments[i]) flags.set(m.n, [...(flags.get(m.n) ?? []), m.k]);
  // A lost run's "to do better" leads: it is what its page is for.
  const momentList = moments[i].map((m) => (m.kind === 'shave' ? shaveMoment(m, page) : noteMoment(m, page)));
  const todo = findingRows(findings[i], page.catalog);
  return h('section.run-act', { 'aria-labelledby': `act-${act.n}` },
    h('div.act-top', null,
      h('header.run-act-head', null, h('h2.act-title', { id: `act-${act.n}` }, `Act ${act.n}`),
        h('span.act-sub', null, names.act(act.id))),
      actPanel(act, {
        scale: page.scale, flags, marks, first: i === 0,
        death: act.floors.some((f) => f.n === death) ? death : null, ended: run.abandoned ? 'Abandoned' : 'Died',
        floorPeek: page.floorPeek, floorName: (f) => floorTitle(f, names),
      })),
    hpLists(act, page),
    h('div.act-moments', null, todo, momentList),
    shapeRows(act, page),
    tookRows(act, page));
}

// An act the run never reached: its name over a dim scene, so the three columns still read as the
// whole climb.
function unreached(n, id, names) {
  return h('section.run-act.is-unreached', null,
    h('div.act-top', null,
      h('header.run-act-head', null, h('h2.act-title', null, `Act ${n}`), id ? h('span.act-sub', null, names.act(id)) : null),
      h('div.act-panel.is-empty', { style: `height:${PANEL_H}px` }, h('span.label', null, 'Not reached'))),
    h('div'), h('div'), h('div'), h('div'));
}

// ---- The engines ------------------------------------------------------------------------------

function upgradeWords(u, names) {
  if (u.by.kind === 'smith') return `Smithed on floor ${u.n}`;
  if (u.by.kind === 'relic') return `Upgraded by ${names.relic(u.by.id)} on floor ${u.n}`;
  return `Upgraded on floor ${u.n}`;
}

function stationPeek(p, page) {
  const { run, catalog, names } = page;
  const floor = run.floors.find((f) => f.n === p.n);
  const card = p.kind === 'card';
  const name = card ? `${names.card(p.id)}${p.up ? '+' : ''}` : names.relic(p.id);
  const shop = floor && roomKind(floor) === 'shop';
  const desc = card ? null : catalog.relics?.[p.id]?.desc;
  return {
    name,
    kicker: p.n ? `Floor ${p.n} · ${sourceWords(floor, names)}` : 'You started with it',
    body: [
      // A card you upgraded later shows both sides; one you took upgraded, the one.
      h(`div.peek-art${card ? '' : '.is-relic'}`, null,
        !card ? relicView(p.id, catalog, { compact: true })
          : p.ups.length ? cardWithUpgrade({ id: p.id, up: 1 }, catalog, { size: 'md' }) : cardView({ id: p.id, up: p.up }, catalog, { size: 'md' }),
        desc ? h('p.peek-desc', null, richText(desc)) : null),
      p.passed.length ? h('div.peek-tags', null, h('span.peek-label', null, shop ? 'Left on the shelf' : 'Passed on'),
        thumbs(p.passed.slice(0, 4).map((x) => (x.kind === 'relic' ? { relic: x.id } : { card: x.id, up: x.up })), catalog)) : null,
      p.ups.map((u) => h('p.peek-line.run-up', null,
        u.by.kind === 'relic' ? relicView(u.by.id, catalog, { compact: true }) : icon(u.by.kind === 'smith' ? 'smith' : 'event', 14),
        upgradeWords(u, names))),
    ],
    href: card ? cardHref(p.id) : relicHref(p.id),
    go: card ? 'Open the card →' : 'Open the relic →',
  };
}

// Each engine's name (its note, when it has one) over its line, and when it started working.
function enginesBody(page) {
  const { engines, acts, run, catalog } = page;
  if (!engines.length) return null;
  const shown = acts.slice(0, ACTS_SHOWN);
  return [
    h('div.eng-keys', null, engines.map((e) => h('p.eng-key', null,
      h(`span.test-dot.t-${e.need ?? 'none'}`, null, icon(AXES.find((a) => a.key === e.need)?.icon ?? 'cards', 11)),
      e.note ? h('a', { href: noteHref(e.note.id) }, e.title) : h('b', null, e.title),
      // The run file knows what was in the deck, not what you played: "complete", not "working".
      h('span', null, e.working !== null ? `complete from F${e.working}` : 'never complete')))),
    // The same three columns as the acts above, so a piece sits under its floor; an act the run
    // never reached is an empty column.
    h('div.eng-scroll', null, engineLines(engines, shown, run, catalog, {
      stationPeek: (p) => stationPeek(p, page),
      pieceName: (p) => (p.kind === 'card' ? `${page.names.card(p.id)}${p.up ? '+' : ''}` : page.names.relic(p.id)),
      upWords: (u) => upgradeWords(u, page.names),
    })),
  ];
}

// ---- The page ---------------------------------------------------------------------------------

export function renderRun(run, store, params) {
  const { catalog, index } = store;
  const names = namer(catalog);
  const position = index.runs.findIndex((r) => r.id === run.id);
  const newer = position > 0 ? index.runs[position - 1] : null;
  const older = position >= 0 && position < index.runs.length - 1 ? index.runs[position + 1] : null;
  const notes = store.notebook?.notes ?? [];
  const acts = actsOf(run);
  const last = run.floors.at(-1);

  const openFloor = (n) => {
    const button = document.querySelector(`.act-floor[data-n="${n}"]`);
    if (!button) return;
    button.scrollIntoView({ behavior: 'smooth', block: 'center' });
    // Once it has scrolled there, so the peek opens beside it (unless you have left the page).
    setTimeout(() => { if (button.isConnected) button.click(); }, 350);
  };

  const findings = findingsIn(run, acts);
  const page = {
    run, catalog, names, acts, findings,
    engines: last ? enginesOf(run, notes, combosAtFloor(run, last.n, catalog), { since: comboFloors(run, catalog) }) : [],
    moments: momentsOf(run, acts, notes),
    // The floors a finding on the page points at, ticked under their act's line.
    marks: new Set(findings.flat().flatMap((x) => x.floors ?? [])),
    death: run.win ? null : last?.n ?? null,
    scale: hpScale(run),
    usual: usualDamage(index, run.id),
    floorPeek: (f) => floorPeek(f, catalog, { character: run.character }),
    floorHref: (f) => floorHref(f, catalog, run.character),
  };

  const columns = acts.slice(0, ACTS_SHOWN).map((a, i) => actColumn(a, i, page));
  for (let n = acts.length + 1; n <= ACTS_SHOWN; n += 1) columns.push(unreached(n, run.acts?.[n - 1], names));

  const root = detailPage({
    crumb: [{ href: memory.listHash, label: 'Runs' }],
    hero: banner(run, acts, store, page, openFloor),
    main: [
      { id: 'climb', body: [runStrip(run, acts, catalog), startStrip(run, catalog, names)] },
      { id: 'acts', body: acts.length ? h('div.run-acts', null, columns) : h('p.verdict', null, run.review?.verdict ?? 'No floors recorded') },
      { id: 'engines', title: 'Engines', aside: 'Tap a piece for where it came from', body: enginesBody(page) },
    ],
    foot: [
      older ? h('a.pager-link', { href: `#run-${older.id}`, title: `Older run: ${names.character(older.character)}, ${dateLabel(older.start)}` },
        icon('back', 16), charIcon(older.character, null), h('span', null, 'Older')) : null,
      newer ? h('a.pager-link', { href: `#run-${newer.id}`, title: `Newer run: ${names.character(newer.character)}, ${dateLabel(newer.start)}` },
        h('span', null, 'Newer'), charIcon(newer.character, null), icon('arrow', 16)) : null,
    ],
    cls: '.is-run',
  });

  return {
    nav: 'runs',
    title: `${names.character(run.character)} ${resultOf(run).label.toLowerCase()}`,
    mounted: () => {
      // A link to a floor (a discovery's "floor 23") opens that floor's peek.
      const wanted = Number(params?.get('floor'));
      if (wanted) requestAnimationFrame(() => openFloor(wanted));
    },
    content: root,
  };
}
