// The Events tab: every event and Ancient you met, what you chose there and what it cost or
// gave you. Pure functions over the run files, where each event floor records your choices and
// what changed. The page is in view-events.js.
import { CHARACTERS, GAME_ORDER, ZONE_ACT, eventOrder, sortWall } from './order.js';
import { countable } from './stats.js';

export const EVENT_KINDS = [
  { key: 'event', label: 'Events', one: 'Event' },
  { key: 'ancient', label: 'Ancients', one: 'Ancient' },
  { key: 'fight', label: 'With a fight', one: 'Fight' },
];

const FIGHT_ROOMS = ['monster', 'elite', 'boss'];
const mean = (list) => (list.length ? list.reduce((s, x) => s + x, 0) / list.length : null);

// "Linger, Linger, Linger" reads "Linger ×3".
export function choicePath(choices) {
  const out = [];
  for (const text of choices) {
    if (out.at(-1)?.text === text) out.at(-1).n += 1;
    else out.push({ text, n: 1 });
  }
  return out;
}

// One visit per event floor of a run file (data/runs/<id>.json). The floor's act index names its
// zone through run.acts.
export function eventVisits(run) {
  const out = [];
  for (const floor of run.floors ?? []) {
    const room = (floor.rooms ?? []).find((r) => r.kind === 'event');
    if (!room) continue;
    const fight = (floor.rooms ?? []).find((r) => FIGHT_ROOMS.includes(r.kind));
    const hasHp = Number.isFinite(floor.hp) && Number.isFinite(floor.hpBefore);
    out.push({
      id: room.id,
      runId: run.id,
      character: run.character,
      start: run.start,
      win: run.win,
      floor: floor.n,
      zone: run.acts?.[floor.act] ?? null,
      ancient: floor.type === 'ancient',
      fight: fight?.id ?? null,
      choices: (floor.eventChoices ?? []).map((c) => c.text).filter(Boolean),
      hp: hasHp ? floor.hp - floor.hpBefore : (floor.healed ?? 0) - (floor.dmg ?? 0),
      maxHp: (floor.maxHpGained ?? 0) - (floor.maxHpLost ?? 0),
      gold: (floor.goldGained ?? 0) - (floor.goldSpent ?? 0) - (floor.goldLost ?? 0),
      raw: floor,
    });
  }
  return out;
}

// Every visit across the runs that count (custom runs don't), newest first.
export function allVisits(runFiles) {
  return countable(runFiles).flatMap(eventVisits).sort((a, b) => b.start - a.start || b.floor - a.floor);
}

// One entry per event: its visits, the choices you made (counted once per visit) with what
// each did on average, and for Ancients the relics offered and taken.
export function collectEvents(visits) {
  const byId = new Map();
  for (const v of visits) {
    if (!byId.has(v.id)) byId.set(v.id, []);
    byId.get(v.id).push(v);
  }
  return [...byId].map(([id, list]) => {
    const choices = new Map();
    for (const v of list) {
      for (const text of new Set(v.choices)) {
        if (!choices.has(text)) choices.set(text, []);
        choices.get(text).push(v);
      }
    }
    const relics = new Map();
    for (const v of list) {
      for (const r of v.raw?.ancient ?? []) {
        if (!relics.has(r.id)) relics.set(r.id, { id: r.id, offered: 0, took: 0 });
        relics.get(r.id).offered += 1;
        if (r.picked) relics.get(r.id).took += 1;
      }
    }
    const ancient = list.some((v) => v.ancient);
    return {
      id,
      visits: list,
      n: list.length,
      kind: ancient ? 'ancient' : 'event',
      ancient,
      fight: list.find((v) => v.fight)?.fight ?? null,
      zones: [...new Set(list.map((v) => v.zone).filter(Boolean))],
      avgHp: mean(list.map((v) => v.hp)),
      avgGold: mean(list.map((v) => v.gold)),
      avgMaxHp: mean(list.map((v) => v.maxHp)),
      last: Math.max(...list.map((v) => v.start)),
      choices: [...choices].map(([text, vs]) => ({
        text, n: vs.length, avgHp: mean(vs.map((v) => v.hp)), avgGold: mean(vs.map((v) => v.gold)), avgMaxHp: mean(vs.map((v) => v.maxHp)),
      })).sort((a, b) => b.n - a.n || a.text.localeCompare(b.text)),
      relics: [...relics.values()].sort((a, b) => b.took - a.took || b.offered - a.offered),
    };
  });
}

// The fight an event can start, from the fight facts (an encounter names the event it comes from).
export const eventFight = (id, facts = null) => Object.entries(facts?.encounters ?? {}).find(([, e]) => e.event === id)?.[0] ?? null;

// An event none of your runs met: no visits and no numbers, its kind and fight from the facts.
export function unmetEvent(id, facts = null) {
  const ancient = Boolean(facts?.events?.[id]?.ancient);
  return {
    id, visits: [], n: 0, kind: ancient ? 'ancient' : 'event', ancient, fight: eventFight(id, facts), zones: [],
    avgHp: null, avgGold: null, avgMaxHp: null, last: null, choices: [], relics: [],
  };
}

// Every event in the game, like the Cards wall: the ones you met with your numbers
// (collectEvents), then each one the facts or the catalog know that you haven't, with none.
export function eventEntries(visits, { facts = null, catalog = null } = {}) {
  const met = collectEvents(visits);
  const ids = new Set(met.map((e) => e.id));
  const known = [...new Set([...Object.keys(facts?.events ?? {}), ...Object.keys(catalog?.events ?? {})])];
  return [...met, ...known.filter((id) => !ids.has(id)).map((id) => unmetEvent(id, facts))];
}

// One event's page: its entry (collectEvents, or unmetEvent), where the game puts it (eventPlace),
// who met it, and for each choice and each Ancient relic you took, the runs it happened in, so a
// page can show how they went: runs [{ runId, character, win, floor }] and wins. null for an id
// that neither your runs, the facts nor the catalog know.
export function eventDetail(id, visits, { facts = null, catalog = null } = {}) {
  const mine = visits.filter((v) => v.id === id);
  if (!mine.length && !facts?.events?.[id] && !catalog?.events?.[id]) return null;
  const entry = collectEvents(mine)[0] ?? unmetEvent(id, facts);
  const pick = (list) => {
    const runs = list.map((v) => ({ runId: v.runId, character: v.character, win: v.win, floor: v.floor }));
    return { runs, wins: runs.filter((r) => r.win).length };
  };
  return {
    ...entry,
    met: mine.length > 0,
    place: eventPlace(entry, facts),
    characters: CHARACTERS.map((character) => ({ character, n: mine.filter((v) => v.character === character).length })).filter((c) => c.n),
    choices: entry.choices.map((c) => ({ ...c, ...pick(mine.filter((v) => v.choices.includes(c.text))) })),
    relics: entry.relics.map((r) => ({ ...r, ...pick(mine.filter((v) => (v.raw?.ancient ?? []).some((x) => x.id === r.id && x.picked))) })),
  };
}

// What a visit picked, by the game's ids: each choice's key names its page and option
// ("TINKER_TIME.pages.CHOOSE_RIDER.options.SAPPING.title"), and those stay put when a button's
// words change between versions (Tinker Time's "Power" became "Gadget"). An Ancient's floor lists
// the relics it offered instead: the one you took is a pick with no page.
export function choiceIds(floor) {
  const keyed = (floor?.eventChoices ?? [])
    .map((c) => String(c.key ?? '').match(/\.pages\.([A-Z0-9_]+)\.options\.([A-Z0-9_]+)\./))
    .filter(Boolean)
    .map(([, page, option]) => ({ page, option }));
  const taken = (floor?.ancient ?? []).filter((r) => r.picked).map((r) => ({ page: null, option: r.id }));
  return [...keyed, ...taken];
}

// An event guide's steps, flat: each option with the page it sits on and the step (or branch of
// one) it is in. A step with branches lays them side by side; each branch is a step of its own.
export function guideOptions(guide) {
  const out = [];
  for (const step of guide?.steps ?? []) {
    for (const part of step.branches ?? [step]) {
      for (const o of part.options ?? []) out.push({ option: o, page: part.page ?? step.page ?? null, part });
    }
  }
  return out;
}

// Whether a pick ({ page, option }) is this option: the same id, on its page, on any page for a
// loop ('*'), with no page for an Ancient's relic, or one of the extra keys it counts.
function isPick(pick, { option, page }) {
  if ((option.keys ?? []).includes(`${pick.page}.${pick.option}`)) return true;
  return pick.option === option.id && (page === '*' || page === null || pick.page === null || pick.page === page);
}

// An event's guide (data/event-guide.json) with your visits laid on it: each option with the runs
// you picked it in, as eventDetail's choices have them ({ runs, wins }), and for an Ancient how
// often it offered you that relic (offered). A pick counts once per visit, however many times
// you made it there (Linger, Linger, Linger). null for an event with no guide.
export function guideChoices(guide, visits) {
  if (!guide?.steps?.length) return null;
  const marks = new Map(guideOptions(guide).map((entry) => [entry.option, { runs: [], offered: 0 }]));
  for (const v of visits) {
    const picks = choiceIds(v.raw);
    const offered = new Set((v.raw?.ancient ?? []).map((r) => r.id));
    for (const entry of guideOptions(guide)) {
      const mark = marks.get(entry.option);
      if (offered.has(entry.option.id)) mark.offered += 1;
      if (picks.some((p) => isPick(p, entry))) mark.runs.push({ runId: v.runId, character: v.character, win: v.win, floor: v.floor });
    }
  }
  const lay = (o) => {
    const { runs, offered } = marks.get(o);
    return { ...o, runs, wins: runs.filter((r) => r.win).length, offered };
  };
  const layPart = (part) => ({ ...part, options: (part.options ?? []).map(lay) });
  return { ...guide, steps: guide.steps.map((s) => (s.branches ? { ...s, branches: s.branches.map(layPart) } : layPart(s))) };
}

// A visit's picks as the guide names them, in order ("Immerse › Linger ×3 › Exit Baths"), leaving
// out what the guide doesn't cover (Tinker Time's lone "Accept"). A branch a roll picked names
// itself first, since its options share names with the others' ("Accept › Noble › Guilty"). []
// when it covers none.
export function guidePath(guide, floor) {
  const all = guideOptions(guide);
  const names = choiceIds(floor).flatMap((p) => {
    const entry = all.find((e) => isPick(p, e));
    if (!entry?.option.name) return [];
    return entry.part.chance != null && entry.part.label ? [entry.part.label, entry.option.name] : [entry.option.name];
  });
  return choicePath(names);
}

// The Events wall's search: the event's name or any choice you made there (the rail's filters
// are eventFacets in facets.js).
export function eventMatches(entry, query, nameOf = (id) => id) {
  const q = query.trim().toLowerCase();
  return !q || nameOf(entry.id).toLowerCase().includes(q) || entry.choices.some((c) => c.text.toLowerCase().includes(q));
}

// Where an event sits in the climb: the act the game gives it (foe-facts.json), as { act, zones,
// ancient }. act null is an event of any act; zones lists both of Act 1's variants for an event
// of either. An event the facts don't know goes where you met it, if that was always one act.
export function eventPlace(entry, facts = null) {
  const known = facts?.events?.[entry.id];
  if (known) return { act: known.act ?? null, zones: known.zones ?? [], ancient: Boolean(entry.ancient || known.ancient) };
  const acts = [...new Set(entry.zones.map((z) => ZONE_ACT[z]).filter(Boolean))];
  return acts.length === 1 ? { act: acts[0], zones: entry.zones, ancient: entry.ancient } : { act: null, zones: [], ancient: entry.ancient };
}

// The game's order first, the default: Act 1 to 3, each act's Ancient before its events, then
// the events of any act. The rest rank by your numbers, ties in the game's order.
export const EVENT_SORTS = [
  GAME_ORDER,
  { key: 'n', label: 'Most seen', by: (e) => e.n },
  { key: 'last', label: 'Seen lately', by: (e) => e.last },
  { key: 'hp', label: 'Cost you most HP', by: (e) => -(e.avgHp ?? 0) },
  { key: 'gold', label: 'Gave most gold', by: (e) => e.avgGold ?? 0 },
  { key: 'name', label: 'A to Z', by: null, byName: true },
];

export function sortEvents(entries, sortKey, { nameOf = (id) => id, facts = null } = {}) {
  const sort = EVENT_SORTS.find((s) => s.key === sortKey) ?? EVENT_SORTS[0];
  const name = (e) => nameOf(e.id);
  if (sort.byName) return [...entries].sort((a, b) => name(a).localeCompare(name(b)));
  return sortWall(entries, sort, eventOrder((e) => eventPlace(e, facts), name));
}
