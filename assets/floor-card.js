// What happened on one floor: the choices you were offered, what you took and what you
// refused. Shown in the run page's side panel when you pick a floor on the map.
import { art, src } from './art.js';
import { cardView, potionView, relicView } from './pieces.js';
import { roomKind } from './nodes.js';
import { eventHref, monsterHref } from './routes.js';
import { h, icon, plural, signed, svg } from './ui.js';
import { floorKindLabel, floorTitle, humanize, kindMark, namer } from './view-shared.js';

const REST_ACTIONS = { COOK: 'Cooked', LIFT: 'Lifted', DIG: 'Dug', HATCH: 'Hatched' };

// Two people: picking against what other players' results suggest. Used here and as the map's
// "Crowd" filter.
export function crowdIcon(size = 14) {
  const line = { fill: 'none', stroke: 'currentColor', 'stroke-width': '1.9', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
  return svg('svg', { width: size, height: size, viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false', class: 'icon', ...line },
    ['M7.5 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z', 'M16.5 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z', 'M2.5 20c0-3 2.2-5.5 5-5.5s5 2.5 5 5.5', 'M11.5 20c0-3 2.2-5.5 5-5.5s5 2.5 5 5.5']
      .map((d) => svg('path', { d })));
}

export const isShopFloor = (floor) => floor.rooms.some((room) => room.kind === 'shop');

// The card reward as a list of options, each marked took or refused.
export function cardOptions(floor) {
  if (isShopFloor(floor)) return [];
  const options = (floor.offered ?? []).map((card) => ({ card, took: card.picked }));
  for (const card of floor.gained ?? []) {
    const existing = options.find((o) => o.card.id === card.id);
    if (existing) existing.took = true;
    else if (options.length) options.push({ card, took: true });
  }
  return options;
}

// How the choice compares with what other players' results suggest.
export function crowdCheck(options, catalog) {
  const scored = options
    .map((o) => ({ ...o, score: catalog.cards?.[o.card.id]?.score }))
    .filter((o) => Number.isFinite(o.score));
  if (scored.length < 2) return { bestId: null, against: false };
  const best = scored.reduce((a, b) => (b.score > a.score ? b : a));
  const took = scored.find((o) => o.took);
  return { bestId: best.card.id, against: !!took && !best.took && best.score - took.score >= 15 };
}

function section(label, ...content) {
  const items = content.flat(Infinity).filter(Boolean);
  if (!items.length) return null;
  return h('div.fsec', null, h('div.fsec-label', null, label), h('div.fsec-row', null, items));
}

function rewardSection(floor, catalog) {
  const options = cardOptions(floor);
  if (!options.length) return null;
  const { bestId, against } = crowdCheck(options, catalog);
  const skipped = !options.some((o) => o.took);
  const views = options.map(({ card, took }) => {
    const winRate = catalog.cards?.[card.id]?.winRate;
    return cardView(card, catalog, {
      size: 'md',
      interactive: true,
      state: took ? 'took' : 'refused',
      crowd: Number.isFinite(winRate) ? { winRate: Math.round(winRate), best: card.id === bestId } : null,
    });
  });
  return h('div.fsec.is-reward', null,
    h('div.fsec-label', null, skipped ? 'Skipped' : 'Cards',
      against ? h('span.against', { title: 'Went against the crowd: other players do much better with a card you passed on' }, crowdIcon(13), 'Crowd') : null),
    h('div.fsec-row.is-cards', null, views),
  );
}

function shopSections(floor, catalog) {
  const interactive = true;
  const card = (c, state) => cardView(c, catalog, { state, interactive, size: 'md' });
  const shelfCards = (floor.offered ?? []).filter((c) => !c.picked);
  const shelfRelics = (floor.relicsOffered ?? []).filter((r) => !r.picked);
  const shelfPotions = (floor.potionsOffered ?? []).filter((p) => !p.picked);
  const shelfCount = shelfCards.length + shelfRelics.length + shelfPotions.length;
  return [
    section(h('span', null, 'Bought', floor.goldSpent ? h('span.fsec-gold', { title: `${floor.goldSpent} gold spent` }, icon('gold', 12), floor.goldSpent) : null),
      (floor.gained ?? []).map((c) => card(c, 'bought')),
      (floor.boughtRelics ?? []).map((id) => relicView(id, catalog, { state: 'bought', interactive })),
      (floor.potionsBought ?? []).map((id) => potionView(id, catalog, { state: 'bought', interactive }))),
    section('Removed', (floor.removed ?? []).map((c) => card(c, 'removed'))),
    shelfCount ? h('div.fsec.is-shelf', null,
      h('div.fsec-label', { title: `Left on the shelf: ${shelfCount}` }, 'Shelf'),
      h('div.fsec-row.is-cards', null, shelfCards.map((c) => cardView(c, catalog, { state: 'shelf', interactive, size: 'xs' }))),
      h('div.fsec-row', null,
        shelfRelics.map((r) => relicView(r.id, catalog, { state: 'shelf', interactive })),
        shelfPotions.map((p) => potionView(p.id, catalog, { state: 'shelf', interactive }))),
    ) : null,
  ];
}

function floorBody(floor, catalog) {
  const interactive = true;
  const card = (c, state) => cardView(typeof c === 'string' ? { id: c } : c, catalog, { state, interactive, size: 'md' });
  const relic = (id, state) => relicView(id, catalog, { state, interactive });
  const potion = (id, state) => potionView(id, catalog, { state, interactive });
  const parts = [];

  for (const choice of floor.rest ?? []) {
    if (choice === 'SMITH') parts.push(section('Smithed', (floor.upgraded ?? []).map((id) => card({ id, up: 1 }))));
    else if (choice === 'HEAL') parts.push(section('Rested', h('span.plain.t-good', null, `+${floor.healed} HP`)));
    else parts.push(h('div.fsec', null, h('div.fsec-label', null, REST_ACTIONS[choice] ?? humanize(choice))));
  }
  if (floor.ancient?.length) {
    parts.push(section('Offered',
      floor.ancient.map((a) => relic(a.id, a.picked ? 'took' : 'refused'))));
  }
  for (const choice of floor.eventChoices ?? []) {
    if (choice.text) parts.push(section('Chose', h('span.plain.is-choice', null, choice.text)));
  }

  if (isShopFloor(floor)) {
    parts.push(...shopSections(floor, catalog));
  } else {
    parts.push(rewardSection(floor, catalog));
    if (!cardOptions(floor).length) parts.push(section('Gained', (floor.gained ?? []).map((c) => card(c))));
    if (!floor.ancient?.length) {
      parts.push(section('Relic',
        (floor.relicsOffered ?? []).filter((r) => r.picked).map((r) => relic(r.id, 'took')),
        (floor.relicsOffered ?? []).filter((r) => !r.picked).map((r) => relic(r.id, 'refused'))));
    }
    parts.push(section('Removed', (floor.removed ?? []).map((c) => card(c, 'removed'))));
    parts.push(section('Potion',
      (floor.potionsOffered ?? []).filter((p) => p.picked).map((p) => potion(p.id, 'took')),
      (floor.potionsOffered ?? []).filter((p) => !p.picked).map((p) => potion(p.id, 'refused'))));
    if (!floor.rest) parts.push(section('Upgraded', (floor.upgraded ?? []).map((id) => card({ id, up: 1 }))));
  }

  parts.push(section('Used', (floor.potionsUsed ?? []).map((id) => potion(id, 'used'))));
  parts.push(section('Thrown', (floor.potionsDiscarded ?? []).map((id) => potion(id))));
  for (const t of floor.transformed ?? []) {
    parts.push(section('Transformed', card(t.from), h('span.plain.is-arrow', null, '→'), card(t.to)));
  }
  parts.push(section('Enchanted', (floor.enchanted ?? []).map((c) => card(c))));
  parts.push(section('Lost relic', (floor.relicsRemoved ?? []).map((id) => relic(id))));
  return parts.filter(Boolean);
}

// A floor as a peek's card (peek.js), for a floor tapped on a page: its name, where it was, its HP,
// gold and turns, then what happened there and the way to its fight's or event's page.
export function floorPeek(floor, catalog, { character = '' } = {}) {
  const names = namer(catalog);
  const body = floorBody(floor, catalog);
  const href = floorHref(floor, catalog, character);
  // The HP it cost and gave back are in the stat line, so the card has no number of its own.
  return {
    name: floorTitle(floor, names),
    kicker: `Floor ${floor.n} · ${floorKindLabel(floor)}`,
    body: [statLine(floor), body.length ? h('div.fbody', null, body) : h('p.quiet.fempty', null, 'Nothing to decide')],
    href,
    go: roomKind(floor) === 'event' || roomKind(floor) === 'ancient' ? 'Open the event →' : 'Open the fight →',
  };
}

function foesAndScene(floor, catalog) {
  const kind = roomKind(floor);
  const room = floor.rooms.find((r) => r.id);
  if (!room) return null;
  if (['monster', 'elite', 'boss'].includes(kind)) {
    const encounterId = floor.rooms.find((r) => ['monster', 'elite', 'boss'].includes(r.kind))?.id;
    const monsters = [...new Set(catalog.encounters?.[encounterId]?.monsters ?? [])].slice(0, 3);
    if (!monsters.length) return null;
    return h('div.foes', null, monsters.map((id) => art(src.monster(id), '', { cls: 'foe-art' })));
  }
  return art(src.event(room.id), '', { cls: 'event-art' });
}

function statLine(floor) {
  const turns = floor.rooms.reduce((sum, r) => sum + (r.turns ?? 0), 0);
  const goldNet = floor.goldGained - floor.goldSpent - (floor.goldLost ?? 0);
  return h('div.fstats', null,
    h('span.fstat.is-hp', { title: floor.hpBefore !== floor.hp ? `${floor.hpBefore} → ${floor.hp} HP` : 'HP' }, icon('heart', 13), h('b', null, `${floor.hp}/${floor.maxHp}`)),
    floor.dmg ? h('span.fstat.is-bad', { title: 'HP lost' }, `−${floor.dmg}`) : null,
    floor.healed ? h('span.fstat.is-good', { title: 'HP healed' }, `+${floor.healed}`) : null,
    goldNet ? h('span.fstat.is-gold', { title: 'Gold' }, icon('gold', 13), signed(goldNet)) : null,
    turns ? h('span.fstat', { title: plural(turns, 'turn') }, `${turns}t`) : null,
    floor.maxHpGained ? h('span.fstat.is-good', null, `+${floor.maxHpGained} max`) : null,
    floor.maxHpLost ? h('span.fstat.is-bad', null, `−${floor.maxHpLost} max`) : null,
    floor.goldLost ? h('span.fstat.is-bad', { title: `${floor.goldLost} gold lost` }, icon('gold', 13), `−${floor.goldLost}`) : null,
  );
}

// The page of the fight or event a floor is named for: the fight as this run's character, or the
// event (an Ancient's too). Null for a floor with neither, or one the game data doesn't know.
export function floorHref(floor, catalog, character = '') {
  const fight = floor.rooms.find((r) => r.id && ['monster', 'elite', 'boss'].includes(r.kind));
  if (fight) return catalog.encounters?.[fight.id] ? monsterHref(fight.id, { char: character }) : null;
  const event = floor.rooms.find((r) => r.id && catalog.events?.[r.id]);
  return event ? eventHref(event.id) : null;
}

export function floorView(floor, catalog, { character = '' } = {}) {
  const names = namer(catalog);
  const body = floorBody(floor, catalog);
  const href = floorHref(floor, catalog, character);
  const title = floorTitle(floor, names);
  return h(`article.fview.kind-${roomKind(floor)}`, null,
    h('header.fhead', null,
      kindMark(floor, 18),
      h('div.fhead-text', null,
        h('div.fhead-sub', null, `F${floor.n} · ${floorKindLabel(floor)}`),
        h('h3', null, href ? h('a.floor-link', { href, title: `Open ${title}'s page` }, title) : title),
        statLine(floor),
      ),
      foesAndScene(floor, catalog),
    ),
    body.length ? h('div.fbody', null, body) : h('p.quiet.fempty', null, 'Nothing to decide'),
  );
}
