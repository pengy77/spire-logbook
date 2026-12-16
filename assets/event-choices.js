// An event's choices as its guide tells them (data/event-guide.json, with your visits laid on it by
// guideChoices in events.js), for its page (view-event.js). Built like the run page's act columns:
// every option is the same row of slots, and a slot is drawn only when the option has it.
// - its chance to be offered: a pie and its % (none when it always shows)
// - its picture: the game's card or relic
// - its name, with your tick and count when you picked it; a tap opens how those runs went
// - what it costs or gives: HP, max HP, gold, cards it adds to your deck, relics it rolls
// - what it does, in a line
// - when it shows only if, or is greyed out unless, something holds
// - a random result: a bar split by the odds, each part named (a relic's rarity, a hidden trial).
//   A roll several options make (Ranwid's relics) is drawn once, over the steps, not on each.
// - a table for a cost that grows each time
// - the fight it starts
// A step is a head (its name, and how the game draws its options) over its rows. A step of
// branches, each after a different pick or roll, sets them side by side, lined up row by row.
import { art, src } from './art.js';
import { guideOptions } from './events.js';
import { chance, groupHead, mark, pips } from './kit.js';
import { peekName } from './peek.js';
import { cardHref, href, monsterHref, relicHref } from './routes.js';
import { h, icon, plural, richText, signed } from './ui.js';

const pct = (x) => `${Math.round(x * 100)}%`;

const runPips = (runs, names) => pips([...runs].reverse().map((r) => ({
  win: r.win, href: href('run', r.runId, { floor: r.floor }), title: `${names.character(r.character)} · ${r.win ? 'Won' : 'Lost'}`,
})));

// The roll an option makes, as { of, times, roll }, or null.
function rollOf(o, rolls) {
  const spec = typeof o.roll === 'string' ? { of: o.roll, times: 1 } : o.roll;
  return spec && rolls?.[spec.of] ? { times: 1, ...spec, roll: rolls[spec.of] } : null;
}

// What it costs or gives, each a coloured mark: HP, max HP, gold (a range when the game rolls it
// as you arrive), each card it adds, as a link (a curse in the curse colour), and what it rolls
// ("+ 2 Relics").
function gains(o, { names, rolls, catalog }) {
  const parts = [];
  const tone = (n) => (n > 0 ? 'good' : 'bad');
  if (o.hp) parts.push(h(`span.gain.is-${tone(o.hp)}`, null, icon('heart', 13), `${signed(o.hp)} HP`));
  if (o.maxHp) parts.push(h(`span.gain.is-${tone(o.maxHp)}`, null, `${signed(o.maxHp)} Max HP`));
  if (o.gold) {
    // A range is rolled as you arrive: a gain (+41–68) or a cost (−51–99).
    const [lo, hi] = Array.isArray(o.gold) ? o.gold : [o.gold, o.gold];
    const cost = hi < 0;
    const value = lo === hi ? signed(lo) : cost ? `${signed(hi)}–${-lo}` : `+${lo}–${hi}`;
    parts.push(h(`span.gain.is-${cost ? 'bad' : 'gold'}`, null, icon('gold', 13), `${value} gold`));
  }
  const rolled = rollOf(o, rolls);
  if (rolled) parts.push(h('span.gain.is-item', null, icon(rolled.of, 13), `+ ${rolled.times > 1 ? `${rolled.times} ` : ''}${rolled.roll.label}${rolled.times > 1 ? 's' : ''}`));
  const counts = new Map();
  for (const id of o.adds ?? []) counts.set(id, (counts.get(id) ?? 0) + 1);
  for (const [id, n] of counts) {
    const curse = catalog.cards?.[id]?.type === 'Curse';
    parts.push(h(`a.gain.is-${curse ? 'curse' : 'item'}`, { href: cardHref(id), title: 'Added to your deck' }, `+ ${n > 1 ? `${n} ` : ''}${names.card(id)}`));
  }
  return parts.length ? h('span.opt-gains', null, parts) : null;
}

// A random result: a bar split by the odds, and each part named with its %. label: what it is
// ("Each Relic"), when nothing beside it says; the roll's own note (what happens after) is the
// tooltip.
function oddsBar(odds, { label = null, note = null } = {}) {
  return h('div.roll', { title: note },
    label ? h('span.roll-label', null, label) : null,
    h('span.roll-bar', { 'aria-hidden': 'true' }, odds.map((x, i) => h(`i.is-${x.tone ?? `part${i % 3}`}`, { style: `--part:${x.p}` }))),
    h('span.roll-key', null, odds.map((x, i) => h('span', null, h(`i.roll-dot.is-${x.tone ?? `part${i % 3}`}`), x.label, ' ', h('b', null, pct(x.p))))));
}

// An option's own random result: its outcomes, or the roll it makes when no other option makes it
// (its "+ Relic" mark names it).
function rollBar(o, ctx) {
  if (o.outcomes?.length) return oddsBar(o.outcomes, { label: 'At random' });
  const rolled = rollOf(o, ctx.rolls);
  return rolled && !ctx.shared.has(rolled.of) ? oddsBar(rolled.roll.odds, { note: rolled.roll.note }) : null;
}

// A cost that grows each time: the counts across the top, a row per thing it changes.
function growTable(t) {
  return h('table.grow', null,
    h('thead', null, h('tr', null, t.cols.map((c) => h('th', null, c)))),
    h('tbody', null, t.rows.map((row) => h('tr', null, row.map((v, i) => h(i ? 'td' : 'th', null, v))))));
}

// Its name: with your tick and count when you picked it, and a peek (how those runs went; for a
// relic, what it does and the way to its page) when there is something to open.
function optionName(o, name, relic, row, ctx) {
  const n = o.runs?.length ?? 0;
  const desc = relic ? ctx.catalog.relics?.[relic]?.desc : null;
  const opens = n || o.offered || relic;
  return h('b.opt-name', null,
    opens ? peekName(name, row, () => ({
      name,
      body: [
        desc ? h('div.peek-art.is-relic', null, art(src.relic(relic), ''), h('p.peek-desc', null, richText(desc))) : null,
        o.offered ? h('p.peek-line', null, 'Offered to you ', h('b', null, plural(o.offered, 'time'))) : null,
        n ? h('p.peek-line', null, 'Won ', h('b', null, String(o.wins)), ` of ${plural(n, 'run')} you took it`) : null,
        n ? runPips(o.runs, ctx.names) : null,
      ],
      href: relic ? relicHref(relic) : null,
      go: relic ? 'Open the relic →' : null,
    })) : name,
    n ? mark('check', n, `You picked it ${plural(n, 'time')}`, { cls: '.is-mine' }) : null);
}

// One option: the row of slots, each only when it has something.
function optionRow(o, ctx) {
  const relic = o.relic ?? (ctx.offers === 'relic' ? o.id : null);
  const name = o.name ?? (relic ? ctx.names.relic(relic) : o.id);
  const pic = o.card ? art(src.card({ id: o.card }), '', { cls: 'opt-card' })
    : relic ? art(src.relic(relic), '', { cls: 'opt-relic' }) : null;
  const row = h('div.opt');
  row.append(...[
    ctx.chances ? h('span.opt-chance', null, o.chance != null ? chance(o.chance, { title: `The game offers it ${pct(o.chance)} of the time` }) : null) : null,
    ctx.pics ? h('span.opt-pic', null, pic) : null,
    h('div.opt-words', null,
      optionName(o, name, relic, row, ctx),
      gains(o, ctx),
      o.text ? h('span.opt-text', null, richText(o.text)) : null,
      o.only ? h('span.opt-cond', null, icon('lock', 12), o.only) : null,
      o.needs ? h('span.opt-cond', null, icon('lock', 12), o.needs) : null,
      o.chanceNote ? h('span.opt-note', null, o.chanceNote) : null,
      rollBar(o, ctx),
      o.table ? growTable(o.table) : null,
      o.fight ? h('a.go.opt-fight', { href: monsterHref(o.fight) }, `Fight: ${ctx.names.encounter(o.fight)} →`) : null),
  ].filter(Boolean));
  return row;
}

// A list of options. The chance and picture slots are columns only when some option has them, so
// a step where every option always shows has no empty column.
function optionList(options, ctx) {
  const chances = options.some((o) => o.chance != null);
  const pics = options.some((o) => o.card || o.relic || ctx.offers === 'relic');
  return h(`div.opts${chances ? '.has-chance' : ''}${pics ? '.has-pic' : ''}`, null,
    options.map((o) => optionRow(o, { ...ctx, chances, pics })));
}

const drawLine = (text) => (text ? h('p.opt-draw', null, text) : null);

// A step: its head and how the game draws its options, then its rows; a step of branches sets
// them side by side, each under its name (and its chance, for one a roll picks), one grid row per
// option so the columns line up.
function stepBlock(step, ctx) {
  const head = [step.label ? groupHead(step.label) : null, drawLine(step.draw)];
  if (!step.branches) return [...head, optionList(step.options ?? [], ctx)];
  const rows = 1 + Math.max(...step.branches.map((b) => (b.options ?? []).length));
  return [...head, h('div.opt-branches', { style: `--cols:${step.branches.length};--rows:${rows}` }, step.branches.map((b) =>
    h('div.opt-branch', null,
      h('div.branch-head', null,
        h('b.branch-name', null, b.label),
        b.chance != null ? chance(b.chance, { title: `The game picks it ${pct(b.chance)} of the time` }) : null,
        drawLine(b.draw)),
      optionList(b.options ?? [], ctx))))];
}

// The section for detailPage(): the steps, and the guide's closing note. Its aside says when the
// event can come up at all.
export function choicesSection(guided, { catalog, names, rolls }) {
  // A roll more than one option makes is drawn once, over the steps.
  const made = guideOptions(guided).map((e) => rollOf(e.option, rolls)?.of).filter(Boolean);
  const shared = new Set(made.filter((of, i) => made.indexOf(of) !== i));
  const ctx = { catalog, names, rolls, shared, offers: guided.offers ?? null };
  return {
    id: 'choices',
    title: 'Choices',
    aside: guided.when ?? null,
    body: [
      [...shared].map((of) => oddsBar(rolls[of].odds, { label: `Each ${rolls[of].label}`, note: rolls[of].note })),
      h('div.opt-steps', null, guided.steps.flatMap((s) => stepBlock(s, ctx))),
      guided.note ? h('p.opt-foot', null, guided.note) : null,
    ],
  };
}
