// The Discoveries page, #discoveries (rebuild-spec §3.13): what real runs taught, grouped by the
// thing a deck needs that each find answers (Damage, Block, Scaling damage, Scaling block, Draw &
// energy), then the choices on the map. Combos that win runs, traps that quietly end them, and
// lessons, where a run proved a belief wrong.
//
// Each group has its need on the left (its question, how many finds, how many of your losses
// lacked it) and its finds on the right, as rows (find-row.js). A find's title opens the rest of it
// under the row: the belief and what the run showed, the pieces in full, the working, the tips, the
// story, the fights it is a counter for and the runs that held it. One is open at a time; tapping
// it again or Esc closes it, and the address keeps it (--open-<id>), without a history entry.
//
// Pick a character and every need also shows that character's usual answers (the guide's
// standard answers, most dependable first, your own picks starred: you check them on the character
// page or a monster page in review mode), a strip of potions for it, and links to the cards and
// relics that give it. --need-<key> scrolls to its group; a group asked for that way shows its
// potions and links even with no character.
// Groups with finds come first, then the need your losses lacked most (discoveries.js orderGroups).
import { art, src } from './art.js';
import { counterRow, foeContext, testChip, testClass } from './foe-details.js';
import { findKind, findPieces, findRow, mathLine } from './find-row.js';
import { byReliance, countersWithNote } from './foes.js';
import { charPicker, page, pips, seg, segItem } from './kit.js';
import { lackCounts, needOptions } from './needs.js';
import { setOpen } from './peek.js';
import { potionView, thumbs } from './pieces.js';
import { KINDS, ROUTE, learnedIn, mathRows, notesByNeed, orderGroups, runsWith } from './discoveries.js';
import { href, monsterHref, needHref, noteHref, testHref, wallHref } from './routes.js';
import { CHARACTERS } from './stats.js';
import { dateLabel, h, icon, plural } from './ui.js';
import { namer } from './view-shared.js';

const KIND_SEG = { combo: '✦ Combos', trap: '⚠ Traps', lesson: '◆ Lessons' };
const KIND_HEADS = {
  combo: { tips: 'Making it work', story: 'How I found it' },
  trap: { tips: 'Staying clear', story: 'How I found it' },
  lesson: { tips: 'Next time', story: 'What happened' },
};
const ANSWERS_SHOWN = 3;
const POTIONS_SHOWN = 6;

// The finds ever opened on this device, so one not read yet shows the New dot.
const READ_KEY = 'spire-logbook:discoveries-read';
function readNotes() {
  try { return new Set(JSON.parse(localStorage.getItem(READ_KEY)) ?? []); } catch { return new Set(); }
}
function markRead(id) {
  const read = readNotes();
  if (read.has(id)) return;
  read.add(id);
  try { localStorage.setItem(READ_KEY, JSON.stringify([...read])); } catch { /* storage off: it stays New */ }
}

// The address the page last scrolled for, so a re-render of the same address (a live sync)
// doesn't jump to the open find again.
let scrolledFor = null;

// ---- The rest of a find, under its row -------------------------------------------------------

// In a trap the last group is what breaks the rest.
const isBreaker = (note, i) => note.kind === 'trap' && note.pieces.length > 1 && i === note.pieces.length - 1;

// The pieces in full, each group under its label, when the row's picture column leaves some out
// (findPieces: up to four, two per group) or the groups have labels.
function pieceGroups(note, catalog) {
  const groups = (note.pieces ?? []).filter((g) => g.items?.length);
  if (!findPieces(note).left && !groups.some((g) => g.label)) return null;
  return h('div.find-groups', null, groups.map((g, i) => h(`div.find-group${isBreaker(note, i) ? '.is-breaker' : ''}`, null,
    h('p.label', null, g.label ?? (isBreaker(note, i) ? 'Breaks it' : 'Any of these')),
    thumbs(g.items, catalog))));
}

// The bosses and elites this find is a counter for, and the tests it answers, each a link.
function counterLinks(note, ctx) {
  const { foes, tests } = countersWithNote(ctx.guide, note.id);
  if (!foes.length && !tests.length) return null;
  const encounters = ctx.facts?.encounters ?? {};
  const seen = new Set();
  return h('div.find-for', null,
    h('p.label', null, 'Counter for'),
    foes.filter(({ foeId }) => !seen.has(foeId) && seen.add(foeId)).map(({ foeId, character }) => h('a.go', { href: monsterHref(foeId, { char: character }) },
      encounters[foeId]?.monsters?.[0] ? art(src.monster(encounters[foeId].monsters[0]), '', { cls: 'find-for-foe' }) : null,
      `${encounters[foeId]?.name ?? ctx.names.encounter(foeId)} ›`)),
    tests.map(({ test, character }) => testChip(test, { size: 'sm', href: testHref(test, character) })));
}

// The runs whose final deck held it, as pips that open each run. A lesson belongs to its run only.
function heldIn(note, runs) {
  if (note.kind === 'lesson') return null;
  const seen = [...runsWith(note, runs)].sort((a, b) => a.start - b.start);
  if (!seen.length) return h('p.find-held', null, 'Not in a recorded run yet');
  // The pips' colours say how many were won.
  return h('p.find-held', null,
    h('span', null, `In ${plural(seen.length, 'recorded run')}`),
    pips(seen.map((r) => ({ win: r.win, href: href('run', r.id), title: `${r.win ? 'Won' : `Lost, floor ${r.floor}`} · ${dateLabel(r.start)}` }))));
}

function noteMore(note, ctx) {
  const heads = KIND_HEADS[findKind(note)];
  const rows = mathRows(note);
  const from = note.from?.run != null && !ctx.runs.some((r) => learnedIn(note, r));
  return [
    note.thought || note.learned ? h('div.find-shift', null,
      note.thought ? h('div.find-thought', null, h('p.label', null, 'I thought'), h('p', null, note.thought)) : null,
      note.learned ? h('div.find-learned', null, h('p.label', null, 'Turns out'), h('p', null, note.learned)) : null) : null,
    pieceGroups(note, ctx.catalog),
    // The working, every line of it: the row itself only says the number in words.
    rows.length ? h('div.find-working', null, rows.map((row) => h('div.find-working-row', null,
      row.label ? h('p.label', null, row.label) : null, mathLine(note, row.steps)))) : null,
    note.hook ? h('p.find-hook', null, note.hook) : null,
    note.tips?.length ? h('div.find-tips', null, h('p.label', null, heads.tips), h('ul', null, note.tips.map((tip) => h('li', null, tip)))) : null,
    note.story ? h('figure.find-story', null, h('figcaption.label', null, heads.story), h('blockquote', null, note.story)) : null,
    counterLinks(note, ctx),
    heldIn(note, ctx.runs),
    from ? h('p.find-held', null, 'The run it came from is no longer on the site') : null,
  ].filter(Boolean);
}

// ---- A need's group ----------------------------------------------------------------------------

// What the guide and the game offer for a need: the usual answers (with a character), the potions
// that give it, and the walls of cards and relics that do. The group the address asks for (search
// sends a potion there) lists every potion for the need, not the first few.
function offers(group, char, ctx, { asked = false } = {}) {
  const { catalog, names } = ctx;
  const answers = char ? [...(ctx.guide?.answers?.[char]?.[group.key] ?? [])].sort(byReliance).slice(0, ANSWERS_SHOWN) : [];
  const potions = needOptions(catalog, group.key, char).potion.slice(0, asked ? undefined : POTIONS_SHOWN);
  const who = char ? ` for ${names.character(char)}` : '';
  return [
    answers.length ? [
      h('h3.label', null, `Usual ${names.character(char)} answers`),
      h('div.answer-rows', null, answers.map((entry) => counterRow(entry, 'answer', group.key, null, ctx))),
    ] : null,
    potions.length ? [
      h('h3.label', null, 'Potions'),
      h('div.potion-strip', null, potions.map((p) => potionView(p.id, catalog, { compact: true, interactive: true }))),
    ] : null,
    h('p.need-links', null,
      h('a.go', { href: needHref(group.key, char, 'card') }, `All ${group.label} cards${who} →`),
      h('a.go', { href: needHref(group.key, char, 'relic') }, 'Relics →')),
  ];
}

function needGroup(group, { char, asked, lack, rowOf, ctx }) {
  const isNeed = group.key !== ROUTE;
  const lacked = isNeed && lack.losses ? lack.counts[group.key] ?? 0 : null;
  const finds = group.notes.map(rowOf);
  return h(`section.need-group.${isNeed ? testClass(group.key) : 't-route'}`, { id: `need-${group.key}` },
    h('div.need-side', null,
      h('span.test-dot', { class: isNeed ? testClass(group.key) : 't-route' }),
      h('h2.need-title', null, group.label),
      group.question ? h('p.need-q', null, group.question) : null,
      // The finds are right beside it, so only their absence is said. How many losses there were
      // in all would sit on every group, so it is in the tooltip.
      group.notes.length ? null : h('p.need-count', null, 'No finds yet'),
      lacked !== null ? h('p.need-lack', { title: `${lacked} of your ${plural(lack.losses, 'loss', 'losses')} died with a deck short on this` },
        h('b', null, lacked), ` ${lacked === 1 ? 'loss' : 'losses'} lacked it`) : null),
    h('div.need-main', null,
      finds.length ? h('div.finds', null, finds) : null,
      isNeed && (char || asked === group.key) ? offers(group, char, ctx, { asked: asked === group.key }) : null));
}

// ---- The page -----------------------------------------------------------------------------------

export function renderDiscoveries(store, params) {
  const { catalog, index } = store;
  const names = namer(catalog);
  const all = store.notebook?.notes ?? [];
  const char = CHARACTERS.includes(params.get('char')) ? params.get('char') : '';
  const kinds = (params.get('kind') ?? '').split(',').filter((k) => KINDS.includes(k));
  const asked = params.get('need') ?? '';
  const openId = params.get('open') ?? '';

  const inScope = all.filter((n) => !char || !n.character || n.character === char);
  const shown = kinds.length ? inScope.filter((n) => kinds.includes(findKind(n))) : inScope;
  const lack = lackCounts(index.runs, char);
  const groups = orderGroups(notesByNeed(shown, { character: char }), lack);

  // The usual answers read as a plan here (reviewing stays false): a draft is only marked.
  const offs = [];
  const own = foeContext(store, char);
  const ctx = { ...own, listen: (fn) => offs.push(own.review.onChange(fn)) };
  const findCtx = { catalog, names, runs: index.runs };

  // ---- The open find: one at a time, kept in the address.
  let open = null;
  const rows = new Map();
  const setRow = (id, on) => {
    const row = rows.get(id);
    if (!row) return;
    const more = row.querySelector('.find-more');
    if (on && !more.childElementCount) more.append(...noteMore(all.find((n) => n.id === id), ctx));
    more.hidden = !on;
    row.classList.toggle('is-open', on);
    row.querySelector('.find-toggle').setAttribute('aria-expanded', String(on));
    if (on) {
      row.querySelector('.mark-new')?.remove();
      markRead(id);
    }
  };
  const toggle = (id) => {
    if (open) setRow(open, false);
    open = open === id ? null : id;
    if (open) setRow(open, true);
    setOpen(open);
    scrolledFor = location.hash;
  };
  const read = readNotes();
  const rowOf = (note) => {
    const row = findRow(note, findCtx, { onToggle: toggle, unread: !read.has(note.id) });
    rows.set(note.id, row);
    return row;
  };

  // ---- Head: the character, then the kinds, each tapped again to clear.
  const link = (change) => wallHref('discoveries', { char, kind: kinds, ...change });
  const counts = Object.fromEntries(KINDS.map((k) => [k, inScope.filter((n) => findKind(n) === k).length]));
  const kindSeg = seg('Kinds', KINDS.map((k) => segItem({
    href: link({ kind: kinds.includes(k) ? kinds.filter((x) => x !== k) : KINDS.filter((x) => x === k || kinds.includes(x)) }),
    on: kinds.includes(k), empty: !counts[k], cls: `.has-color.is-${k}`, title: `${KIND_SEG[k].slice(2)}: ${counts[k]}`,
  }, KIND_SEG[k], h('span.seg-count', null, counts[k]))), { cls: '.is-kinds' });
  const head = h('header.page-head', null,
    h('h1', null, 'Discoveries'),
    charPicker({ ids: CHARACTERS, current: char, link: (v) => link({ char: v, kind: kinds }), names }),
    kindSeg);

  // ---- Body: the groups with something to show, then one line for the rest.
  const shows = (g) => g.notes.length || g.key === asked || (char && g.key !== ROUTE);
  const showing = groups.filter(shows);
  const rest = groups.filter((g) => !shows(g));
  const body = [
    h('p.page-lede', null, 'What you learned, by what a deck needs.'),
    !all.length ? h('p.empty.is-page', null, 'No finds yet. Tell Claude what you noticed in a run, and it lands here.')
      : !shown.length && !char ? h('p.empty.is-page', null, 'Nothing matches.') : null,
    showing.map((g) => needGroup(g, { char, asked, lack, rowOf, ctx })),
    rest.length && shown.length ? h('p.need-rest', null, kinds.length ? 'None of these for: ' : 'No finds yet for: ', rest.map((g, i) => [
      i ? ' · ' : null,
      g.key === ROUTE ? h('span', null, g.label) : h('a.go', { href: needHref(g.key, '', 'card'), title: `Every ${g.label} card` }, g.label),
    ])) : null,
  ];

  const onKey = (e) => {
    if (e.key === 'Escape' && open) toggle(open);
  };
  return {
    nav: 'discoveries',
    title: 'Discoveries',
    content: page({ head, body }),
    mounted: () => {
      document.addEventListener('keydown', onKey);
      if (openId && rows.has(openId)) {
        open = openId;
        setRow(openId, true);
      }
      // A link to a find or a need lands on it, once per address.
      if (scrolledFor === location.hash) return;
      scrolledFor = location.hash;
      const target = open ? rows.get(open) : asked ? document.getElementById(`need-${asked}`) : null;
      // Below the top bar, which stays on screen.
      const bar = document.querySelector('.topbar')?.offsetHeight ?? 0;
      if (target) window.scrollTo(0, Math.max(0, target.getBoundingClientRect().top + window.scrollY - bar - 16));
    },
    cleanup: () => {
      document.removeEventListener('keydown', onKey);
      offs.forEach((off) => off());
    },
  };
}

// ---- For a run page ---------------------------------------------------------------------------

const LINK_KINDS = {
  combo: { label: 'Wins runs', icon: 'check' },
  trap: { label: 'Ends runs', icon: 'skull' },
  lesson: { label: 'Lesson', icon: 'bulb' },
};

// What was learned in this run and the discoveries its final deck held, each linking to its find.
// A find learned here gets a button that shows its floor on the map instead of a kind: the floor
// is what says it was learned here, so no "Learned here" on every such row.
export function discoveryLinks(notes, { run, onFloor } = {}) {
  return h('ul.disc-links', null, notes.map((note) => {
    const kind = findKind(note);
    const here = run ? learnedIn(note, run) : false;
    const floor = here ? Number(note.from.floor) || null : null;
    const shown = floor && onFloor;
    return h('li.disc-link-row', null,
      h(`a.disc-link.is-${kind}`, { href: noteHref(note.id), title: here ? `Learned in this run · ${LINK_KINDS[kind].label}` : null },
        icon(LINK_KINDS[kind].icon, 15),
        h('span.disc-link-title', null, note.title),
        shown ? null : h('span.disc-link-kind', null, here ? 'Learned here' : LINK_KINDS[kind].label),
      ),
      shown ? h('button.disc-link-floor', { type: 'button', title: 'Learned on this floor: show it on the map', onclick: () => onFloor(floor) }, `Floor ${floor}`) : null,
    );
  }));
}
