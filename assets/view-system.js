// The design system, drawn with the kit itself, so this page can never drift from the site:
// the colours, the type, the shapes and the pieces every page is built from. tokens.css holds
// every value; test/design.test.mjs keeps the stylesheets on it. Linked from the footer.
import { src } from './art.js';
import { relyMeter, testChip } from './foe-details.js';
import {
  page, pageHead, pips, seg, segItem, stats, tally, mark, tile, searchBox, sortMenu, charIcon, nodeArt,
  rail, wallHead, wallHeading, detailPage, groupHead, tabs, recordBars, outcomeStrip,
} from './kit.js';
import { findRow } from './find-row.js';
import { peekCard, peekName } from './peek.js';
import { youSwatch } from './view-wall.js';
import { cardView, cardWithUpgrade, thumbs } from './pieces.js';
import { h, icon } from './ui.js';

const swatch = (token, { ink = false } = {}) => h('div.sys-swatch', null,
  h(`span.sys-chip${ink ? '.is-ink' : ''}`, { style: `--v:var(${token})` }),
  h('code', null, token.replace(/^--/, '')));

const group = (label, items) => h('div.sys-group', null, h('h3.label', null, label), h('div.sys-row', null, items));

function section(title, caption, ...body) {
  return h('section.sys-section', null,
    h('div.section-head', null, h('h2', null, title), caption ? h('p', null, caption) : null),
    body);
}

function colour() {
  return section('Colour', 'Navy night, parchment ink, and one candle. Gold marks only what is yours, picked, won or open.',
    group('Night', ['--bg', '--sunk', '--surface', '--surface-2', '--surface-3', '--surface-4', '--float'].map((t) => swatch(t))),
    group('Ink', ['--ink', '--ink-2', '--ink-3', '--ink-4'].map((t) => swatch(t, { ink: true }))),
    group('Candle', ['--gold', '--gold-soft', '--gold-line'].map((t) => swatch(t))),
    group('Tones', ['--good', '--good-ink', '--good-soft', '--bad', '--bad-ink', '--bad-soft', '--warn', '--warn-ink', '--info'].map((t) => swatch(t))),
    group('Rooms', ['--boss', '--elite', '--rest', '--event', '--ancient', '--treasure', '--hallway'].map((t) => swatch(t))),
    group('Monsters', ['--hp-bar', '--hp-bar-hi', '--hp-track'].map((t) => swatch(t))),
    group('Tests', ['--test-fd', '--test-fb', '--test-sd', '--test-sb', '--test-mo', '--test-twist'].map((t) => swatch(t))));
}

function type() {
  const titles = [['--title-2xl', '23%'], ['--title-xl', 'The Insatiable'], ['--title-lg', 'Discoveries'], ['--title-md', 'Runs'],
    ['--title-sm', 'Tests you on'], ['--title-xs', 'Knowledge Demon']];
  const texts = [['--text-xl', 'Killed by Waterfall Giant on floor 17'], ['--text-lg', 'Have an answer ready for Lunging Bite every cycle.'],
    ['--text-md', 'Buttons, rows and panel text'], ['--text-sm', 'Meta lines, chips and detail'], ['--text-xs', 'Captions under numbers'],
    ['--text-2xs', 'Ticks and floor numbers']];
  const line = (font) => ([token, sample]) => h('div.sys-type', null,
    h('code', null, token.replace(/^--/, '')),
    h(`span.sys-sample.is-${font}`, { style: `font-size:var(${token})` }, sample));
  return section('Type', 'Kreon writes names and numbers, Inter writes the interface and sentences.',
    h('div.sys-types', null, titles.map(line('display'))),
    h('div.sys-types', null, texts.map(line('sans')), h('div.sys-type', null, h('code', null, 'label'), h('span.label', null, 'Deck shape'))));
}

function shape() {
  const radii = ['--r-2xs', '--r-xs', '--r-sm', '--r-md', '--r-lg', '--r-pill'];
  const space = [2, 4, 6, 8, 12, 16, 20, 24, 32, 40, 48, 64];
  return section('Shape and space', 'A 4px grid. Corners grow with the thing: a pip, a chip, a button, a tile, a panel.',
    group('Corners', radii.map((t) => h('div.sys-swatch', null, h('span.sys-radius', { style: `border-radius:var(${t})` }), h('code', null, t.replace(/^--/, ''))))),
    group('Space', space.map((n) => h('div.sys-swatch', null, h('span.sys-space', { style: `width:${n}px` }), h('code', null, n)))),
    group('Heights', ['--h-sm', '--h-md', '--h-lg'].map((t) => h('div.sys-swatch', null, h('span.sys-height', { style: `height:var(${t})` }), h('code', null, t.replace(/^--/, ''))))));
}

// The frame every page is built on, drawn by page() itself: the gaps shown are the real ones.
function frame() {
  const block = (name, what) => h('div.sys-block', null, h('b', null, name), h('code', null, what));
  return section('Page frame', 'Every page is one column of blocks, and only the frame spaces them, so nothing moves when you switch pages or tabs.',
    h('div.sys-frame', null, page({
      back: { href: '#system', label: 'Back' },
      head: block('Head', 'pageHead, or a hero'),
      tabs: block('Tabs', 'tabs'),
      tools: block('Tools', 'a strip of choices (runsStrip)'),
      body: [block('Body', 'content'), block('Body', 'more content')],
    })));
}

function states() {
  const choice = seg('Example', [
    segItem({ on: true }, 'All'), segItem({}, icon('check', 14), 'Wins'), segItem({}, icon('skull', 13), 'Losses'),
  ]);
  const tabRow = h('nav.tabs', null, h('span.tab', { 'aria-current': 'page' }, 'History'), h('span.tab', null, 'Stats'));
  const open = tile({ name: 'The Insatiable', picture: h('span.sys-art', null, icon('boss', 36)), cls: '.is-open' });
  const shut = tile({ name: 'Vantom', picture: h('span.sys-art', null, icon('boss', 36)) });
  return section('State', 'Three marks, the same on every page.',
    h('div.sys-states', null,
      h('div.sys-state', null, h('h3.label', null, 'Where you are'), tabRow),
      h('div.sys-state', null, h('h3.label', null, 'What you picked'), choice),
      h('div.sys-state', null, h('h3.label', null, 'What is open'), h('div.wall.is-boss', null, open, shut))));
}

function pieces() {
  const search = searchBox('Search');
  return section('Pieces', 'Build from these; a page adds only what is its own.',
    group('Buttons', [
      h('button.btn', { type: 'button' }, 'Plain'),
      h('button.btn.is-primary', { type: 'button' }, icon('copy', 14), 'Primary'),
      h('button.btn.is-gold', { type: 'button' }, 'Soft gold'),
      h('button.btn.is-ghost', { type: 'button' }, icon('cross', 13), 'Ghost'),
      h('span.sys-on-art', null, h('button.btn.is-scrim.is-sm', { type: 'button' }, icon('back', 14), 'On art')),
      h('a.go', { href: '#system' }, 'Every move', icon('arrow', 12)),
    ]),
    group('Badges', [
      h('span.badge.is-win', null, icon('check', 12), 'Won'), h('span.badge.is-boss', null, icon('boss', 12), 'Act 3 boss'),
      h('span.badge.is-loss', null, icon('cross', 12), 'Before Act 3 boss'),
      h('span.badge.is-gold', null, 'New'), h('span.badge', null, 'A10'),
    ]),
    group('Fields', [search.el, sortMenu([{ key: 'a', label: 'Hits hardest' }, { key: 'b', label: 'Most seen' }], 'a', () => {})]),
    group('Numbers', [
      stats([{ value: '16', label: 'fights' }, { value: '−28', label: 'HP avg' }, { value: '2', label: 'deaths', tone: 'bad' }, { value: '−10', label: 'best fight', tone: 'good' }]),
    ]),
    group('Marks', [
      mark('spire', 'A10', 'Ascension'), mark('clock', '36m', 'Run time'), mark('gold', '219', 'Gold'),
      tally(2, 29), h('span.mark-skull', null, icon('skull', 12), 5), pips([true, false, false, true, false, true, true]),
      charIcon('IRONCLAD', 'Ironclad'),
    ]),
    group('Tooltip', [h('div.tip-body.sys-tip', null, h('strong', null, 'Elite Hunter'), h('div.tip-meta', null, 'Gold badge'), h('p', null, 'Defeat every elite in a run.'))]));
}

// The walls' pieces (rebuild-spec §2.3–2.6): the rail in each of its looks, the head with its
// chips, and the peek beside a tile and as a phone's sheet. Links all stay on this page.
function walls(catalog) {
  const here = '#system';
  const opt = (label, n, more = {}) => ({ href: here, label, n, ...more });
  const theRail = rail({
    search: searchBox('Find a card').el,
    sections: [
      { key: 'char', label: 'Character', look: 'chars', options: [
        opt('Ironclad', 186, { on: true, ico: charIcon('IRONCLAD', 'Ironclad', { size: 'sm' }) }),
        opt('Silent', 189, { ico: charIcon('SILENT', 'Silent', { size: 'sm' }) }),
        opt('Regent', 189, { ico: charIcon('REGENT', 'Regent', { size: 'sm' }) }),
        opt('Necro', 189, { title: 'Necrobinder', ico: charIcon('NECROBINDER', 'Necrobinder', { size: 'sm' }) }),
      ] },
      { key: 'type', label: 'Type', options: [
        opt('Attack', 239, { ico: icon('attack', 14) }), opt('Skill', 305, { on: true, ico: icon('skill', 14) }),
        opt('Power', 133, { ico: icon('power', 14) }), opt('Quest', 0),
      ] },
      { key: 'cost', label: 'Cost', look: 'coins', options: ['0', '1', '2', '3+', 'X'].map((c, i) => opt(c, [80, 310, 140, 40, 12][i], { on: c === '1' })) },
      { key: 'act', label: 'Act', options: [
        opt('Act 1', 41, { on: true, children: [
          opt('Overgrowth', 22, { sub: 'Act 1 · A' }), opt('Underdocks', 19, { sub: 'Act 1 · B' }),
        ] }),
        opt('Act 2', 33),
      ] },
      { key: 'fight', label: 'Fight', options: [
        opt('Bosses', 12, { ico: nodeArt('boss', null, { size: 'sm' }) }), opt('Elites', 18, { ico: nodeArt('elite', null, { size: 'sm' }) }),
      ] },
      { key: 'does', label: 'Does', options: ['fd', 'fb', 'sd'].map((k, i) => opt(['Damage', 'Block', 'Scaling damage'][i], [299, 150, 114][i], { ico: h(`span.test-dot.t-${k}`) })) },
      { key: 'you', label: 'You', options: [['took', 'You took it', 120], ['skipped', 'Only skipped', 23], ['never', 'Never offered', 0],
        ['won', 'In a win', 64], ['killed', 'Killed you', 4], ['find', 'In a find', 7], ['drafts', 'Plans to check', 86]]
        .map(([v, label, n]) => opt(label, n, { ico: youSwatch(v) })) },
    ],
    foot: [h('span', null, h('b', null, '34/120'), ' checked for Ironclad'), h('a.go', { href: here }, 'Show unchecked')],
  });
  const head = (toggle) => wallHead({
    n: 42, noun: 'cards',
    toggle: toggle ? h('button.btn.is-sm.rail-toggle', { type: 'button', 'aria-expanded': 'false' }, 'Filters', h('span.badge', null, 2)) : null,
    chips: [{ href: here, name: 'Silent' }, { href: here, name: 'Block' }],
    clear: here,
    sort: sortMenu([{ key: 'game', label: 'Game order' }, { key: 'strong', label: 'Strongest for block first' }], 'game', () => {}),
  });
  const cardPeek = (cls = '') => {
    const el = peekCard({
      name: 'Bash', kicker: 'Ironclad · Basic Attack',
      body: [
        h('div.peek-art', null, cardWithUpgrade({ id: 'BASH' }, catalog, { size: 'deck' })),
        h('div.peek-tags', null, h('span.peek-label', null, 'Does'), testChip('fd', { size: 'sm', href: here })),
        h('p.peek-line', null, h('b', null, 'Taken 3 of 7'), ' times offered'),
        h('p.peek-odds', null, h('b', null, 'Won 31%'), ' of runs with it · all runs 29%'),
        h('a.peek-find', { href: here }, h('span.peek-find-mark', { 'aria-hidden': 'true' }, '✦'), 'In a find: ', h('b', null, 'Bash into Vulnerable')),
      ],
      href: here,
    });
    if (cls) el.classList.add(cls);
    return el;
  };
  const beside = tile({ id: 'BASH', href: here, cls: '.is-card.is-open', picture: cardView({ id: 'BASH' }, catalog, { size: 'deck' }), name: 'Bash', find: 'find' });
  return section('Walls', 'A rail of filters on the left, the head with what is on, the tiles, and a peek beside the one you tapped.',
    h('div.sys-walls', null,
      h('div.sys-group', null, h('h3.label', null, 'Rail'), theRail),
      h('div.sys-group', null,
        h('h3.label', null, 'Head'), head(false),
        h('h3.label', null, 'Head on a phone'), head(true),
        h('h3.label', null, 'Group heading'), wallHeading({ label: 'Common', glyph: h('i.rarity-gem.is-common'), sub: '25 had' }),
        h('h3.label', null, 'Tile marks'), h('div.wall.is-relic', null,
          tile({ id: 'A', cls: '.is-relic', picture: h('span.sys-art', null, icon('relic', 36)), num: { n: 12, title: 'Held in 12 runs' }, find: 'find' }),
          tile({ id: 'B', cls: '.is-relic.is-dim', picture: h('span.sys-art', null, icon('relic', 36)), find: 'trap' })))),
    h('div.sys-peeks', null,
      h('div.sys-group', null, h('h3.label', null, 'Peek beside a tile'), h('div.sys-peek-slot', null, h('div.wall.is-card', null, beside), cardPeek())),
      h('div.sys-group', null, h('h3.label', null, 'Peek as a phone sheet'), h('div.sys-peek-slot.is-phone', null, cardPeek('is-sheet')))));
}

// A find as a row (§2.10), full and compact, drawn from a made-up find so it never changes.
const SAMPLE_FIND = {
  id: 'sample', kind: 'combo', character: 'IRONCLAD', need: 'sd', added: '2026-12-08',
  title: 'Inflame into Demon Form', subtitle: 'Strength now, more every turn after',
  pieces: [{ items: [{ card: 'INFLAME' }] }, { items: [{ card: 'DEMON_FORM' }] }],
  math: [{ value: '2', label: 'Strength now' }, { op: '+', value: '3', label: 'a turn' }, { result: true, value: '11', label: 'by turn 4' }],
};

// A row and its peek, live: the row is a glance (its picture, its name, one figure), and a tap
// opens the rest beside it in the wall's own card (peekOn in peek.js). Drawn as a counter.
function rowWithPeek(catalog) {
  const row = h('div.counter-row');
  const name = 'Strength, then more';
  const words = h('div.counter-words');
  words.append(
    h('h4.counter-title', null, peekName(name, row, () => ({
      name,
      kicker: 'Inflame, Demon Form',
      body: [
        h('p.peek-desc', null, 'Two Strength now and three more every turn after, so every hit grows.'),
        h('p.peek-line', null, h('b', null, 'Needs: '), '3 energy on an early turn'),
      ],
    }), { by: words })),
    h('div.counter-foot', null, relyMeter('setup')));
  row.append(thumbs([{ card: 'INFLAME' }, { card: 'DEMON_FORM' }], catalog, { op: '+' }), words);
  return row;
}

// A detail page in small (rebuild-spec §2.7), its main column in tabs with the character tabs
// (§2.8) and group heads inside one, and the record pieces.
function details(catalog) {
  const here = '#system';
  const block = (what) => h('div.sys-block', null, h('code', null, what));
  const charTabs = tabs([
    { href: here, on: true, glyph: charIcon('IRONCLAD', 'Ironclad', { size: 'sm' }), label: 'Ironclad' },
    { href: here, glyph: charIcon('SILENT', 'Silent', { size: 'sm' }), label: 'Silent' },
    { href: here, glyph: charIcon('REGENT', 'Regent', { size: 'sm' }), label: 'Regent', dim: true },
  ], { label: 'Plan for', cls: '.char-tabs' });
  const sample = detailPage({
    crumb: [{ href: here, label: 'Monsters' }, { label: 'Act 1' }],
    hero: { scene: [src.scene('the_insatiable_boss')], art: h('span.sys-art', null, icon('boss', 64)), kicker: 'Act 1 boss · Overgrowth', title: 'The Insatiable', lede: [icon('heart', 16), '230 HP'],
      facts: [mark('skull', '2', 'Deaths'), mark('check', '5', 'Wins')] },
    tab: 'counters',
    main: [
      { id: 'moves', title: 'Moves', href: here, body: block('section body') },
      { id: 'counters', title: 'Counters', href: here, body: [charTabs, groupHead('Main way', { tone: 'gold' }), block('group rows'), groupHead('Other way'), block('group rows')] },
    ],
    side: [{ title: 'Your record', body: block('side body') }],
    foot: [h('a.go', { href: here }, 'Every monster', icon('arrow', 12))],
  });
  const ch = (id, name) => charIcon(id, name, { size: 'sm' });
  const findCtx = { catalog, names: { character: (id) => id[0] + id.slice(1).toLowerCase() }, runs: [] };
  return section('Detail pages', 'One template for a monster, card, relic, event or character: the way back, the hero, sections (stacked, or one at a time in tabs), a side column and a quiet foot. A hero given a scene is a banner, as a run\'s is: the place behind it, the art at its left, the facts at its right end (a monster\'s page). Inside a section, a group head (small caps over a hairline) starts each group.',
    h('div.sys-frame.is-wide', null, sample),
    h('div.sys-states', null,
      h('div.sys-state', null, h('h3.label', null, 'Record bars'), recordBars([
        { glyph: ch('IRONCLAD', 'Ironclad'), name: 'Ironclad', href: here, won: 3, died: 2, n: 5 },
        { glyph: ch('SILENT', 'Silent'), name: 'Silent', href: here, won: 1, died: 3, n: 4 },
        { glyph: ch('REGENT', 'Regent'), name: 'Regent', n: 0 },
      ])),
      h('div.sys-state', null, h('h3.label', null, 'How runs ended'),
        outcomeStrip(['early', 'early', 'boss', 'win', 'early', 'boss', 'win', 'win', 'early', 'win'])),
      h('div.sys-state', null, h('h3.label', null, 'Thumbnails'),
        thumbs([{ card: 'BASH' }], catalog),
        thumbs([{ card: 'INFLAME' }, { card: 'DEMON_FORM', up: 1 }, { relic: 'VAJRA' }], catalog, { op: '+' }),
        thumbs([{ card: 'DARK_EMBRACE' }, { card: 'FEEL_NO_PAIN' }, { relic: 'CHARONS_ASHES' }, { relic: 'BURNING_BLOOD' }, { potion: 'BLOCK_POTION' }], catalog))),
    h('div.sys-states', null,
      h('div.sys-state', null, h('h3.label', null, 'A find, as a row'), findRow(SAMPLE_FIND, findCtx)),
      h('div.sys-state', null, h('h3.label', null, 'A find in a side column'), findRow(SAMPLE_FIND, findCtx, { compact: true }))),
    h('div.sys-states', null,
      h('div.sys-state', null, h('h3.label', null, 'A row and its peek: tap it'), rowWithPeek(catalog))));
}

export function renderSystem(store) {
  const catalog = store?.catalog ?? {};
  const content = page({ head: pageHead('Design'), body: h('div.sys', null, colour(), type(), shape(), frame(), states(), pieces(), walls(catalog), details(catalog)) });
  return { title: 'Design', nav: 'system', content };
}
