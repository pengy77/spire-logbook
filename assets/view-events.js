// The Events wall, #events: every event and Ancient in the game, by the act the game puts it in,
// met ones with your numbers and the rest dimmed. The rail narrows by act, kind, what it did to
// you on average and whether you met it; the character picks whose visits count and hides
// nothing. The wall paints at once from the game data, and the numbers fill in once the run
// files are read (events live in them, not in the index). Tapping one opens its peek: the scene,
// what it did on average, what you usually chose, what an Ancient offered, and the fight it can
// start. The frame is view-wall.js, the filters facets.js; the markup is rebuild-spec §3.6.
import { art, src } from './art.js';
import { EVENT_SORTS, allVisits, eventEntries, eventMatches, eventPlace, sortEvents } from './events.js';
import { eventFacets } from './facets.js';
import { charIcon, nodeArt, tile } from './kit.js';
import { CHARACTERS } from './order.js';
import { thumbs } from './pieces.js';
import { eventHref, monsterHref } from './routes.js';
import { readRuns } from './run-files.js';
import { countable } from './stats.js';
import { h, icon, plural, signed } from './ui.js';
import { groupedWall, wallView, youSwatch } from './view-wall.js';
import { namer } from './view-shared.js';

// The game's map icons: a "?" event, an Ancient (the map shows its face; Neow stands for them
// all), and a "?" that turned into a fight.
const EVENT_NODE = { event: 'event', ancient: 'neow', fight: 'unknown_monster' };

// The scene, or an Ancient's face, or the event's map icon when there is no art.
export function eventArt(id, ancient, cls) {
  return h(`span.${cls}`, null, art(src.event(id), '', {
    cls: 'ev-img',
    fallback: () => h('span.ev-noart', null, icon(ancient ? 'ancient' : 'event', 30)),
  }));
}

function eventIco(key, value) {
  if (key === 'char') return charIcon(value, null, { size: 'sm' });
  if (key === 'kind') return nodeArt(EVENT_NODE[value] ?? 'event', null, { size: 'sm' });
  if (key === 'you') return youSwatch(value === 'met' ? 'took' : value);
  return null;
}

// What it did on average, signed and coloured: HP, max HP, gold. Zero changes are left out.
function gains(e) {
  const parts = [];
  const add = (value, unit, tone, glyph = null) => {
    const n = Math.round(value ?? 0);
    if (n) parts.push(h(`span.gain.is-${tone ?? (n > 0 ? 'good' : 'bad')}`, null, glyph, `${signed(n)} ${unit}`));
  };
  add(e.avgHp, 'HP', null, icon('heart', 13));
  add(e.avgMaxHp, 'max HP');
  add(e.avgGold, 'gold', 'gold', icon('gold', 13));
  return parts.length ? h('div.peek-gains', { title: 'On average, per visit' }, parts) : null;
}

export function renderEvents(store, params) {
  const { index, catalog } = store;
  const names = namer(catalog);
  const facts = store.foeFacts ?? { encounters: {} };
  const nameOf = (id) => names.event(id);
  const char = CHARACTERS.includes(params.get('char')) ? params.get('char') : '';
  const runs = char ? index.runs.filter((r) => r.character === char) : index.runs;
  const placeOf = (e) => eventPlace(e, facts);

  function eventTile(e, onclick) {
    return tile({
      id: e.id, onclick, href: eventHref(e.id), expanded: false,
      cls: `${e.ancient ? '.is-ancient' : ''}${e.n ? '' : '.is-dim'}`,
      label: nameOf(e.id),
      picture: eventArt(e.id, e.ancient, 'ev-art'),
      name: nameOf(e.id),
      num: { n: e.n, title: `Met ${plural(e.n, 'time')}` },
    });
  }

  function eventPeek(e) {
    const place = placeOf(e);
    const where = place.zones.length === 1 ? names.act(place.zones[0]) : null;
    const kind = e.ancient ? 'Ancient' : 'event';
    const fightName = e.fight ? (facts.encounters?.[e.fight]?.name ?? names.encounter(e.fight)) : null;
    const top = e.choices[0];
    // An Ancient: the relics it offered you most, with how often.
    const offered = [...e.relics].sort((a, b) => b.offered - a.offered || b.took - a.took).slice(0, 3);
    // A scene runs across the top of the peek; an Ancient's face, or the map icon, sits in it.
    const picture = (cls) => h(`div.peek-art${cls}`, null, art(src.event(e.id), '', {
      cls: 'ev-img',
      fallback: () => nodeArt(EVENT_NODE[e.kind] ?? 'event', null, { size: 'lg' }),
    }));
    return {
      banner: e.ancient ? null : picture('.is-scene'),
      name: nameOf(e.id),
      kicker: [place.act ? `Act ${place.act} ${kind}` : `${e.ancient ? 'Ancient' : 'Event'} of any act`, where].filter(Boolean).join(' · '),
      body: [
        e.ancient ? picture('') : null,
        h('p.peek-line', null, e.n ? h('b', null, `Met ${e.n === 1 ? 'once' : e.n === 2 ? 'twice' : `${e.n} times`}`) : 'Never met',
          e.n && char ? ` as ${names.character(char)}` : null),
        e.n && !e.ancient ? gains(e) : null,
        top && !e.ancient ? h('p.peek-line', null, 'Usually: ', h('b', null, top.text), ` (${top.n} of ${e.n})`) : null,
        offered.length ? h('div.peek-tags', null, h('span.peek-label', null, 'Offered most'),
          offered.map((r) => h('span.peek-offer', { title: `${names.relic(r.id)}: offered ${plural(r.offered, 'time')}, taken ${r.took}` },
            thumbs([{ relic: r.id }], catalog), h('b', null, `×${r.offered}`)))) : null,
        fightName ? h('a.go.peek-fight', { href: monsterHref(e.fight, { char }) },
          nodeArt('unknown_monster', null, { size: 'sm' }), `Can start a fight: ${fightName}`, icon('arrow', 12)) : null,
      ],
      href: eventHref(e.id),
    };
  }

  // The game's order: Act 1, 2 and 3, then the events of any act.
  const level = {
    key: (e) => placeOf(e).act ?? 'any',
    head: (act) => ({ label: act === 'any' ? 'Any act' : `Act ${act}` }),
  };
  const climb = { ...EVENT_SORTS[0], label: 'Climb order' };

  // The runs' events, read once per character asked for.
  async function load() {
    const { runs: files, failed } = await readRuns(store, countable(runs).map((r) => r.id));
    if (failed.length) console.warn(`Could not read ${plural(failed.length, 'run')}; the event counts are short.`);
    return eventEntries(allVisits(files.filter(Boolean)), { facts, catalog });
  }

  return wallView(store, params, 'events', {
    title: 'Events',
    noun: (n) => (n === 1 ? 'event' : 'events'),
    searchLabel: 'Find an event',
    facets: eventFacets(facts, catalog),
    entries: eventEntries([], { facts, catalog }),
    load,
    matches: (e, q) => eventMatches(e, q, nameOf),
    sorts: () => [climb, ...EVENT_SORTS.slice(1)],
    order: (list, sortKey) => sortEvents(list, sortKey, { nameOf, facts }),
    layout: (list, { sortKey, tileOf }) => groupedWall(list, { size: 'event', level: sortKey === climb.key ? level : null, tileOf }),
    tile: eventTile,
    peek: eventPeek,
    ico: eventIco,
    empty: 'No events yet: the game data and your runs are both empty.',
  });
}
