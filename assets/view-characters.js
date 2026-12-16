// The Characters stage, #characters (rebuild-spec §3.11), and a character's own page,
// #character-<C> (§3.12).
//
// The stage is the six heroes in the game's order over the menu scene, each with its record and
// how its last ten runs ended; a hero is a link to its page, with no peek.
//
// A character's page: the hero (the character select art, a coin per character to switch, the win
// rate and every run as how it ended), then Answers by need, worst gap first: your own finds for
// the need, then the guide's standard answers, your own picks marked with a gold star (standing()
// in foe-details.js). Review mode (--review, switched by the review-toggle beside the heading while
// drafts are left) gives each draft Keep and Drop, and the review bar; the keys don't depend on
// the fight, so a mark here is a mark on every monster page. Then your finds about choices on the
// map, and the twists the guide has answers for. The side column: what stayed in the decks that
// won, the fights that ended runs, and the walls for this character. The numbers are in
// characters.js.
import { art, src } from './art.js';
import { answersByNeed, characterRecord, hardestFights, keptInWins } from './characters.js';
import {
  answerKeyOf, counterRow, findFoe, foeArt, foeContext, reviewBar, reviewToggle, reviewToggleWords, testChip, testClass,
} from './foe-details.js';
import { findRows } from './find-row.js';
import { detailPage, outcomeStrip, page, pageHead } from './kit.js';
import { lackCounts } from './needs.js';
import { OUTCOMES } from './outcomes.js';
import { cardView, relicView } from './pieces.js';
import { cardHref, characterHref, eventHref, monsterHref, relicHref, testHref, wallHref } from './routes.js';
import { CHARACTERS, countable } from './stats.js';
import { characterClass, dateLabel, h, withTip } from './ui.js';
import { namer } from './view-shared.js';

const pct = (x) => `${Math.round(x * 100)}%`;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const lossWord = (n) => (n === 1 ? '1 loss' : `${n} losses`);
const OUTCOME_WORDS = Object.fromEntries(OUTCOMES.map((o) => [o.key, o.about]));

// Each run as how it ended, with its date in the tooltip, oldest first.
function strip(record, runsById) {
  return outcomeStrip(record.strip.map((r) => {
    const run = runsById.get(r.id);
    return { outcome: r.outcome, title: [OUTCOME_WORDS[r.outcome], run ? dateLabel(run.start) : null].filter(Boolean).join(' · ') };
  }));
}

// ---- The stage -------------------------------------------------------------------------------

export function renderCharacters(store) {
  const runs = store.index.runs;
  const names = namer(store.catalog);
  const runsById = new Map(runs.map((r) => [r.id, r]));
  const heroes = CHARACTERS.map((c) => {
    const rec = characterRecord(runs, c);
    const name = names.character(c);
    return h(`a.char-hero.${characterClass(c)}${rec.runs ? '' : '.is-new'}`, {
      href: characterHref(c),
      'aria-label': rec.runs ? `${name}: won ${rec.wins} of ${rec.runs}` : `${name}: no runs yet`,
    },
    art(src.character(c), '', { cls: 'char-hero-art' }),
    h('h2.char-hero-name', null, name),
    rec.runs
      ? [h('p.char-hero-record', null, h('b', null, rec.wins), ` won of ${rec.runs}`), strip({ strip: rec.strip.slice(-10) }, runsById)]
      : h('p.char-hero-record.is-none', null, 'No runs yet'));
  });
  return {
    nav: 'characters',
    title: 'Characters',
    content: page({
      cls: '.is-stage',
      head: pageHead('Characters'),
      body: h('div.char-stage', null,
        art(src.scene('main_menu_bg'), '', { cls: 'char-stage-bg' }),
        h('div.char-heroes', null, heroes)),
    }),
  };
}

// ---- A character's page --------------------------------------------------------------------

// A coin per character, the open one marked; "Characters ›" leads back to the stage.
function coinRow(current, names) {
  return [
    h('a.go', { href: wallHref('characters') }, 'Characters ›'),
    h('span.char-coins', null, CHARACTERS.map((c) => h(`a.char-coin.${characterClass(c)}`, {
      href: characterHref(c),
      title: names.character(c),
      'aria-label': names.character(c),
      'aria-current': c === current ? 'page' : null,
    }, art(src.token(c), '', { cls: 'char-coin-art' })))),
  ];
}

// One need: its dot, name and question, how many losses lacked it (the section's aside says how
// many losses there are), your finds, then the standard answers with Keep and Drop.
function needBlock(need, losses, ctx, findCtx) {
  const head = h('div.need-head', null,
    h('span.test-dot', { class: testClass(need.key) }),
    h('div.need-words', null, h('h2.need-title', null, need.label), need.question ? h('p.need-q', null, need.question) : null),
    need.lacked !== null
      ? h('p.need-lack', { title: `${need.lacked} of your ${lossWord(losses)} died with a deck short on this` },
        h('b', null, need.lacked), ' lacked it')
      : null);
  const finds = findRows(need.finds, findCtx);
  const answers = need.answers.map((entry) => counterRow(entry, 'answer', need.key, null, ctx));
  return h(`div.need-block.${testClass(need.key)}`, null,
    head,
    finds ? [h('h3.label', null, 'Your finds'), finds] : null,
    answers.length
      ? [h('h3.label', null, finds ? 'Standard answers' : 'Standard answers · no finds of yours yet'), h('div.answer-rows', null, answers)]
      : null,
    !finds && !answers.length ? h('p.need-none', null, 'Nothing for this yet') : null);
}

// The cards and relics still in the deck at the end of each win, with how many wins kept them. The
// heading says how many wins there are, so each says only its count (×7), the site's "times".
function keptBody(kept, catalog, names) {
  if (!kept.wins || (!kept.cards.length && !kept.relics.length)) return null;
  const n = (x) => h('span.kept-n', null, `×${x}`);
  return [
    kept.cards.length ? h('div.kept-grid.is-cards', null, kept.cards.map((c) => h('a.kept', {
      href: cardHref(c.id), title: `${names.card(c.id)}: in ${c.n} of your ${plural(kept.wins, 'win')}`,
    }, cardView({ id: c.id }, catalog, { size: 'sm' }), n(c.n)))) : null,
    kept.relics.length ? h('div.kept-grid.is-relics', null, kept.relics.map((r) => h('a.kept', {
      href: relicHref(r.id), title: `${names.relic(r.id)}: in ${r.n} of your ${plural(kept.wins, 'win')}`,
    }, relicView(r.id, catalog, { compact: true }), n(r.n)))) : null,
  ];
}

// The fights that ended runs most (stats.js nemeses): art, name and "k of n", red. Also History's
// "Killed you most". char: the character whose plan the monster page opens on, or ''.
export function hardestRows(list, ctx, char = '') {
  if (!list.length) return null;
  return h('div.hard-rows', null, list.map((f) => {
    const foe = f.kind === 'encounter' ? findFoe(ctx, f.id) : null;
    const name = foe?.name ?? (f.kind === 'event' ? ctx.names.event(f.id) : ctx.names.encounter(f.id));
    const met = Math.max(f.faced, f.kills);
    return h('a.hard-row', {
      href: f.kind === 'event' ? eventHref(f.id) : monsterHref(f.id, { char }),
      title: `Killed you ${f.kills} of the ${plural(met, 'time')} you met it`,
    },
    foe ? foeArt(foe, ctx, 'hard-art') : h('div.hard-art', null, art(src.event(f.id), '', { cls: 'foe-img' })),
    h('span.hard-name', null, name),
    h('b.hard-n', null, `${f.kills} of ${met}`));
  }));
}

function notFound() {
  return {
    nav: 'characters',
    title: 'Character',
    content: detailPage({
      crumb: [{ href: wallHref('characters'), label: 'Characters' }],
      hero: { title: 'No character by that name' },
    }),
  };
}

export function renderCharacter(store, id, params = new URLSearchParams()) {
  if (!CHARACTERS.includes(id)) return notFound();
  const offs = [];
  const own = foeContext(store, id);
  const reviewing = params.has('review');
  // Keep and Drop listen only while the page is open.
  const ctx = { ...own, reviewing, listen: (fn) => offs.push(own.review.onChange(fn)) };
  const { catalog, names, runs } = ctx;
  const name = names.character(id);
  const runsById = new Map(runs.map((r) => [r.id, r]));
  const rec = characterRecord(runs, id);
  const lack = lackCounts(runs, id);
  const byNeed = answersByNeed({ notes: store.notebook?.notes ?? [], guide: ctx.guide, character: id, lack: lack.losses ? lack : null });
  const findCtx = { catalog, names, runs };

  // The switch for review mode, while the standard answers here have drafts left (or it is on).
  const drafts = new Set(byNeed.needs.flatMap((need) => need.answers
    .filter((e) => e.draft && e.from !== 'you')
    .map((e) => answerKeyOf('answer', e, null, ctx, need.key))));
  const left = () => ctx.review.unmarkedWhere((k) => drafts.has(k));
  const toggle = left() || reviewing ? reviewToggle(characterHref(id, { review: !reviewing }), reviewing, left()) : null;
  if (toggle) ctx.listen(() => { toggle.textContent = reviewToggleWords(left()); });

  const main = [
    {
      id: 'needs',
      title: 'Answers by need',
      aside: byNeed.losses ? `What your ${lossWord(byNeed.losses)} lacked, and what fixes it` : 'What fixes each need',
      action: toggle,
      body: byNeed.needs.map((need) => needBlock(need, byNeed.losses, ctx, findCtx)),
    },
    { id: 'route', title: 'Choices & route', body: findRows(byNeed.route.finds, findCtx) },
    {
      id: 'twists',
      body: byNeed.twists.length ? [
        h('p.label', null, 'Fights that test more'),
        h('div.twist-chips', null, byNeed.twists.map((t) => testChip(t.test, { href: testHref(t.test, id) }))),
      ] : null,
    },
  ];

  const played = countable(runs).filter((r) => r.character === id).length;
  const kept = rec.runs ? keptInWins(runs, id, catalog) : null;
  const side = [
    { id: 'kept', title: kept?.wins ? `Kept in your ${plural(kept.wins, 'win')}` : null, body: kept ? keptBody(kept, catalog, names) : null },
    { id: 'hardest', title: 'Hardest fights', body: rec.runs ? hardestRows(hardestFights(runs, id), ctx, id) : null },
    {
      id: 'links',
      body: h('div.char-links', null,
        played ? h('a.go', { href: wallHref('runs', { char: id }) }, `All ${played} ${name} runs →`) : null,
        h('a.go', { href: wallHref('cards', { char: id }) }, `${name} cards →`),
        h('a.go', { href: wallHref('relics', { char: id }) }, `${name} relics →`)),
    },
  ];

  const root = detailPage({
    cls: `.is-character${reviewing ? '.is-reviewing' : ''}`,
    hero: {
      art: art(src.portrait(id), '', { cls: 'char-portrait' }),
      kicker: coinRow(id, names),
      title: name,
      // The rate alone: the strip under it is the runs, and the side counts the wins. The counts
      // are in its tip.
      lede: rec.runs
        ? [withTip(h('b.hero-rate', { tabindex: '0' }, pct(rec.winRate)), () => h('div.tip-body', null, `Won ${rec.wins} of ${rec.runs} runs`)), ' won']
        : 'No runs yet',
      more: rec.runs ? h('div.char-strip', null, strip(rec, runsById)) : null,
    },
    main,
    side,
    // In review mode, your Keep and Drop marks copied as one message for Claude; it shows once
    // you mark one.
    after: reviewing ? reviewBar(ctx.review, { listen: ctx.listen }) : null,
  });

  return {
    nav: 'characters',
    title: name,
    content: root,
    cleanup: () => offs.forEach((off) => off()),
  };
}
