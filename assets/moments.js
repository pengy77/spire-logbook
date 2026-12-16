// The Moments tab on a run: the run's story as pictures first and words second. An HP trace of
// the whole climb, the fight that ended it, then each review finding drawn from the run's own
// floors: the monster that hit and the HP it took, the cards you passed on, the shop shelf you
// walked past. A finding without an id (from an older sync) falls back to its sentence.
import { art, src } from './art.js';
import { cardView, potionView, relicView } from './pieces.js';
import { AXIS_LABEL, PASSED_SHOWN, RATING_LABEL, passedOn, profileAtFloor, thresholdAt } from './build.js';
import { needHref } from './routes.js';
import { roomKind } from './nodes.js';
import { h, icon, plural, svg } from './ui.js';
import { discoveryLinks } from './view-discoveries.js';
import { KIND_LABELS, namer } from './view-shared.js';

const COMBAT = ['monster', 'elite', 'boss'];
const REST_HEAL_SHARE = 0.3; // Same as the review: resting heals 30% of max HP.
const TYPE_ORDER = ['Attack', 'Skill', 'Power', 'Curse', 'Status', 'Quest'];

const share = (part, whole) => (whole > 0 ? part / whole : 0);
const pctText = (s) => `${Math.round(s * 100)}%`;
const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const floorTag = (floors) => (floors.length > 1 ? `F${floors[0]} +${floors.length - 1}` : `F${floors[0]}`);
const combatOf = (floor) => floor?.rooms.find((r) => COMBAT.includes(r.kind)) ?? null;
const isShop = (floor) => floor.rooms.some((r) => r.kind === 'shop');

// Older reviews were written with the first names of the five deck ratings. Say them as the
// Build tab does now.
const OLD_WORDS = [[/frontload damage/gi, 'damage'], [/frontload defense/gi, 'block'], [/scaling defense/gi, 'scaling block'], [/momentum/gi, 'draw & energy']];
function plainWords(text) {
  if (!text) return text;
  let out = text;
  for (const [from, to] of OLD_WORDS) out = out.replace(from, (m) => (m[0] === m[0].toUpperCase() ? to[0].toUpperCase() + to.slice(1) : to));
  return out;
}
const plainItem = (item) => ({ ...item, title: plainWords(item.title), detail: plainWords(item.detail) });

// ---- Small pictures ------------------------------------------------------------------------

function foeArt(floor, ctx, limit = 2) {
  const ids = [...new Set(ctx.catalog.encounters?.[combatOf(floor)?.id]?.monsters ?? [])].slice(0, limit);
  if (!ids.length) return h('span.mo-foes.is-empty', null, icon(roomKind(floor ?? { rooms: [] }) === 'boss' ? 'boss' : 'monster', 20));
  return h('span.mo-foes', null, ids.map((id) => art(src.monster(id), '', { cls: 'mo-foe' })));
}

const mini = (c, ctx, opts = {}) => cardView({ id: c.id, up: c.up }, ctx.catalog, { size: 'mini', interactive: true, ...opts });
const relicIcon = (id, ctx) => relicView(id, ctx.catalog, { compact: true, interactive: true });
const potionIcon = (id, ctx, state = null) => potionView(id, ctx.catalog, { compact: true, interactive: true, state });

function tallyCards(cards) {
  const groups = new Map();
  for (const c of cards) {
    const key = `${c.id}|${c.up ?? 0}`;
    const entry = groups.get(key) ?? { id: c.id, up: c.up, count: 0 };
    entry.count += 1;
    groups.set(key, entry);
  }
  return [...groups.values()];
}

function strip(items, limit = 5) {
  const shown = items.slice(0, limit);
  const rest = items.length - shown.length;
  return h('div.mo-strip', null, shown, rest > 0 ? h('span.mo-more', null, `+${rest}`) : null);
}

// HP as one bar: what you kept, the bite a floor took (red) or the heal it gave (green).
function hpBar(from, to, max) {
  const w = (v) => `${(share(Math.max(0, Math.min(max, v)), max) * 100).toFixed(1)}%`;
  const kept = Math.min(from, to);
  return h('div.mo-hp', { role: 'img', 'aria-label': `${from} to ${to} of ${max} HP` },
    kept > 0 ? h('i.is-kept', { style: `width:${w(kept)}` }) : null,
    from > to ? h('i.is-lost', { style: `width:${w(from - to)}` }) : null,
    to > from ? h('i.is-gained', { style: `width:${w(to - from)}` }) : null,
  );
}

const hpLabel = (from, to, max) => h('span.mo-hp-label', null, `${from} → ${to}`, h('span', null, ` / ${max} HP`));

function fill(value) {
  return h('div.mo-fill', { role: 'img', 'aria-label': pctText(value) }, h('i', { style: `width:${(Math.max(0, Math.min(1, value)) * 100).toFixed(1)}%` }));
}

// A fight: who it was, one big number, and the HP bar for that floor.
function fightStrip(floor, ctx, { big, tone = 'bad', note = null }) {
  const max = floor.maxHpBefore || floor.maxHp;
  return h('div.mo-fight', null,
    foeArt(floor, ctx),
    h('div.mo-fight-body', null,
      h('div.mo-fight-top', null, h(`b.mo-big.is-${tone}`, null, big), note ? h('span.mo-note', null, note) : null),
      hpBar(floor.hpBefore, floor.hp, max),
      hpLabel(floor.hpBefore, floor.hp, max),
    ),
  );
}

function shopVisual(item, ctx) {
  const f = ctx.floor(item.floors[0]);
  if (!f) return null;
  const shelf = [
    ...(f.relicsOffered ?? []).filter((r) => !r.picked).map((r) => relicIcon(r.id, ctx)),
    ...(f.offered ?? []).filter((c) => !c.picked).map((c) => mini(c, ctx)),
    ...(f.potionsOffered ?? []).filter((p) => !p.picked).map((p) => potionIcon(p.id, ctx)),
  ];
  const next = ctx.run.floors.find((g) => g.n > f.n && isShop(g));
  const caption = item.id === 'last-shop'
    ? `The run ended on floor ${ctx.run.floorReached}.`
    : next?.goldSpent ? `You spent ${next.goldSpent} at the next shop, floor ${next.n}.` : null;
  return {
    visual: h('div.mo-shop', null,
      h('div.mo-gold', { title: `${f.gold} gold unspent` }, icon('gold', 18), h('b', null, f.gold)),
      shelf.length ? h('div.mo-labelled', null, h('span.mo-label', null, 'Shelf'), strip(shelf, 6)) : null),
    caption,
  };
}

function deckVisual(item, ctx) {
  const counts = new Map();
  for (const c of ctx.run.deck) {
    const type = ctx.catalog.cards?.[c.id]?.type ?? 'Other';
    counts.set(type, (counts.get(type) ?? 0) + 1);
  }
  const order = (t) => (TYPE_ORDER.includes(t) ? TYPE_ORDER.indexOf(t) : TYPE_ORDER.length);
  const parts = [...counts].sort((a, b) => order(a[0]) - order(b[0]));
  const cls = (t) => `.t-${TYPE_ORDER.includes(t) ? t.toLowerCase() : 'other'}`;
  return {
    visual: h('div.mo-deck', null,
      h('b.mo-big', null, ctx.run.deck.length),
      h('div.mo-deck-body', null,
        h('div.mo-seg', { role: 'img', 'aria-label': parts.map(([t, n]) => `${n} ${t}`).join(', ') },
          parts.map(([t, n]) => h(`i${cls(t)}`, { style: `flex:${n} 1 0` }))),
        h('div.mo-seg-key', null, parts.map(([t, n]) => h('span', null, h(`i${cls(t)}`), `${n} ${t}${n === 1 ? '' : 's'}`))))),
    caption: 'Your best cards come round less often.',
  };
}

// ---- One picture per kind of finding ---------------------------------------------------------

const REVIEW = {
  biggest(item, ctx) {
    const f = ctx.floor(item.floors[0]);
    return f && { visual: fightStrip(f, ctx, { big: `−${f.dmg}`, note: `${pctText(share(f.dmg, f.maxHpBefore))} of your max HP` }) };
  },
  'boss-low'(item, ctx) {
    const f = ctx.floor(item.floors[0]);
    return f && { visual: fightStrip(f, ctx, { big: pctText(share(f.hpBefore, f.maxHpBefore)), tone: 'warn', note: 'HP going in' }) };
  },
  worse(item, ctx) {
    const f = ctx.floor(item.floors[0]);
    if (!f) return null;
    if (!Number.isFinite(item.usual)) return { visual: fightStrip(f, ctx, { big: `−${f.dmg}` }) };
    const max = Math.max(f.dmg, item.usual, 1);
    const row = (label, value, cls) => h(`div.mo-vs-row${cls}`, null,
      h('span', null, label),
      h('span.mo-vs-track', null, h('i', { style: `width:${((value / max) * 100).toFixed(1)}%` })),
      h('b', null, `−${value}`));
    return {
      visual: h('div.mo-fight', null, foeArt(f, ctx), h('div.mo-vs', null, row('This time', f.dmg, '.is-bad'), row('Usually', item.usual, ''))),
      caption: item.others ? `Your average over ${plural(item.others, 'other fight')}.` : null,
    };
  },
  hallways(item, ctx) {
    const fights = item.floors.map((n) => ctx.floor(n)).filter(Boolean);
    return {
      // The HP each took; its share of max HP is the caption's, once for all of them.
      visual: h('div.mo-foe-row', null, fights.map((f) => h('div.mo-foe-chip', { title: `${pctText(share(f.dmg, f.maxHpBefore))} of your max HP` },
        foeArt(f, ctx, 1),
        h('b', null, `−${f.dmg}`)))),
      caption: 'Each took over a fifth of your max HP.',
    };
  },
  'risky-smith'(item, ctx) {
    const [s, x] = item.floors.map((n) => ctx.floor(n));
    if (!s || !x) return null;
    const upgraded = s.upgraded?.[0];
    return {
      visual: h('div.mo-steps', null,
        h('div.mo-step', null,
          upgraded ? mini({ id: upgraded, up: 1 }, ctx) : h('span.mo-foes.is-empty', null, icon('smith', 20)),
          h('span', null, 'Smithed at', h('b', null, `${s.hp}/${s.maxHp}`))),
        h('span.mo-arrow', null, icon('arrow', 16)),
        h('div.mo-step', null,
          foeArt(x, ctx, 1),
          h('span', null, h('b.is-bad', null, `−${x.dmg}`), `left ${x.hp}/${x.maxHp}`))),
      caption: `Resting would have healed about ${Math.floor(s.maxHp * REST_HEAL_SHARE)}.`,
    };
  },
  'rested-high'(item, ctx) {
    const f = ctx.floor(item.floors[0]);
    return f && {
      visual: h('div.mo-fight', null,
        h('span.mo-foes.is-empty.is-rest', null, icon('rest', 20)),
        h('div.mo-fight-body', null,
          h('div.mo-fight-top', null, h('b.mo-big.is-warn', null, pctText(share(f.hpBefore, f.maxHpBefore))), h('span.mo-note', null, 'HP when you rested')),
          hpBar(f.hpBefore, f.hp, f.maxHp),
          hpLabel(f.hpBefore, f.hp, f.maxHp))),
      caption: 'Smithing was the other option.',
    };
  },
  'unused-potions'(item, ctx) {
    return { visual: strip(ctx.run.potions.map((id) => potionIcon(id, ctx)), 6) };
  },
  'thrown-potions'(item, ctx) {
    const thrown = item.floors.flatMap((n) => ctx.floor(n)?.potionsDiscarded ?? []);
    return { visual: strip(thrown.map((id) => potionIcon(id, ctx, 'refused')), 6), caption: 'Thrown away to make room for new ones.' };
  },
  'last-shop': shopVisual,
  'idle-shop': shopVisual,
  'big-deck': deckVisual,
  'no-removals'(item, ctx) {
    const basics = tallyCards(ctx.run.deck.filter((c) => ctx.catalog.cards?.[c.id]?.rarity === 'Basic'));
    return {
      visual: basics.length ? h('div.mo-labelled', null, h('span.mo-label', null, 'In deck'),
        strip(basics.map((c) => mini(c, ctx, { count: c.count })), 5)) : null,
      caption: `${plural(item.floors.length, 'shop')} visited.`,
    };
  },
};

// The click target behind a card. It carries the review's full sentence as a hover tip, so the
// numbers behind a picture are one pause away without being printed.
function hitArea(item, floors, ctx) {
  if (!floors?.length) return null;
  return h('button.mo-hit', {
    type: 'button',
    title: item.detail ?? null,
    'aria-label': `${item.title}${item.detail ? `. ${item.detail}` : ''} Show on the map.`,
    onclick: () => ctx.onFloors(floors),
  });
}

// A finding as a card: the picture, then the title, then at most one short line.
// The whole card shows its floors on the map; the art inside keeps its own tooltips.
function momentCard(item, ctx, { tone, visual = null, caption = null, cls = '' }) {
  const floors = item.floors ?? [];
  return h(`article.mo${cls}.is-${tone}`, {
    style: `--i:${ctx.next()}`,
    onpointerenter: () => ctx.hover(floors),
    onpointerleave: () => ctx.hover(null),
  },
  hitArea(item, floors, ctx),
  h('div.mo-head', null,
    h('span.mo-icon', null, icon(item.icon, 15)),
    h('h4.mo-title', null, item.title),
    floors.length ? h('span.mo-where', null, floorTag(floors)) : null),
  visual ? h('div.mo-visual', null, visual) : null,
  caption ? h('p.mo-caption', null, caption) : null,
  );
}

function reviewCard(item, ctx, tone = 'warn') {
  const drawn = item.id && REVIEW[item.id] ? REVIEW[item.id](item, ctx) : null;
  return momentCard(item, ctx, drawn ? { tone, ...drawn } : { tone, caption: item.detail });
}

// ---- What ended it ---------------------------------------------------------------------------

function endingHero(item, ctx) {
  const f = ctx.floor(item.floors?.[0]);
  if (!f) return reviewCard(item, ctx, 'bad');
  const room = combatOf(f);
  const turns = room?.turns ?? 0;
  const max = f.maxHpBefore || f.maxHp;
  const eventId = !room ? f.rooms.find((r) => r.id)?.id : null;
  return h('article.mo-end', {
    style: `--i:${ctx.next()}`,
    onpointerenter: () => ctx.hover(item.floors),
    onpointerleave: () => ctx.hover(null),
  },
  hitArea(item, item.floors, ctx),
  // Its floor and the HP you went in with are on the hero's chip for that floor, so the card is
  // the fight itself: who, and how long it lasted.
  h('div.mo-end-text', { title: `Floor ${f.n} · ${KIND_LABELS[roomKind(f)] ?? 'Event'}${room ? ` · went in at ${f.hpBefore}/${max} HP` : ''}` },
    h('h4.mo-end-name', null, icon('skull', 15), item.title.replace(/^Ended by /, '')),
    room ? h('div.mo-end-stats', null,
      turns ? h('div.mo-end-stat', { title: `Lasted ${plural(turns, 'turn')}` },
        h('b', null, `${turns}t`),
        h('div.mo-pips', { 'aria-hidden': 'true' }, range(1, Math.min(turns, 14)).map(() => h('i')))) : null) : null),
  room ? h('div.mo-end-art', null, foeArt(f, ctx, 2)) : eventId ? art(src.event(eventId), '', { cls: 'mo-end-event' }) : null,
  );
}

const AMOUNT = {
  fd: (a) => `About ${Math.round(a.value)} damage from an average hand`,
  fb: (a) => `About ${Math.round(a.value)} Block from an average hand`,
  mo: (a) => `+${a.draw} cards and +${a.energy} energy a turn`,
};

// A weak part of the deck: the meter from the Build tab, and the cards that would have filled it.
function lackingCard(item, ctx) {
  const at = item.floors?.at(-1);
  const profile = item.axis && at ? ctx.profile(at - 1) : null;
  const axis = profile?.axes?.[item.axis];
  if (!axis) return reviewCard(item, ctx, 'bad');
  const [weak, strong] = thresholdAt(item.axis, profile.floor);
  const scale = strong * 1.35;
  const pos = (v) => `${Math.max(0, Math.min(100, (v / scale) * 100)).toFixed(1)}%`;
  const growers = axis.sources.filter((s) => s.kind === 'relic' || (s.kind === 'card' && ctx.catalog.cards?.[s.id]?.rarity !== 'Basic'));
  const missed = passedOn(ctx.run, item.axis, at, ctx.catalog).slice(0, PASSED_SHOWN);
  const amount = AMOUNT[item.axis]
    ? h('span.mo-note', null, AMOUNT[item.axis](axis))
    : growers.length
      ? h('div.mo-labelled', null, h('span.mo-label', null, 'Grew it'),
        strip(growers.map((s) => (s.kind === 'relic' ? relicIcon(s.id, ctx) : mini(s, ctx, { count: s.count }))), 4))
      : h('span.mo-note', null, 'None in your deck');
  return momentCard(item, ctx, {
    tone: 'bad',
    cls: '.is-lacking',
    visual: [
      h(`div.mo-meter.is-${axis.rating}`, null,
        h('span.mo-meter-track', { role: 'img', 'aria-label': RATING_LABEL[axis.rating] },
          h('i.mo-meter-fill', { style: `width:${(axis.fill * 100).toFixed(1)}%` }),
          h('b.mo-meter-tick', { style: `left:${pos(weak)}` }),
          h('b.mo-meter-tick', { style: `left:${pos(strong)}` })),
        null),
      amount,
      missed.length ? h('div.mo-labelled', null,
        h('span.mo-label', null, 'Passed on'),
        h('div.mo-missed', null, missed.map((c) => h('div.mo-missed-card', null,
          mini(c, ctx),
          h('button.mo-floor', { type: 'button', title: `Show floor ${c.floor}`, onclick: () => ctx.onFloors([c.floor]) }, `F${c.floor}`))))) : null,
      // Every card that would have filled it, on the Cards wall.
      h('a.go.mo-options', { href: needHref(item.axis, ctx.run.character, 'card'), title: `Every card for ${AXIS_LABEL[item.axis]?.toLowerCase() ?? 'it'}` }, 'All cards', icon('arrow', 12)),
    ],
  });
}

// The end of a loss. The floors that led up to it are chips on the hero, so they aren't listed
// here again.
function endingBlock(items, ctx) {
  return h('div.mo-list', null, items.flatMap((item) => {
    if (item.id === 'lacking') return [lackingCard(item, ctx)];
    if (item.icon === 'skull') return [endingHero(item, ctx)];
    return [reviewCard(item, ctx, 'bad')];
  }));
}

// ---- What went well: tiles with one big number --------------------------------------------

const TILE_ITEMS = 4; // What fits on one line of a half-width tile, with room for "+2".

const GOOD = {
  flawless(item, ctx) {
    const count = item.count ?? item.floors.length;
    return {
      big: count,
      label: count === 1 ? 'flawless fight' : 'flawless fights',
      art: h('div.mo-heads', null, item.floors.slice(0, 4).map((n) => foeArt(ctx.floor(n), ctx, 1))),
    };
  },
  elites(item, ctx) {
    const fights = item.floors.map((n) => ctx.floor(n)).filter(Boolean);
    const avg = Math.round(fights.reduce((sum, f) => sum + f.dmg, 0) / Math.max(1, fights.length));
    const relics = fights.flatMap((f) => (f.relicsOffered ?? []).filter((r) => r.picked).map((r) => r.id));
    return { big: fights.length, label: `elites at −${avg} HP each`, art: strip(relics.map((id) => relicIcon(id, ctx)), TILE_ITEMS) };
  },
  potions(item, ctx) {
    const used = item.floors.flatMap((n) => ctx.floor(n)?.potionsUsed ?? []);
    const total = ctx.run.review.facts?.potionsUsed;
    return { big: total ? `${used.length}/${total}` : used.length, label: 'potions saved for elites and bosses', art: strip(used.map((id) => potionIcon(id, ctx)), TILE_ITEMS) };
  },
  lean(item, ctx) {
    const removed = item.floors.flatMap((n) => ctx.floor(n)?.removed ?? []);
    return { big: `−${removed.length}`, label: removed.length === 1 ? 'card removed' : 'cards removed', art: strip(tallyCards(removed).map((c) => mini(c, ctx, { state: 'removed', count: c.count })), TILE_ITEMS) };
  },
  gold(item, ctx) {
    const spent = ctx.run.review.facts?.goldSpent ?? 0;
    const left = ctx.run.floors.at(-1)?.gold ?? 0;
    return { big: spent, label: `gold spent, ${left} left`, art: fill(share(spent, spent + left)) };
  },
  upgraded(item, ctx) {
    const up = ctx.run.deck.filter((c) => c.up).length;
    return { big: `${up}/${ctx.run.deck.length}`, label: 'cards upgraded', art: fill(share(up, ctx.run.deck.length)) };
  },
  bosses(item, ctx) {
    const fights = item.floors.map((n) => ctx.floor(n)).filter(Boolean);
    const lowest = Math.min(...fights.map((f) => share(f.hp, f.maxHp)));
    return {
      big: pctText(lowest),
      label: fights.length === 1 ? 'HP left after the boss' : 'HP left after the worst boss',
      art: h('div.mo-heads', null, fights.map((f) => foeArt(f, ctx, 1))),
    };
  },
  done(item) {
    return { big: item.floors.length, label: 'last card rewards skipped' };
  },
  strength(item, ctx) {
    return { label: item.title, art: strip((item.pieces ?? []).map((p) => (p.kind === 'relic' ? relicIcon(p.id, ctx) : mini(p, ctx))), TILE_ITEMS) };
  },
};

function goodTile(item, ctx) {
  const drawn = item.id && GOOD[item.id] ? GOOD[item.id](item, ctx) : { label: item.title };
  const floors = item.floors ?? [];
  return h(`article.mo-tile${drawn.big === undefined ? '.is-wordy' : ''}`, {
    style: `--i:${ctx.next()}`,
    onpointerenter: () => ctx.hover(floors),
    onpointerleave: () => ctx.hover(null),
  },
  hitArea(item, floors, ctx),
  h('div.mo-tile-top', null,
    drawn.big !== undefined ? h('b.mo-tile-big', null, drawn.big) : null,
    h('span.mo-icon', null, icon(item.icon, 15))),
  h('span.mo-tile-label', null, drawn.label),
  drawn.art ?? null,
  );
}

// ---- The climb at a glance -----------------------------------------------------------------

let traceIds = 0;

// HP after every floor as one line, the costliest stretch shaded, the end and each finding
// pinned. Pointing shows a floor's HP; clicking opens it. highlight() marks a finding's floors.
function runTrace(run, ctx, marks) {
  const floors = run.floors;
  if (floors.length < 2) return null;
  const last = floors.at(-1);
  const n = floors.length;
  const index = new Map(floors.map((f, i) => [f.n, i]));
  const step = 100 / (n - 1);
  const x = (i) => i * step;
  const hpShare = (f) => (f.maxHp ? Math.max(0, Math.min(1, f.hp / f.maxHp)) : 0);
  const y = (f) => 10 + (1 - hpShare(f)) * 84;
  const line = `M${floors.map((f, i) => `${x(i).toFixed(2)},${y(f).toFixed(2)}`).join('L')}`;
  const { facts } = run.review;
  const worst = facts?.toughest;
  const band = worst?.dmg > 0 && index.has(worst.from) && index.has(worst.to)
    ? { from: Math.max(0, x(index.get(worst.from)) - step / 2), to: Math.min(100, x(index.get(worst.to)) + step / 2) }
    : null;
  const actStarts = floors.map((f, i) => (i > 0 && f.act !== floors[i - 1].act ? i : null)).filter((i) => i !== null);
  const gradient = `mo-grad-${(traceIds += 1)}`;

  const chart = svg('svg', { class: 'mo-trace-svg', viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' },
    svg('defs', null, svg('linearGradient', { id: gradient, x1: '0', y1: '0', x2: '0', y2: '1' },
      svg('stop', { offset: '0', class: 'mo-stop-top' }), svg('stop', { offset: '1', class: 'mo-stop-bottom' }))),
    band ? svg('rect', { class: 'mo-trace-band', x: band.from, y: 0, width: band.to - band.from, height: 100 }) : null,
    actStarts.map((i) => svg('line', { class: 'mo-trace-act', x1: x(i) - step / 2, x2: x(i) - step / 2, y1: 0, y2: 100 })),
    svg('path', { d: `${line}L100,100L0,100Z`, fill: `url(#${gradient})` }),
    svg('path', { class: 'mo-trace-line', d: line }),
  );

  const place = (f) => `left:${x(index.get(f.n)).toFixed(2)}%;top:${y(f).toFixed(2)}%`;
  const pins = [];
  for (const item of marks) {
    const f = ctx.floor(item.floors?.[0]);
    if (f && f !== last) pins.push(h('span.mo-pin.is-mark', { style: place(f) }));
  }
  const low = facts?.lowest;
  const lowFloor = low && low.hp > 0 && low.floor !== last.n ? ctx.floor(low.floor) : null;
  if (lowFloor) pins.push(h('span.mo-pin.is-low', { style: place(lowFloor) }));
  pins.push(run.win
    ? h('span.mo-pin.is-won', { style: place(last) })
    : run.abandoned ? h('span.mo-pin.is-end', { style: place(last) }) : h('span.mo-pin.is-dead', { style: place(last) }, icon('skull', 11)));

  const highlights = h('div.mo-trace-hl');
  const guide = h('span.mo-guide', { hidden: true });
  const readout = h('span.mo-readout', { hidden: true });
  const nearest = (e, plot) => {
    const box = plot.getBoundingClientRect();
    const i = Math.round(((e.clientX - box.left) / box.width) * (n - 1));
    return floors[Math.max(0, Math.min(n - 1, i))];
  };
  const plot = h('div.mo-trace-plot', {
    onpointermove: (e) => {
      const f = nearest(e, e.currentTarget);
      const left = x(index.get(f.n));
      guide.hidden = false;
      readout.hidden = false;
      guide.style.left = `${left}%`;
      readout.textContent = `F${f.n} · ${f.hp}/${f.maxHp}`;
      readout.style.left = `clamp(34px, ${left}%, calc(100% - 34px))`;
    },
    onpointerleave: () => { guide.hidden = true; readout.hidden = true; },
    onclick: (e) => ctx.onFloors([nearest(e, e.currentTarget).n]),
  },
  chart, highlights, guide, pins, readout,
  );

  const acts = [...new Set(floors.map((f) => f.act))].map((act) => {
    const inAct = floors.filter((f) => f.act === act);
    const mid = (x(index.get(inAct[0].n)) + x(index.get(inAct.at(-1).n))) / 2;
    return h('span', { style: `left:${mid.toFixed(2)}%` }, `Act ${act + 1}`);
  });

  // The two or three numbers worth a glance; each shows its floors on the map.
  const figure = (value, label, list, tone = '') => h(list ? `button.mo-fig${tone}` : `div.mo-fig${tone}`, {
    type: list ? 'button' : null,
    onclick: list ? () => ctx.onFloors(list) : null,
  }, h('b', null, value), h('span', null, label));
  const figs = [];
  // A loss's HP going into its last fight is on the hero's chip for that floor, so not here too.
  if (run.win) figs.push(figure(`${last.hp}/${last.maxHp}`, 'HP left', null, '.is-good'));
  if (lowFloor) figs.push(figure(`${low.hp}/${low.maxHp}`, `Lowest · F${low.floor}`, [low.floor]));
  if (band) figs.push(figure(`−${worst.dmg}`, `F${worst.from}–${worst.to}`, range(worst.from, worst.to), '.is-band'));

  const element = h('section.mo-trace', { 'aria-label': 'HP over the run' },
    figs.length ? h('div.mo-figs', null, figs) : null,
    plot,
    h('div.mo-acts', { 'aria-hidden': 'true' }, acts),
  );
  return {
    element,
    highlight(list) {
      highlights.replaceChildren(...(list ?? []).filter((m) => index.has(m)).map((m) => h('i', { style: `left:${x(index.get(m)).toFixed(2)}%` })));
    },
  };
}

// ---- The tab -------------------------------------------------------------------------------

function moreList(cards, limit) {
  const rest = cards.slice(limit);
  return h('div.mo-list', null,
    cards.slice(0, limit),
    rest.length ? h('button.more-link', { type: 'button', title: `${rest.length} more`, onclick: (e) => e.currentTarget.replaceWith(...rest) }, `+${rest.length}`) : null,
  );
}

export function momentsTab(run, catalog, { onFloors, noted = [] }) {
  const { review } = run;
  const byNumber = new Map(run.floors.map((f) => [f.n, f]));
  const profiles = new Map();
  let order = 0;
  const ctx = {
    run,
    catalog,
    names: namer(catalog),
    onFloors,
    floor: (n) => byNumber.get(n) ?? null,
    profile: (n) => {
      if (!profiles.has(n)) profiles.set(n, profileAtFloor(run, n, catalog));
      return profiles.get(n);
    },
    next: () => order++,
    hover: () => {},
  };
  const items = review.review.map(plainItem);
  const ending = items.filter((x) => x.ending ?? x.icon === 'skull');
  const others = items.filter((x) => !ending.includes(x));
  const good = review.good.filter((x) => x.id !== 'close-call').map(plainItem);
  const trace = runTrace(run, ctx, others);
  if (trace) ctx.hover = (list) => trace.highlight(list);

  const section = (title, body, tone = '') => h(`section.side-section${tone}`, null, h('h3.side-label', null, title), body);
  const endingSection = ending.length ? section('The end', endingBlock(ending, ctx), '.is-ending') : null;
  const notesSection = noted.length ? section('Discoveries', discoveryLinks(noted, { run, onFloor: (n) => onFloors([n]) })) : null;
  const reviewSection = others.length ? section('Look again', moreList(others.map((x) => reviewCard(x, ctx)), 3), '.is-review') : null;
  const goodSection = good.length ? section('Went well', h('div.mo-tiles', null, good.map((x) => goodTile(x, ctx)))) : null;

  // A win is told from what went right; a loss from what ended it.
  return h('div.tab-body.is-moments', null,
    trace?.element,
    run.win ? [goodSection, notesSection, reviewSection] : [endingSection, notesSection, reviewSection, goodSection],
    !run.floors.length ? h('p.verdict', null, review.verdict) : null,
  );
}
