// An event's own page, #event-<id> (rebuild-spec §3.10), read top to bottom: the scene (or the
// Ancient's face), where the game puts it and the fight it can start; for an event with a guide
// (data/event-guide.json), how its choices work, with the odds and your picks on them; what it did
// to you on average and who met it; what you chose there, each choice with what it did (how those
// runs went in its peek), for an event with no guide; for an Ancient, the relics it offered; and
// any find you learned there. The side
// lists the newest visits, and the rest on a tap. Events live in the run files, not the index, so the page paints from the game data
// at once and fills in your numbers once the files are read. The counting is in events.js.
import { art, src } from './art.js';
import { choicesSection } from './event-choices.js';
import { allVisits, choicePath, eventDetail, guideChoices, guidePath } from './events.js';
import { findRows } from './find-row.js';
import { charIcon, detailPage, firstFew, nodeArt, pips, stats } from './kit.js';
import { peekName, returnHref } from './peek.js';
import { href, monsterHref, relicHref } from './routes.js';
import { readRuns } from './run-files.js';
import { countable } from './stats.js';
import { dateLabel, h, icon, plural, richText, signed } from './ui.js';
import { namer } from './view-shared.js';

// The game's map icons: a "?" event, an Ancient (Neow stands for them all).
const EVENT_NODE = { event: 'event', ancient: 'neow' };
const pct = (x) => `${Math.round(x * 100)}%`;
const VISITS_SHOWN = 8;

// What a visit or a choice did, signed and coloured: HP, max HP, gold. Zero changes are left out.
function gains({ hp, maxHp, gold }, { avg = false } = {}) {
  const parts = [];
  const add = (value, unit, tone, glyph = null) => {
    const n = Math.round(value ?? 0);
    if (n) parts.push(h(`span.gain.is-${tone ?? (n > 0 ? 'good' : 'bad')}`, null, glyph, `${signed(n)} ${unit}`));
  };
  add(hp, 'HP', null, icon('heart', 13));
  add(maxHp, 'max HP');
  add(gold, 'gold', 'gold', icon('gold', 13));
  return parts.length ? h('span.gains', { title: avg ? 'On average' : null }, parts) : null;
}

const runPips = (runs, names) => pips([...runs].reverse().map((r) => ({
  win: r.win, href: href('run', r.runId, { floor: r.floor }), title: `${names.character(r.character)} · ${r.win ? 'Won' : 'Lost'}`,
})));

// Its numbers: visits, then what it did on average, then who met it.
function numbers(e, names) {
  const signedStat = (value, label) => {
    const n = Math.round(value ?? 0);
    return { value: signed(n), label, tone: n > 0 ? 'good' : n < 0 ? 'bad' : '', title: `${label} on average, per visit` };
  };
  return [
    stats([
      { value: String(e.n), label: e.n === 1 ? 'Visit' : 'Visits' },
      signedStat(e.avgHp, 'Avg HP'),
      Math.round(e.avgMaxHp ?? 0) ? signedStat(e.avgMaxHp, 'Avg max HP') : null,
      signedStat(e.avgGold, 'Avg gold'),
    ]),
    h('p.char-counts', null, e.characters.map((c) => h('span.char-count', null,
      charIcon(c.character, null, { size: 'sm' }), names.character(c.character), ' ', h('b', null, c.n)))),
  ];
}

// What you chose: each choice as a glance, its words, a bar for how often and what it did on
// average; a tap opens its peek with how often in numbers and how those runs went.
function choiceRows(e) {
  return h('div.choice-rows', null, e.choices.map((c) => {
    const row = h('div.choice-row');
    row.append(
      h('b.choice-text', null, peekName(c.text, row, () => ({
        name: c.text,
        body: [
          h('p.peek-line', null, 'Chosen ', h('b', null, String(c.n)), ` of ${plural(e.n, 'visit')}`),
          c.runs.length ? h('p.peek-line', null, 'Won ', h('b', null, String(c.wins)), ` of ${plural(c.runs.length, 'run')}`) : null,
          c.runs.length ? runPips(c.runs, e.names) : null,
        ],
      }))),
      h('span.choice-bar', { 'aria-hidden': 'true' }, h('i', { style: `--w:${pct(c.n / e.n)}` })),
      gains({ hp: c.avgHp, maxHp: c.avgMaxHp, gold: c.avgGold }, { avg: true }) ?? h('span.gains', null, 'No change'));
    return row;
  }));
}

// What an Ancient offered: each relic as a glance, its picture, its name and how the runs you took
// it in went, as pips; a tap opens its peek with what it does, how often you took it and the way to
// its page.
function offerRows(e, catalog, names) {
  return h('div.offer-rows', null, e.relics.map((r) => {
    const row = h(`div.offer-row${r.took ? '.is-took' : ''}`);
    const desc = catalog.relics?.[r.id]?.desc;
    row.append(
      art(src.relic(r.id), '', { cls: 'offer-art' }),
      h('span.offer-name', null, peekName(names.relic(r.id), row, () => ({
        name: names.relic(r.id),
        body: [
          desc ? h('div.peek-art.is-relic', null, art(src.relic(r.id), ''), h('p.peek-desc', null, richText(desc))) : null,
          h('p.peek-line', null, 'Took it ', h('b', null, String(r.took)), ` of ${plural(r.offered, 'time')} offered`),
          r.runs.length ? h('p.peek-line', null, 'Won ', h('b', null, String(r.wins)), ` of ${plural(r.runs.length, 'run')} with it`) : null,
        ],
        href: relicHref(r.id),
      }))),
      r.runs.length ? runPips(r.runs, names) : null);
    return row;
  }));
}

// Every visit, newest first: when, who, what you chose and what it did, and that floor of the run.
// The newest few, then the rest on a tap. With a guide, the picks read in its words.
function visitRows(e, names, guide = null) {
  // An event always met on the same floor (Neow, on floor 1) doesn't say the floor on every row.
  const oneFloor = new Set(e.visits.map((v) => v.floor)).size === 1;
  return firstFew(h('div.recent-rows'), e.visits.map((v) => {
    const picked = (v.raw?.ancient ?? []).filter((r) => r.picked).map((r) => names.relic(r.id));
    const named = guide ? guidePath(guide, v.raw) : [];
    const path = (named.length ? named : choicePath(v.choices)).map((c) => (c.n > 1 ? `${c.text} ×${c.n}` : c.text)).join(' › ');
    const did = [v.ancient ? null : signedWords(v)].filter(Boolean);
    return h('div.recent-row', null,
      h('span.recent-when', null, dateLabel(v.start)),
      charIcon(v.character, names.character(v.character), { size: 'sm' }),
      h('span.recent-what', null, h('b', null, (v.ancient ? picked.join(', ') : path) || 'No choice'),
        did.length ? ` · ${did.join(' · ')}` : null,
        v.fight ? ` · fought ${names.encounter(v.fight)}` : null),
      h('a.go', { href: href('run', v.runId, { floor: v.floor }), title: `Floor ${v.floor} of that run` }, oneFloor ? '›' : `F${v.floor} ›`));
  }), VISITS_SHOWN);
}

// A visit's changes as words: "+12 HP · −30 gold".
function signedWords(v) {
  return [[v.hp, 'HP'], [v.maxHp, 'max HP'], [v.gold, 'gold']].filter(([n]) => Math.round(n ?? 0)).map(([n, unit]) => `${signed(Math.round(n))} ${unit}`).join(' · ') || null;
}

export function renderEvent(store, id) {
  const { catalog, index } = store;
  const names = namer(catalog);
  const facts = store.foeFacts ?? { encounters: {} };
  const first = eventDetail(id, [], { facts, catalog });
  const guide = store.eventGuide?.events?.[id] ?? null;
  const back = { href: returnHref('events', first ? id : null), label: 'Events' };
  if (!first) {
    return {
      nav: 'events',
      title: 'Event',
      content: detailPage({ crumb: [back], hero: { title: 'No event by that name', lede: 'It may have been renamed in a game update.' } }),
    };
  }

  // The page as it stands, for detailPage(): loading, never met, or met with your numbers.
  function layout(e, { loading = false } = {}) {
    const place = e.place;
    const where = place.act
      ? (place.zones.length === 1 ? `Act ${place.act} · ${names.act(place.zones[0])}` : `Act ${place.act}`)
      : 'Any act';
    const fightName = e.fight ? (facts.encounters?.[e.fight]?.name ?? names.encounter(e.fight)) : null;
    const kind = e.ancient ? 'ancient' : 'event';
    const learned = new Set(e.visits.map((v) => `${v.runId}|${v.floor}`));
    const finds = (store.notebook?.notes ?? []).filter((n) => n.from && learned.has(`${n.from.run}|${Number(n.from.floor)}`));
    // The guide is the game's, so it shows at once; your picks join it once the runs are read.
    const guided = guideChoices(guide, e.visits);
    const choices = guided ? choicesSection(guided, { catalog, names, rolls: store.eventGuide?.rolls }) : null;
    const main = loading ? [choices, { id: 'numbers', body: h('p.odds-note', null, 'Reading your runs…') }]
      : !e.met ? [choices, { id: 'numbers', body: h('p.big-line', null, h('span', null, 'Never met')) }]
        : [
          choices,
          { id: 'numbers', body: numbers(e, names) },
          { id: 'chose', title: 'What you chose', body: e.choices.length && !e.ancient && !guided ? choiceRows({ ...e, names }) : null },
          { id: 'offered', title: 'What it offered', body: e.relics.length && !guided ? offerRows(e, catalog, names) : null },
          { id: 'finds', title: 'In your finds', body: findRows(finds, { catalog, names, runs: index.runs }, { compact: true }) },
        ];
    return {
      crumb: [back],
      hero: {
        art: art(src.event(id), '', { cls: e.ancient ? 'hero-ancient' : 'hero-scene', fallback: () => nodeArt(EVENT_NODE[kind], null, { size: 'lg' }) }),
        kicker: [nodeArt(EVENT_NODE[kind], null, { size: 'sm' }), `${e.ancient ? 'Ancient' : 'Event'} · ${where}`],
        title: names.event(id),
        lede: fightName ? h('a.go', { href: monsterHref(e.fight) }, `Can start a fight: ${fightName} →`) : null,
      },
      main,
      side: e.met && !loading ? [{ title: 'Every visit', body: visitRows(e, names, guide) }] : [],
    };
  }

  let root = detailPage(layout(first, { loading: true }));
  let alive = true;
  async function load() {
    const { runs: files, failed } = await readRuns(store, countable(index.runs).map((r) => r.id));
    if (!alive) return;
    if (failed.length) console.warn(`Could not read ${plural(failed.length, 'run')}; the event counts are short.`);
    const next = detailPage(layout(eventDetail(id, allVisits(files.filter(Boolean)), { facts, catalog })));
    root.replaceWith(next);
    root = next;
  }

  return {
    nav: 'events',
    title: names.event(id),
    content: root,
    mounted: () => { load().catch((err) => console.error(err)); },
    cleanup: () => { alive = false; },
  };
}

