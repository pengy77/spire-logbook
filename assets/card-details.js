// The pieces of a card's or relic's own page (view-card.js, rebuild-spec §3.8–3.9): what it is, the
// fights it helps in and the ones it doesn't, take or skip with what you chose around it, and how
// it went for each character. The counting is in collection-stats.js and foes.js.
import { collectCards, collectRelics, unmetItem } from './collection-stats.js';
import { foeArt, relyMeter, testChip } from './foe-details.js';
import { guideUsesOf } from './foes.js';
import { charIcon, record } from './kit.js';
import { cardOrder, relicOrder } from './order.js';
import { peekName } from './peek.js';
import { thumbs } from './pieces.js';
import { monsterHref, needHref, testHref } from './routes.js';
import { CHARACTERS } from './stats.js';
import { h } from './ui.js';
import { namer } from './view-shared.js';

// ---- Context --------------------------------------------------------------------------

// What every piece below reads. kind: 'card' or 'relic'.
export function itemContext(store, kind) {
  const { index, catalog } = store;
  return {
    store, kind, catalog,
    names: namer(catalog),
    runs: index.runs,
    runsById: new Map(index.runs.map((r) => [r.id, r])),
    all: kind === 'card' ? collectCards(index.runs) : collectRelics(index.runs),
    guide: store.foeGuide ?? { foes: {}, answers: {} },
    facts: store.foeFacts ?? { encounters: {}, monsters: {}, powers: {} },
    notes: store.notebook?.notes ?? [],
  };
}

const tableOf = (ctx) => (ctx.kind === 'card' ? ctx.catalog.cards : ctx.catalog.relics) ?? {};
export const metaOf = (ctx, id) => tableOf(ctx)[id] ?? {};
export const itemName = (ctx, id) => (ctx.kind === 'card' ? ctx.names.card(id) : ctx.names.relic(id));

// A card or relic in the game that none of your runs has met (collection-stats.js).
export { isMet, unmetItem } from './collection-stats.js';

// Something you met, or anything else in the catalog (a counter you never took), with no runs.
export function findItem(ctx, id) {
  const met = ctx.all.find((e) => e.id === id);
  if (met) return met;
  return tableOf(ctx)[id] ? unmetItem(id) : null;
}

// The ones before and after it in its pool, in the game's own order, met or not, as the wall
// shows them. Wraps around.
export function itemNeighbours(ctx, entry) {
  const pool = metaOf(ctx, entry.id).pool;
  const order = ctx.kind === 'card' ? cardOrder(ctx.catalog) : relicOrder(ctx.catalog);
  const list = Object.keys(tableOf(ctx)).filter((id) => tableOf(ctx)[id].pool === pool).map((id) => ({ id })).sort(order);
  const at = list.findIndex((e) => e.id === entry.id);
  if (at < 0 || list.length < 2) return { prev: null, next: null };
  const pack = (e) => ({ id: e.id, name: itemName(ctx, e.id) });
  return { prev: pack(list[(at - 1 + list.length) % list.length]), next: pack(list[(at + 1) % list.length]) };
}

// ---- Small pieces ---------------------------------------------------------------------

// What a card or relic does, as need tags (testChip, the one tag). Each opens its wall with the
// Does filter on that need, for char ('' for all).
export function roleTags(keys, { char = '', kind = 'card' } = {}) {
  return keys.length ? h('span.test-chips', null, keys.map((key) => testChip(key, { size: 'sm', href: needHref(key, char, kind) }))) : null;
}

// The character a card or relic belongs to, or '' for colorless and shared ones.
export function ownerOf(ctx, id) {
  const pool = String(metaOf(ctx, id).pool ?? '').toUpperCase();
  return CHARACTERS.includes(pool) ? pool : '';
}

const tookWord = (ctx) => (ctx.kind === 'card' ? 'Taken' : 'Held');
const pipOf = (run, names) => ({ win: run.win, href: `#run-${run.id}`, title: `${names.character(run.character)} · ${run.win ? 'Won' : `Died on floor ${run.floor}`}` });

// Take or skip? The runs where you took it against the runs where you only passed it by,
// each run a pip (oldest first) that links to it.
export function takeOrSkip(entry, ctx) {
  const took = new Map();
  for (const s of entry.sightings) took.set(s.runId, (took.get(s.runId) ?? false) || s.took);
  // Relics you held without an offer (the starter, event relics) count as taken.
  for (const id of entry.runs ?? []) took.set(id, true);
  const runs = [...took.keys()].map((id) => ctx.runsById.get(id)).filter(Boolean).sort((a, b) => a.start - b.start);
  return record([
    { glyph: 'check', label: tookWord(ctx), cls: '.is-took', title: 'Runs where you took it', results: runs.filter((r) => took.get(r.id)).map((r) => pipOf(r, ctx.names)) },
    { glyph: 'cross', label: 'Skipped', cls: '.is-skip', title: 'Runs where you passed it by every time', results: runs.filter((r) => !took.get(r.id)).map((r) => pipOf(r, ctx.names)) },
  ]);
}

// What you chose around it, each a thumbnail with how many times: { id, n } lists (tradeoffs).
export function tradeRow(list, ctx, { max = 8 } = {}) {
  const piece = (id) => (ctx.kind === 'card' ? { card: id } : { relic: id });
  return h('div.trades', null, list.slice(0, max).map((x) => h('span.trade', { title: `${itemName(ctx, x.id)}: ${x.n === 1 ? 'once' : `${x.n} times`}` },
    thumbs([piece(x.id)], ctx.catalog), h('b', null, `×${x.n}`))));
}

// ---- Where it helps ---------------------------------------------------------------------

// The fights it is a counter for (or bad against), once per fight and test, with whose plan names
// it. At a glance: the fight's art and name, the test it answers, whose plan it is in and how far
// to trust it. A tap opens its peek: why, and the way to the fight's page (on the first
// character's plan).
function fightRows(uses, ctx, { avoid = false } = {}) {
  const groups = new Map();
  for (const u of uses) {
    const key = `${u.foeId}|${u.test ?? ''}`;
    if (!groups.has(key)) groups.set(key, { ...u, characters: [] });
    groups.get(key).characters.push(u.character);
  }
  return [...groups.values()].map((u) => {
    const foe = { id: u.foeId, ...(ctx.facts.encounters?.[u.foeId] ?? {}) };
    const name = foe.name ?? ctx.names.encounter(u.foeId);
    const row = h(`div.counter-row.is-help${avoid ? '.is-avoid' : ''}`);
    const peekView = () => ({
      name,
      body: u.entry.why ? h('p.peek-desc', null, u.entry.why) : null,
      href: monsterHref(u.foeId, { char: u.characters[0] }),
      go: 'Open the fight →',
    });
    const words = h('div.counter-words');
    words.append(
      h('h4.counter-title', null, peekName(name, row, peekView, { by: words })),
      h('div.counter-foot', null,
        u.test ? testChip(u.test, { size: 'sm', href: testHref(u.test, u.characters.length === 1 ? u.characters[0] : '') }) : null,
        u.characters.map((c) => charIcon(c, ctx.names.character(c), { size: 'sm' })),
        avoid ? null : relyMeter(u.entry.rely)));
    row.append(h('span.help-art', { 'aria-hidden': 'true' }, foeArt(foe, ctx, 'help-foe')), words);
    return row;
  });
}

// The needs it is a standard answer to, once per test, with whose answer it is and why.
function answerRows(answers, ctx) {
  const byTest = new Map();
  for (const a of answers) {
    if (!byTest.has(a.test)) byTest.set(a.test, []);
    byTest.get(a.test).push(a);
  }
  return h('div.test-rows', null, [...byTest].map(([test, list]) => h('div.test-row', null,
    testChip(test, { href: testHref(test) }),
    h('p', null, list.map((a) => charIcon(a.character, ctx.names.character(a.character), { size: 'sm' })), ' ', list[0].entry.why ?? ''))));
}

// Where it helps: the fights it counters, the needs it answers, and the fights it is bad in.
// null when the guide doesn't name it.
export function helpsIn(id, ctx) {
  const uses = guideUsesOf(ctx.guide, id);
  if (!uses.counters.length && !uses.answers.length && !uses.avoid.length) return null;
  return [
    uses.counters.length ? [h('p.label', null, 'Counter for'), fightRows(uses.counters, ctx)] : null,
    uses.answers.length ? [h('p.label', null, 'Answers'), answerRows(uses.answers, ctx)] : null,
    uses.avoid.length ? [h('p.label.is-bad', null, '⚠ Bad against'), fightRows(uses.avoid, ctx, { avoid: true })] : null,
  ];
}
