// A card's or relic's own page, #card-<id> or #relic-<id> (rebuild-spec §3.8–3.9), read top to
// bottom: the card beside its upgrade (or the relic and what it does) and what it does for a deck;
// how often you took it and how your runs went with it against the line of all your runs; the
// fights it helps in; your finds with it; the combos it made in your decks; take or skip. The side
// has your runs with it and how it went for each character. The foot steps to the ones before and
// after it in the game's order (← and → too). Something never offered to you keeps only what the
// game and the guide say. The pieces are in card-details.js.
import { art, src } from './art.js';
import { combosIn } from './build.js';
import { comboCard } from './build-panel.js';
import { findItem, helpsIn, isMet, itemContext, itemName, itemNeighbours, metaOf, ownerOf, roleTags, takeOrSkip, tradeRow } from './card-details.js';
import { itemOdds, rewardsWith, tradeoffs, withAndWithout } from './collection-stats.js';
import { notesWith } from './discoveries.js';
import { allVisits } from './events.js';
import { COLORLESS } from './facets.js';
import { findRows } from './find-row.js';
import { charIcon, detailPage, firstFew, pips, recordBars } from './kit.js';
import { peekOn, returnHref } from './peek.js';
import { cardWithUpgrade } from './pieces.js';
import { cardHref, eventHref, relicHref, wallHref } from './routes.js';
import { readRuns } from './run-files.js';
import { rolesOf } from './build.js';
import { CHARACTERS, countable } from './stats.js';
import { h, plural, richText } from './ui.js';
import { runRow } from './view-shared.js';

const WORDS = { card: { one: 'Card', wall: 'Cards' }, relic: { one: 'Relic', wall: 'Relics' } };
const WALL = { card: 'cards', relic: 'relics' };
const pct = (x) => `${Math.round(x * 100)}%`;
const hrefOf = (kind, id) => (kind === 'card' ? cardHref(id) : relicHref(id));
// A starting card or relic is in every run of its character: no offers, and no odds to tell.
const isStarter = (meta) => /^(basic|starter)$/i.test(meta.rarity ?? '');
const RUNS_SHOWN = 6;

// How often you took it, and how your runs went with it against the line of all your runs. The
// win line is a glance, the share and the bar; its peek holds the counts, what the line is and how
// other players do. With too few runs to say, other players' share shows on the page instead.
function numbers(entry, odds, meta, ctx) {
  // The kicker already says it starts the run ("Basic Attack · Ironclad", "Starter relic ·
  // Ironclad"), so a starter has only other players' share.
  if (isStarter(meta)) return [community(meta)];
  const offered = odds.offered
    ? h('p.big-line', null, h('b', null, `${odds.took} of ${odds.offered}`), h('span', null, ` ${odds.offered === 1 ? 'time' : 'times'} offered, you took it`))
    : h('p.big-line', null, h('span', null, 'You had it in '), h('b', null, plural(entry.inDecks, 'run')));
  if (!odds.enough) return [offered, h('p.odds-note', null, 'Too few runs with it to say'), community(meta)];
  const block = h('div.odds');
  const line = h('button.big-line', { type: 'button' }, h('b', null, pct(odds.winRate)), h('span', null, ' of runs with it won'));
  block.append(line, h(`div.odds-bar${odds.winRate < odds.base.winRate ? '.is-bad' : ''}`, { 'aria-hidden': 'true' },
    h('i', { style: `--w:${pct(odds.winRate)}` }), h('b', { style: `--at:${pct(odds.base.winRate)}` })));
  peekOn(line, () => ({
    name: 'Runs with it',
    body: [
      h('p.peek-line', null, 'Won ', h('b', null, String(odds.wins)), ` of ${plural(odds.held, 'run')}`),
      h('p.peek-line', null, 'The line on the bar: ', h('b', null, pct(odds.base.winRate)), ', all your runs as these characters'),
      Number.isFinite(meta.winRate) ? h('p.peek-line', null, 'Other players: ', h('b', null, `${Math.round(meta.winRate)}%`)) : null,
    ],
  }), { anchor: block });
  return [offered, block];
}

// Other players' numbers, from the community data, in a quieter voice.
const community = (meta) => (Number.isFinite(meta.winRate) ? h('p.odds-note', null, `Other players win ${Math.round(meta.winRate)}% of runs with it`) : null);

// Your runs that ended with it, newest first: a few, then the rest on a tap.
function runsWith(runs, catalog) {
  return firstFew(h('div.run-list.is-compact'), runs.map((run) => runRow(run, catalog, { compact: true })), RUNS_SHOWN);
}

// How it went for each character who met it: runs with it won, out of runs with it. With only one
// character it would be the runs above it again, so it shows from two.
function byCharacter(id, ctx) {
  const rows = CHARACTERS.map((c) => ({ c, odds: itemOdds(id, ctx.runs, ctx.kind, { character: c }) })).filter(({ odds }) => odds.held || odds.offered);
  if (rows.length < 2) return null;
  return recordBars(rows.map(({ c, odds }) => ({
    glyph: charIcon(c, null, { size: 'sm' }),
    name: ctx.names.character(c),
    won: odds.wins, died: odds.held - odds.wins, n: odds.held,
    title: `${odds.offered ? `Took it ${odds.took} of ${odds.offered} times offered. ` : ''}Won ${odds.wins} of ${plural(odds.held, 'run')} with it`,
  })));
}

// What you chose around it: what you left when you took it, and what you took when you didn't.
function choices(id, ctx) {
  const t = tradeoffs(id, rewardsWith(id, ctx.runs, ctx.kind));
  return [
    t.over.length ? [h('p.label', null, 'When you took it, you left'), tradeRow(t.over, ctx)] : null,
    t.instead.length || t.skippedAll ? [h('p.label', null, 'When you skipped it, you took'),
      t.instead.length ? tradeRow(t.instead, ctx) : null,
      t.skippedAll ? h('p.odds-note', null, `Nothing at all ${t.skippedAll === 1 ? 'once' : `${t.skippedAll} times`}`) : null] : null,
  ];
}

// Whose it is, as the kicker says it: "Uncommon Attack · Ironclad", "Common relic · Any character".
function whoseName(ctx, meta, owner) {
  if (owner) return ctx.names.character(owner);
  return meta.pool === 'colorless' ? 'Colorless' : ctx.kind === 'card' ? null : 'Any character';
}

export function renderItem(store, kind, id) {
  const ctx = itemContext(store, kind);
  const entry = findItem(ctx, id);
  const crumbBack = { href: returnHref(WALL[kind], entry ? id : null), label: WORDS[kind].wall };
  if (!entry) {
    return {
      nav: WALL[kind],
      title: WORDS[kind].one,
      content: detailPage({ crumb: [crumbBack], hero: { title: `No ${kind} by that name`, lede: 'It may have been renamed in a game update.' } }),
    };
  }
  const meta = metaOf(ctx, id);
  const owner = ownerOf(ctx, id);
  const whose = whoseName(ctx, meta, owner);
  const met = isMet(entry);
  const odds = itemOdds(id, ctx.runs, kind);
  const held = [...withAndWithout(id, ctx.runs, kind).with].reverse();
  const tags = roleTags(rolesOf(kind, id, store.catalog), { char: owner, kind });
  const notes = notesWith(ctx.notes, id);

  // Read from the run files once the page is up: the combos it made, and the Ancients that offered
  // it. Each fills its own section; a page left before then drops the answer.
  let alive = true;
  const reading = () => h('p.odds-note', null, 'Reading your runs…');
  const combosSlot = met && held.length ? h('div.use-combos', null, reading()) : null;
  const ancientSlot = kind === 'relic' && meta.rarity === 'Ancient' ? h('div.offer-links', null, reading()) : null;

  const main = [
    { id: 'numbers', body: met ? numbers(entry, odds, meta, ctx) : [h('p.big-line', null, h('span', null, kind === 'card' ? 'Never offered to you' : 'You never had it')), community(meta)] },
    { id: 'helps', title: 'Where it helps', body: helpsIn(id, ctx) },
    { id: 'finds', title: 'In your finds', body: findRows(notes, { catalog: ctx.catalog, names: ctx.names, runs: ctx.runs }) },
    met ? { id: 'combos', title: 'Combos in your decks', body: combosSlot } : null,
    ancientSlot ? { id: 'ancients', title: 'Ancients that offered it', body: ancientSlot } : null,
    met && odds.offered ? { id: 'take', title: 'Take or skip', body: [takeOrSkip(entry, ctx), choices(id, ctx)] } : null,
  ].filter(Boolean);
  const side = met ? [
    // How many is in the list's "Show all n", or plain to count when it is short.
    { id: 'runs-with', title: 'Your runs with it', body: held.length ? runsWith(held, ctx.catalog) : null },
    { title: 'By character', body: byCharacter(id, ctx) },
  ] : [];

  const { prev, next } = itemNeighbours(ctx, entry);
  const all = kind === 'card'
    ? { href: wallHref('cards', { char: owner || (meta.pool === 'colorless' ? COLORLESS : ''), type: meta.type }), label: `All ${[whose, meta.type ? `${meta.type.toLowerCase()}s` : 'cards'].filter(Boolean).join(' ')} →` }
    : { href: wallHref('relics', { char: owner, rarity: meta.rarity }), label: `All ${[meta.rarity, 'relics'].filter(Boolean).join(' ')} →` };
  const content = detailPage({
    // Only the way back: whose it is and its rarity are the kicker's.
    crumb: [crumbBack],
    hero: kind === 'card' ? {
      art: cardWithUpgrade({ id }, ctx.catalog, { size: 'lg' }),
      kicker: [[meta.rarity, meta.type].filter(Boolean).join(' '), whose].filter(Boolean).join(' · '),
      title: itemName(ctx, id),
      facts: tags,
    } : {
      art: art(src.relic(id), itemName(ctx, id), { cls: 'hero-relic' }),
      kicker: [`${meta.rarity ?? ''} relic`.trim(), whose].filter(Boolean).join(' · '),
      title: itemName(ctx, id),
      lede: meta.desc ? richText(meta.desc) : null,
      facts: tags ? [h('span.label', null, 'Answers'), tags] : null,
    },
    main,
    side,
    foot: [
      prev ? h('a.go', { href: hrefOf(kind, prev.id), title: 'Previous (←)' }, `← ${prev.name}`) : null,
      next ? h('a.go', { href: hrefOf(kind, next.id), title: 'Next (→)' }, `${next.name} →`) : null,
      h('a.go', { href: all.href }, all.label),
    ],
  });

  async function fillCombos() {
    const { runs: files } = await readRuns(store, held.map((r) => r.id));
    if (!alive) return;
    const found = combosIn(id, files.filter(Boolean), ctx.catalog);
    combosSlot.replaceChildren(...(found.length ? found.map(({ combo, runs }) => h('div.use-combo', null,
      comboCard(combo, ctx.catalog),
      h('span.use-combo-runs', null, plural(runs.length, 'run'), pips([...runs].reverse().map((run) => ({
        win: run.win, href: `#run-${run.id}`, title: `${ctx.names.character(run.character)} · ${run.win ? 'Won' : `Died on floor ${run.floor}`}`,
      })))))) : [h('p.odds-note', null, 'No combos with it yet')]));
  }

  // The Ancients that offered it in your runs, each a link to its page.
  async function fillAncients() {
    const { runs: files } = await readRuns(store, countable(ctx.runs).map((r) => r.id));
    if (!alive) return;
    const ancients = new Set(allVisits(files.filter(Boolean))
      .filter((v) => v.ancient && (v.raw?.ancient ?? []).some((r) => r.id === id)).map((v) => v.id));
    ancientSlot.replaceChildren(...(ancients.size
      ? [...ancients].map((event) => h('a.go', { href: eventHref(event) }, `${ctx.names.event(event)} ›`))
      : [h('p.odds-note', null, 'No Ancient offered it to you yet')]));
  }

  const onKey = (e) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    const target = e.key === 'ArrowLeft' ? prev : e.key === 'ArrowRight' ? next : null;
    if (!target) return;
    e.preventDefault();
    location.hash = hrefOf(kind, target.id);
  };

  return {
    nav: WALL[kind],
    title: itemName(ctx, id),
    content,
    mounted: () => {
      document.addEventListener('keydown', onKey);
      if (combosSlot) fillCombos().catch((err) => console.error(err));
      if (ancientSlot) fillAncients().catch((err) => console.error(err));
    },
    cleanup: () => {
      alive = false;
      document.removeEventListener('keydown', onKey);
    },
  };
}
