// A discovery as a row (rebuild-spec §2.10), the one look a find has wherever it is listed: on
// Discoveries and on a card's, relic's, event's, monster's or character's page.
// The full row has its pieces as thumbnails on the left, joined the way the find joins them, and on
// the right its kind, whose it is and where it was learned, its title and its one line. The line
// carries the key number in words, so the working that ends in it (mathLine) is only in the open
// find, never on the row as well.
// The compact row, for side columns, is the words only. Outside Discoveries a row's title links to
// the find there (#discoveries--open-<id>); on Discoveries the title is a button that opens the
// rest of the find under the row (view-discoveries.js fills div.find-more).
import { art, src } from './art.js';
import { findPieces } from './discoveries.js';
import { charIcon } from './kit.js';
import { thumbs } from './pieces.js';
import { href, noteHref } from './routes.js';
import { dateLabel, h } from './ui.js';

export const KIND_WORDS = { combo: '✦ Combo', trap: '⚠ Trap', lesson: '◆ Lesson' };
export const findKind = (note) => (KIND_WORDS[note.kind] ? note.kind : 'combo');

// The pieces the row's picture column shows, at most four, and the signs between them, are
// findPieces() in discoveries.js.
export { findPieces } from './discoveries.js';

// "2026-12-08" read as a local date, so it never shifts a day across time zones.
function addedDate(added) {
  const [y, m, d] = String(added ?? '').split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return Number.isNaN(date.getTime()) ? null : dateLabel(date.getTime() / 1000);
}

// Where it was learned, "Dec 3 · floor 23", linking to that floor; else when it was written down.
function when(note, runs) {
  const run = note.from?.run != null ? runs.find((r) => String(r.id) === String(note.from.run)) : null;
  const floor = Number(note.from?.floor) || null;
  if (run) {
    return h('a.find-when', { href: href('run', run.id, { floor }), title: 'Open the run where you learned it' },
      [dateLabel(run.start), floor ? `floor ${floor}` : null].filter(Boolean).join(' · '));
  }
  const added = addedDate(note.added);
  return added ? h('span.find-when', null, `Noted ${added}`) : null;
}

// A line of the working, its result coloured (a trap's is bad); each step's name in the tooltip.
export function mathLine(note, steps) {
  if (!steps?.length) return null;
  const tone = note.kind === 'trap' ? 'is-bad' : 'is-good';
  const sign = (s) => (s.result ? '=' : s.vs ? 'vs' : s.op ?? null);
  return h('p.find-math', { title: steps.map((s) => `${s.value} ${s.label}`).join(', ') }, steps.map((s, i) => [
    i && sign(s) ? ` ${sign(s)} ` : i ? ' · ' : null,
    s.result || s.vs ? h(`b.${tone}`, null, s.value) : s.value,
  ]));
}

// ctx: { catalog, names, runs }. compact: words only, for a side column. On Discoveries:
// onToggle(id) makes the title a button that opens an empty div.find-more under the row, and
// unread marks a find not opened yet on this device with the New dot.
export function findRow(note, ctx, { compact = false, onToggle = null, unread = false } = {}) {
  const kind = findKind(note);
  const tag = h('p.find-tag', null,
    h('span.find-kind', null, KIND_WORDS[kind]),
    unread ? h('span.mark-new', { title: 'New: not opened yet', 'aria-label': 'New' }) : null,
    note.character ? charIcon(note.character, ctx.names.character(note.character), { size: 'sm' }) : null,
    when(note, ctx.runs ?? []));
  const title = onToggle
    ? h('button.find-toggle', { type: 'button', 'aria-expanded': 'false', 'aria-controls': `find-more-${note.id}`, onclick: () => onToggle(note.id) }, note.title)
    : h('a', { href: noteHref(note.id) }, note.title);
  const words = h('div.find-words', null,
    tag,
    h('h3.find-title', null, title),
    note.subtitle ? h('p.find-sub', null, note.subtitle) : null);
  if (compact) return h('article.find.is-compact', { 'data-kind': kind }, words);
  const { items, signs, left } = findPieces(note);
  const picture = items.length ? thumbs(items, ctx.catalog, { op: (i) => signs[i] })
    : note.monster ? art(src.monster(note.monster), '', { cls: 'find-foe' }) : null;
  const more = left ? `${left} more ${left === 1 ? 'piece' : 'pieces'}: open the find to see ${left === 1 ? 'it' : 'them'}` : null;
  return h('article.find', { id: `find-${note.id}`, 'data-kind': kind, 'data-id': note.id },
    h('div.find-art', { title: more }, picture), words,
    onToggle ? h('div.find-more', { id: `find-more-${note.id}`, hidden: true }) : null);
}

// A list of finds, or null when there are none.
export function findRows(notes, ctx, options = {}) {
  return notes.length ? h('div.finds', null, notes.map((note) => findRow(note, ctx, options))) : null;
}
