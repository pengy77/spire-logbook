// Every way the site shows a card, relic or potion: a chip in a line of text, or its art.
// Each one opens the same preview when clicked, so a card looks the same wherever you meet it.
// A card's preview is the card itself; a relic or potion adds only its name and what it does.
import { art, src } from './art.js';
import { cardHref, relicHref } from './routes.js';
import { h, icon, richText, withPeek } from './ui.js';
import { humanize } from './view-shared.js';

const nameOf = (table, id, catalog) => catalog[table]?.[id]?.name ?? humanize(id);
const cardName = (card, catalog) => `${nameOf('cards', card.id, catalog)}${card.up ? '+' : ''}`;
const rarityClass = (meta) => `rarity-${(meta.rarity ?? 'common').toLowerCase()}`;

// ---- Upgraded or not ----------------------------------------------------------------------

// Curses, statuses and quest cards have no upgrade; every other card does.
const NO_UPGRADE = new Set(['Curse', 'Status', 'Quest']);
const canUpgrade = (card, catalog) => !NO_UPGRADE.has(catalog.cards?.[card.id]?.type);

// A card beside its upgraded side, so what the upgrade does shows at a glance with nothing to
// press. face(card) draws one side. A card that can't be upgraded shows alone.
function besideUpgrade(card, catalog, face) {
  if (!canUpgrade(card, catalog)) return face(card);
  return h('div.up-pair', null,
    face({ ...card, up: 0 }),
    h('span.up-arrow', { 'aria-hidden': 'true' }, icon('arrow', 16)),
    face({ ...card, up: card.up || 1 }),
  );
}

// ---- The preview ------------------------------------------------------------------------

function previewFace(card, catalog) {
  const meta = catalog.cards?.[card.id] ?? {};
  const name = cardName(card, catalog);
  return art(src.card(card), name, {
    cls: 'peek-card-art',
    fallbackPath: src.card({ id: card.id }),
    fallback: () => h('div.tip-body', null, h('strong', null, name), h('p', null, richText((card.up && meta.upDesc) || meta.desc))),
  });
}

export function cardPreview(card, catalog) {
  const enchant = card.ench ? catalog.enchantments?.[card.ench] : null;
  return h(`div.peek-card${canUpgrade(card, catalog) ? '.is-pair' : ''}`, null,
    besideUpgrade(card, catalog, (side) => previewFace(side, catalog)),
    // The art can't show an enchantment, so it gets one line.
    enchant ? h('p.peek-note', null, h('b', null, `✦ ${enchant.name}`), ' ', richText(enchant.desc)) : null,
  );
}

function itemPreview(kind, id, catalog) {
  const meta = catalog[`${kind}s`]?.[id] ?? {};
  return h('div.tip-body.peek-item', null,
    art(src[kind](id), '', { cls: 'peek-item-art' }),
    h('div', null,
      h('strong', null, nameOf(`${kind}s`, id, catalog)),
      meta.desc ? h('p', null, richText(meta.desc)) : null),
  );
}

export const relicPreview = (id, catalog) => itemPreview('relic', id, catalog);
export const potionPreview = (id, catalog) => itemPreview('potion', id, catalog);

// ---- Chips, for lists inside text -------------------------------------------------------

function chip(kind, meta, { dim = false, up = false }, ...content) {
  const classes = [kind ? `chip-${kind}` : '', kind === 'potion' ? '' : rarityClass(meta), dim ? 'is-dim' : '', up ? 'is-up' : ''];
  return h('button.chip', { type: 'button', class: classes.filter(Boolean).join(' ') }, h('i.gem'), content);
}

export function cardChip(card, catalog, { dim = false, count = 1 } = {}) {
  const el = chip(null, catalog.cards?.[card.id] ?? {}, { dim, up: Boolean(card.up) },
    h('span', null, cardName(card, catalog)),
    card.ench ? h('span.chip-ench', null, '✦') : null,
    count > 1 ? h('span.chip-count', null, `×${count}`) : null,
  );
  return withPeek(el, () => cardPreview(card, catalog));
}

export function relicChip(id, catalog, { dim = false, floor = null } = {}) {
  const el = chip('relic', catalog.relics?.[id] ?? {}, { dim },
    h('span', null, nameOf('relics', id, catalog)),
    floor ? h('span.chip-floor', null, `F${floor}`) : null,
  );
  return withPeek(el, () => relicPreview(id, catalog));
}

export function potionChip(id, catalog, { dim = false, count = 1 } = {}) {
  const el = chip('potion', {}, { dim },
    h('span', null, nameOf('potions', id, catalog)),
    count > 1 ? h('span.chip-count', null, `×${count}`) : null,
  );
  return withPeek(el, () => potionPreview(id, catalog));
}

// ---- Art views ----------------------------------------------------------------------------

// state is one of: took, refused, bought, shelf, removed, used, or null.
const STAMPS = { took: 'Took', refused: 'Refused', bought: 'Bought', removed: 'Removed', used: 'Used' };

export function cardView(card, catalog, { state = null, crowd = null, size = 'md', interactive = false, count = 1, isNew = false } = {}) {
  const meta = catalog.cards?.[card.id] ?? {};
  const name = cardName(card, catalog);
  const classes = [`size-${size}`, state ? `is-${state}` : '', isNew ? 'is-new' : '', card.up ? 'is-up' : ''].filter(Boolean).join(' ');
  const root = h(interactive ? 'button.gcard' : 'div.gcard', { type: interactive ? 'button' : null, class: classes },
    art(src.card(card), name, {
      cls: 'gcard-art',
      fallbackPath: src.card({ id: card.id }),
      // Big cards with no art get their rules text, so the upgraded side still reads different.
      fallback: () => h('div.gcard-text', null,
        h('strong', null, name),
        h('span', null, [meta.rarity, meta.type].filter(Boolean).join(' · ')),
        size === 'lg' && meta.desc ? h('p', null, richText((card.up && meta.upDesc) || meta.desc)) : null),
    }),
    state && STAMPS[state] ? h(`span.stamp.is-${state}`, null, STAMPS[state]) : null,
    count > 1 ? h('span.gcard-count', null, `×${count}`) : null,
    card.ench ? h('span.gcard-ench', { title: catalog.enchantments?.[card.ench]?.name ?? 'Enchanted' }, '✦') : null,
    crowd ? h(`span.gcard-crowd${crowd.best ? '.is-best' : ''}`, { title: 'Win rate for other players who took this card' }, crowd.best ? '★ ' : '', `${crowd.winRate}%`) : null,
  );
  return interactive ? withPeek(root, () => cardPreview(card, catalog)) : root;
}

// A big card beside its upgraded side, for a details panel.
export const cardWithUpgrade = (card, catalog, options) => besideUpgrade(card, catalog, (side) => cardView(side, catalog, options));

function itemView(kind, id, catalog, { state = null, floor = null, interactive = false, isNew = false, compact = false } = {}) {
  const meta = catalog[`${kind}s`]?.[id] ?? {};
  const name = nameOf(`${kind}s`, id, catalog);
  const classes = [`is-${kind}`, state ? `is-${state}` : '', isNew ? 'is-new' : '', compact ? 'is-compact' : '', meta.rarity ? rarityClass(meta) : ''].filter(Boolean).join(' ');
  const root = h(interactive ? 'button.item' : 'div.item', { type: interactive ? 'button' : null, class: classes },
    art(src[kind](id), compact ? name : '', { cls: 'item-art', fallback: () => h('i.gem') }),
    compact ? null : h('span.item-text', null,
      h('span.item-name', null, name),
      floor ? h('span.item-sub', null, `Floor ${floor}`) : state && STAMPS[state] ? h(`span.item-sub.is-${state}`, null, STAMPS[state]) : null,
    ),
  );
  return interactive ? withPeek(root, () => itemPreview(kind, id, catalog)) : root;
}

export const relicView = (id, catalog, options) => itemView('relic', id, catalog, options);
export const potionView = (id, catalog, options) => itemView('potion', id, catalog, options);

// ---- Thumbnails, for rows of links ------------------------------------------------------------

// Small art for the cards and relics in a row (a find, a counter, an answer), each a link to its
// own page, with no preview: a row of links holds no popovers. items: [{ card, up } | { relic } |
// { potion }], as the guide and the notebook write them. op: '+' or '✕' between them, for a combo,
// or op(i) for the sign before the i-th (null for none), when groups of pieces are joined.
// The row's size follows how many there are (data-n).
export function thumbs(items, catalog, { op = null } = {}) {
  const signOf = (i) => (typeof op === 'function' ? op(i) : i ? op : null);
  return h('span.thumbs', { 'data-n': items.length }, items.map((p, i) => {
    const face = p.relic ? relicView(p.relic, catalog, { compact: true })
      : p.potion ? potionView(p.potion, catalog, { compact: true })
        : cardView({ id: p.card, up: p.up ?? 0 }, catalog, { size: 'xs' });
    const name = p.relic ? nameOf('relics', p.relic, catalog) : p.potion ? nameOf('potions', p.potion, catalog) : `${nameOf('cards', p.card, catalog)}${p.up ? '+' : ''}`;
    const href = p.relic ? relicHref(p.relic) : p.card ? cardHref(p.card) : null;
    return [
      signOf(i) ? h('span.thumb-op', { 'aria-hidden': 'true' }, signOf(i)) : null,
      h(`${href ? 'a' : 'span'}.thumb`, { href, title: name }, face),
    ];
  }));
}
