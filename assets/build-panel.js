// The Build tab on a run: the deck's combos first, then how it stood on the five things a
// deck needs, at the floor picked on the map. Each of the five opens to show what drove it.
import { AXES, PASSED_SHOWN, RATING_LABEL, comboFloors, missingCardData, passedOn, profileAtFloor, thresholdAt } from './build.js';
import { lookFor } from './needs.js';
import { needHref } from './routes.js';
import { cardChip, cardView, potionChip, relicChip, relicView } from './pieces.js';
import { seg, segItem } from './kit.js';
import { deckAtFloor, relicsAtFloor } from './timeline.js';
import { h, icon, toggled } from './ui.js';
import { namer } from './view-shared.js';

const PIECES_SHOWN = 5;
const SOURCES_SHOWN = 6;
const COMBOS_SHOWN = 3;

function piece(p, catalog) {
  if (p.kind === 'relic') return relicView(p.id, catalog, { compact: true, interactive: true });
  return cardView({ id: p.id, up: p.up }, catalog, { size: 'mini', interactive: true, count: p.count });
}

// Payoffs, then what feeds them, then what brings them back, with a small gap between.
function pieceRow(combo, catalog) {
  const shown = combo.pieces.slice(0, PIECES_SHOWN);
  const rest = combo.pieces.length - shown.length;
  const out = [];
  shown.forEach((p, i) => {
    if (i > 0 && p.role !== shown[i - 1].role) out.push(h('span.combo-join', { 'aria-hidden': 'true' }, '+'));
    out.push(piece(p, catalog));
  });
  if (rest > 0) out.push(h('span.combo-more', null, `+${rest}`));
  return h('div.combo-pieces', null, out);
}

// One combo: its name, the one number that says what it did, the pieces, and a line of why.
export function comboCard(combo, catalog, { since = null } = {}) {
  const head = h('div.combo-head', null,
    h('div.combo-title', null,
      h('h4', null, combo.name),
      since > 1 ? h('span.combo-since', { title: `Together from floor ${since}` }, `F${since}`) : null),
    combo.figure !== undefined ? h('div.combo-figure', null, h('b', null, combo.figure), h('span', null, combo.unit)) : null,
  );
  return h('article.combo', { title: combo.text ?? null }, head, pieceRow(combo, catalog));
}

function comboList(combos, catalog, since) {
  if (!combos.length) return h('p.panel-empty', null, 'No combos yet');
  const cards = combos.map((c) => comboCard(c, catalog, { since: since[c.id] }));
  const rest = cards.slice(COMBOS_SHOWN);
  return h('div.combo-list', null,
    cards.slice(0, COMBOS_SHOWN),
    rest.length ? h('button.more-link', { type: 'button', title: `${rest.length} more`, onclick: (e) => e.currentTarget.replaceWith(...rest) }, `+${rest.length}`) : null,
  );
}

function amount(key, axis) {
  if (key === 'fd') return `About ${Math.round(axis.value)} damage from an average hand`;
  if (key === 'fb') return `About ${Math.round(axis.value)} Block from an average hand`;
  if (key === 'mo') return `About ${axis.draw} extra cards and ${axis.energy} extra energy a turn`;
  return null;
}

function sourceChip(s, catalog) {
  if (s.kind === 'relic') return relicChip(s.id, catalog);
  if (s.kind === 'potion') return potionChip(s.id, catalog, { count: s.count });
  return cardChip({ id: s.id, up: s.up }, catalog, { count: s.count });
}

function chipRow(chips) {
  const rest = chips.slice(SOURCES_SHOWN);
  return h('div.meter-chips', null,
    chips.slice(0, SOURCES_SHOWN),
    rest.length ? h('button.chip.chip-more', { type: 'button', onclick: (e) => e.currentTarget.replaceWith(...rest) }, `+${rest.length}`) : null,
  );
}

// How many cards and relics feed an axis: the number printed beside its bar. Potions are
// spent once, so they never make an empty bar look filled.
const pieceCount = (sources) => sources.filter((s) => s.kind === 'card' || s.kind === 'relic').reduce((n, s) => n + (s.count ?? 1), 0);

// A deck-shape bar: the fill, with the weak and strong marks. Only a weak rating gets a color, so
// the gap is what stands out, and an axis with nothing behind it draws an empty bar.
export function meterTrack(a, axis, at) {
  const [weak, strong] = thresholdAt(a.key, at);
  const scale = strong * 1.35;
  const pos = (v) => `${Math.max(0, Math.min(100, (v / scale) * 100)).toFixed(1)}%`;
  return h('span.meter-track', { role: 'img', 'aria-label': `${a.label}: ${RATING_LABEL[axis.rating]}` },
    axis.fill > 0 ? h('i.meter-fill', { style: `width:${(axis.fill * 100).toFixed(1)}%` }) : null,
    h('b.meter-tick', { style: `left:${pos(weak)}` }),
    h('b.meter-tick', { style: `left:${pos(strong)}` }));
}

// What is behind a bar: the amount in words, the combos and cards and relics that feed it, and
// for a weak one what you passed on and what to look for; then every card for it.
// ctx: { run, at, catalog, have (the ids in the deck and relics) }.
export function meterBody(a, axis, ctx) {
  const { run, at, catalog, have } = ctx;
  const combos = axis.sources.filter((s) => s.kind === 'combo');
  const sources = axis.sources.filter((s) => s.kind !== 'combo');
  const missed = axis.rating === 'weak' ? passedOn(run, a.key, at + 1, catalog).slice(0, PASSED_SHOWN) : [];
  // Short of it: the strongest cards and relics for it that the climb offers, not yet yours.
  // (What you passed on is already listed above, so it isn't repeated.)
  const wanted = axis.rating === 'weak'
    ? lookFor(catalog, a.key, run.character, { have: new Set([...have, ...missed.map((c) => c.id)]), max: 5 }) : [];
  const text = amount(a.key, axis);
  return [
    text ? h('p.meter-amount', null, text) : null,
    combos.length ? h('div.meter-combos', null, combos.map((c) => h('span.meter-combo', null, icon('cards', 13), c.name))) : null,
    sources.length ? chipRow(sources.map((s) => sourceChip(s, catalog))) : h('p.meter-amount', null, 'Nothing in the deck yet'),
    // What would fill it, as art: the cards you passed on, then what to look for.
    missed.length ? h('div.meter-missed', null,
      h('span', null, 'Passed on'),
      h('div.combo-pieces', null, missed.map((c) => piece({ kind: 'card', id: c.id, up: c.up }, catalog)))) : null,
    wanted.length ? h('div.meter-missed', null,
      h('span', null, 'Look for'),
      h('div.combo-pieces', null, wanted.map((e) => piece(e, catalog)))) : null,
    // Every card for it, on the Cards wall.
    h('a.go.meter-all', { href: needHref(a.key, run.character, 'card'), title: `Every card for ${a.label.toLowerCase()}` }, 'All cards', icon('arrow', 12)),
  ];
}

// The axis's icon and name, as the deck shape's rows show it.
export const meterName = (a) => h('span.meter-name', null, h(`span.test-dot.t-${a.key}`, null, icon(a.icon, 11)), h('span', null, a.label));

// How many cards and relics feed an axis, for a row's title.
export function meterTitle(a, axis) {
  const count = pieceCount(axis.sources);
  const text = amount(a.key, axis);
  return `${a.label}: ${RATING_LABEL[axis.rating]}. ${count === 1 ? '1 card or relic' : `${count} cards and relics`} for it${text ? `. ${text}` : ''}`;
}

// One line of the deck shape: the axis icon and name, its bar, and how many pieces feed it. It
// opens to show what is behind it.
function meterRow(a, axis, ctx) {
  const count = pieceCount(axis.sources);
  const detail = h('div.meter-detail', { hidden: true }, meterBody(a, axis, ctx));
  const head = h('button.meter-head', {
    type: 'button',
    'aria-expanded': 'false',
    onclick: (e) => {
      const open = e.currentTarget.getAttribute('aria-expanded') !== 'true';
      e.currentTarget.setAttribute('aria-expanded', String(open));
      detail.hidden = !open;
    },
  },
  meterName(a),
  meterTrack(a, axis, ctx.at),
  h('span.meter-num', null, count),
  icon('chevron', 14),
  );
  head.title = meterTitle(a, axis);
  return h(`li.meter.is-${axis.rating}`, null, head, detail);
}

function noBuildMessage(run, at, catalog) {
  const why = missingCardData(run, at, catalog);
  if (why.reason === 'deck') return 'No deck was recorded for this run.';
  if (why.reason === 'catalog') return 'No card data yet. Sync again to add it.';
  if (why.reason === 'character') return `Spire Codex doesn't list the ${namer(catalog).character(run.character)}'s cards yet.`;
  return `Spire Codex doesn't list ${why.missing} of these ${why.size} cards yet.`;
}

// Last floor of each act, for jumping between "how the deck stood after Act 1, 2, 3".
function actEnds(run) {
  const ends = new Map();
  for (const f of run.floors) ends.set(f.act, f.n);
  return [...ends.values()];
}

export function buildTab(run, floor, catalog, { onJump }) {
  const at = floor?.n ?? run.floors.at(-1)?.n ?? 0;
  const profile = profileAtFloor(run, at, catalog);
  if (!profile) {
    return h('div.tab-body.is-empty', null, icon('cards', 28), h('p', null, noBuildMessage(run, at, catalog)));
  }
  const ends = actEnds(run);
  const have = new Set([...deckAtFloor(run, at).map((c) => c.id), ...relicsAtFloor(run, at).map((r) => r.id)]);
  const ctx = { run, at, catalog, have };
  return h('div.tab-body', null,
    h('div.build-top', null,
      h('p.build-at', { title: floor ? `Your deck leaving floor ${at}` : 'Your final deck' },
        h('b', null, profile.size), ' cards', floor ? h('span', null, `F${at}`) : null),
      // Pressed only while a floor is pinned, so tapping the pressed act goes back to the final deck.
      ends.length > 1 ? seg('Jump to the end of an act', ends.map((n, i) => segItem({
        on: !!floor && n === at,
        title: `Your deck at the end of Act ${i + 1}`,
        onclick: () => onJump(toggled(floor ? at : null, n, null)),
      }, `Act ${i + 1}`))) : null,
    ),
    h('section.side-section', null,
      h('h3.side-label', null, 'Combos'),
      comboList(profile.combos, catalog, comboFloors(run, catalog)),
    ),
    h('section.side-section', null,
      h('h3.side-label', null, 'Deck shape'),
      h('ul.meters', null, AXES.map((a) => meterRow(a, profile.axes[a.key], ctx))),
    ),
  );
}
