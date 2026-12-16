// A wall's filters, for its left rail: each facet a labelled group of options, each option with how
// many things picking it would leave, and what is picked as chips you remove one at a time. Pure:
// the wall reads its picks from the address (readPicks), narrows its things (applyFacets), and hands
// railOf and pickedChips to the rail (kit.js rail, wallHead) to draw; pickChange says what a tap on
// an option or a chip does to the address. The markup and the facets themselves are in
// design/rebuild-spec.md (§2.3, §3.3 to §3.6).
//
// Several options of one facet may be on at once, joined with commas in the address
// (#cards--type-Attack,Skill--cost-0,1): a thing passes a facet when it matches any of its picked
// options, and the facets combine, so it must pass every one. A facet marked single takes one
// option at a time (the character). Tapping an option that is on turns it off (tap again to
// unselect). Search text never reaches the address: the wall narrows its things by the search
// before it hands them here, so the counts include it.
//
// A facet: { key, label, look, single?, scope?, hideEmpty?, parent?, values, test(entry, value) }.
//   key       its address param (--does-sd)
//   look      how the rail draws its options: 'chars', 'coins' or 'list'
//   scope     picking it changes whose numbers the wall shows, and filters nothing (the character
//             on Monsters and Events). Its options carry no counts.
//   hideEmpty an option that would leave nothing is not offered, unless it is on (a value can say
//             so for itself, too: Curse cards only when there are some)
//   parent    the facet whose options this one's sit under (zones under Act 1). Each value names
//             its parent option, and taking that option off takes them off too.
//   values    [{ value, label, parent?, hideEmpty?, when?(picks) }]; when: offered only once
//             another pick makes sense of it (Plans to check, once a character is picked).
import { AXES, rolesOf } from './build.js';
import { notesWith } from './discoveries.js';
import { eventPlace } from './events.js';
import { TESTS, TEST_KEYS, testsOf } from './foes.js';
import { CHARACTERS, RELIC_RARITIES, ZONES, ZONE_ACT, poolsFor } from './order.js';

// ---- The engine ------------------------------------------------------------------------------

const offeredNow = (value, picks) => !value.when || value.when(picks);

// What the address picks, facet by facet, as a list of values in the facet's own order: only
// values the facet offers, one at most for a single facet, and none it doesn't offer yet (when).
// params: URLSearchParams.
export function readPicks(facets, params) {
  const picks = {};
  for (const f of facets) {
    const asked = new Set(String(params.get(f.key) ?? '').split(',').filter(Boolean));
    const valid = f.values.filter((v) => asked.has(v.value)).map((v) => v.value);
    picks[f.key] = f.single ? valid.slice(0, 1) : valid;
  }
  for (const f of facets) picks[f.key] = picks[f.key].filter((value) => offeredNow(f.values.find((v) => v.value === value), picks));
  return picks;
}

// Whether a thing passes every pick (any of a facet's picked options), leaving out one facet's
// picks (except), for counting that facet's options. A scope facet filters nothing.
export function passes(entry, facets, picks, except = null) {
  return facets.every((f) => f.key === except || f.scope || !picks[f.key]?.length || picks[f.key].some((v) => f.test(entry, v)));
}

export const applyFacets = (entries, facets, picks) => entries.filter((e) => passes(e, facets, picks));

// The rail: one section per facet, in order, each option with n, what the wall would show with it
// on and the other facets' picks kept (null for a scope facet), and on. An option that would leave
// nothing stays, with 0, so the rail doesn't shift (the rail dims it), unless the facet or the value
// hides empty ones. A facet with a parent is not a section of its own: its options sit under their
// parent option, as children. A section with no options left is left off.
// Each section: { key, label, look, single, options: [{ key, value, label, n, on, children? }] }.
export function railOf(entries, facets, picks) {
  const optionsOf = (f) => {
    const pool = f.scope ? null : entries.filter((e) => passes(e, facets, picks, f.key));
    return f.values.filter((v) => offeredNow(v, picks)).map((v) => {
      const option = { key: f.key, value: v.value, label: v.label, n: pool ? pool.filter((e) => f.test(e, v.value)).length : null, on: picks[f.key].includes(v.value) };
      return { option, parent: v.parent ?? null, hidden: !option.on && option.n === 0 && Boolean(f.hideEmpty || v.hideEmpty) };
    }).filter((o) => !o.hidden);
  };
  const built = new Map(facets.map((f) => [f.key, optionsOf(f)]));
  return facets.filter((f) => !f.parent).map((f) => ({
    key: f.key, label: f.label, look: f.look ?? 'list', single: Boolean(f.single),
    options: built.get(f.key).map(({ option }) => {
      const children = facets.filter((c) => c.parent === f.key).flatMap((c) => built.get(c.key).filter((o) => o.parent === option.value).map((o) => o.option));
      return children.length ? { ...option, children } : option;
    }),
  })).filter((s) => s.options.length);
}

// What is picked, in the rail's order (a child right after its parent facet), one chip per option:
// { key, label, value, valueLabel }. A value's chip name, when it has one, says what a bare rail
// label can't out of its section ("Costs 1", not "1").
export function pickedChips(facets, picks) {
  return facets.flatMap((f) => picks[f.key].map((value) => {
    const v = f.values.find((x) => x.value === value);
    return { key: f.key, label: f.label, value, valueLabel: v?.chip ?? v?.label ?? value };
  }));
}

// A facet's options after a tap on one: off if it was on, else on (alone, for a single facet), in
// the facet's order.
export function nextValues(facet, current, value) {
  if (current.includes(value)) return current.filter((v) => v !== value);
  if (facet.single) return [value];
  return facet.values.map((v) => v.value).filter((v) => v === value || current.includes(v));
}

// A facet's options as its address param, or null to leave it out.
export const paramOf = (values) => (values?.length ? values.join(',') : null);

// The address changes a tap on one option (or a chip's ✕) makes: { type: 'Attack,Skill' }, or
// { act: null, zone: null } when taking Act 1 off takes its zones with it.
export function pickChange(facets, picks, key, value) {
  const facet = facets.find((f) => f.key === key);
  if (!facet) return {};
  const next = nextValues(facet, picks[key] ?? [], value);
  const out = { [key]: paramOf(next) };
  const removed = (picks[key] ?? []).filter((v) => !next.includes(v));
  for (const child of facets.filter((f) => f.parent === key)) {
    const kept = (picks[child.key] ?? []).filter((v) => !removed.includes(child.values.find((x) => x.value === v)?.parent));
    if (kept.length !== (picks[child.key] ?? []).length) out[child.key] = paramOf(kept);
  }
  return out;
}

// The address changes that clear every pick, for Clear all.
export const clearAll = (facets) => Object.fromEntries(facets.map((f) => [f.key, null]));

// ---- The walls' facets -------------------------------------------------------------------------

const named = (list, label = (v) => v) => list.map((value) => ({ value, label: label(value) }));
const characterName = (catalog) => (id) => catalog?.characters?.[id] ?? id;
const characterFacet = (catalog, extra = {}) => ({ key: 'char', label: 'Character', look: 'chars', single: true, values: named(CHARACTERS, characterName(catalog)), ...extra });
// What a card or relic does: the five needs (Damage, Block, Scaling damage, Scaling block, Draw &
// energy), from what its text says it does.
const NEED_VALUES = AXES.map((a) => ({ value: a.key, label: a.label }));

// Read once per id: what a card or relic does, and whether a discovery has it.
function cached(read) {
  const cache = new Map();
  return (id) => {
    if (!cache.has(id)) cache.set(id, read(id));
    return cache.get(id);
  };
}
const inFindOf = (notes) => cached((id) => notesWith(notes ?? [], id).length > 0);

// Act 1 has two variants (Overgrowth, Underdocks); they sit under it on the rail.
const ACTS = [...new Set(Object.values(ZONE_ACT))].sort().map(String);
const VARIANTS = ZONES.filter((z) => ZONES.filter((y) => ZONE_ACT[y] === ZONE_ACT[z]).length > 1);

// Cards: whose (a character means everything it can be offered: its own, then Colorless and Event
// cards; Colorless alone is an option too), type, cost, what it does, rarity, and how it went for
// you. Entries are collectCards rows, or { id } for a card never offered (no numbers).
export const COLORLESS = 'COLORLESS';
const COSTS = ['0', '1', '2', '3+', 'X'];
export const costOf = (meta) => {
  if (meta?.cost === 'X') return 'X';
  if (!Number.isFinite(meta?.cost) || meta.cost < 0) return null;
  return meta.cost >= 3 ? '3+' : String(meta.cost);
};

export function cardFacets(catalog, { notes = [] } = {}) {
  const meta = (e) => catalog?.cards?.[e.id] ?? {};
  const roles = cached((id) => rolesOf('card', id, catalog));
  const inFind = inFindOf(notes);
  const you = {
    took: (e) => (e.took ?? 0) > 0,
    skipped: (e) => (e.seen ?? 0) > 0 && !(e.took ?? 0),
    never: (e) => !(e.seen ?? 0) && !(e.took ?? 0),
    won: (e) => (e.winsWith ?? 0) > 0,
    find: (e) => inFind(e.id),
  };
  return [
    characterFacet(catalog, {
      values: [...named(CHARACTERS, characterName(catalog)), { value: COLORLESS, label: 'Colorless' }],
      test: (e, v) => (v === COLORLESS ? ['colorless'] : poolsFor('cards', v)).includes(meta(e).pool),
    }),
    {
      key: 'type', label: 'Type',
      values: [...named(['Attack', 'Skill', 'Power']), ...named(['Curse', 'Status', 'Quest']).map((v) => ({ ...v, hideEmpty: true }))],
      test: (e, v) => meta(e).type === v,
    },
    { key: 'cost', label: 'Cost', look: 'coins', values: COSTS.map((value) => ({ value, label: value, chip: `Costs ${value}` })), test: (e, v) => costOf(meta(e)) === v },
    { key: 'does', label: 'Does', values: NEED_VALUES, test: (e, v) => roles(e.id).includes(v) },
    { key: 'rarity', label: 'Rarity', values: named(['Basic', 'Common', 'Uncommon', 'Rare', 'Ancient', 'Event']), test: (e, v) => meta(e).rarity === v },
    {
      key: 'you', label: 'You',
      values: [
        { value: 'took', label: "You've taken it" }, { value: 'skipped', label: 'Only skipped' }, { value: 'never', label: 'Never offered' },
        { value: 'won', label: 'In a winning deck' }, { value: 'find', label: 'In a find' },
      ],
      test: (e, v) => you[v](e),
    },
  ];
}

// Relics: whose (its own, then the shared ones every character can find), rarity, what it does and
// how it went for you. Entries are collectRelics rows, or { id } for one never met.
export function relicFacets(catalog, { notes = [] } = {}) {
  const meta = (e) => catalog?.relics?.[e.id] ?? {};
  const roles = cached((id) => rolesOf('relic', id, catalog));
  const inFind = inFindOf(notes);
  const had = (e) => (e.inDecks ?? 0) > 0;
  const you = {
    had,
    skipped: (e) => (e.refused ?? 0) > 0 && !had(e),
    never: (e) => !had(e),
    won: (e) => (e.winsWith ?? 0) > 0,
    find: (e) => inFind(e.id),
  };
  return [
    characterFacet(catalog, { test: (e, v) => poolsFor('relics', v).includes(meta(e).pool) }),
    { key: 'rarity', label: 'Rarity', values: named(RELIC_RARITIES), test: (e, v) => meta(e).rarity === v },
    { key: 'does', label: 'Does', values: NEED_VALUES, test: (e, v) => roles(e.id).includes(v) },
    {
      key: 'you', label: 'You',
      values: [
        { value: 'had', label: "You've had it" }, { value: 'skipped', label: 'Only skipped' }, { value: 'never', label: 'Never had' },
        { value: 'won', label: 'In a win' }, { value: 'find', label: 'In a find' },
      ],
      test: (e, v) => you[v](e),
    },
  ];
}

// Monsters: the character (whose numbers and plan the wall shows; it hides nothing), the act and
// Act 1's variants, the map's kinds of fight (a hallway fight is either pool), what a boss or elite
// tests your deck for (the guide's tests: the five needs and the twists), and how it went for you.
// Entries are monsterEntries rows, their stats already narrowed to the picked character.
// unchecked(id): how many of the fight's drafts the picked character has left to check (the draft
// review), for Plans to check.
const FIGHTS = [
  { value: 'hall', label: 'Hallway', kinds: ['easy', 'hard'] }, { value: 'elite', label: 'Elite', kinds: ['elite'] },
  { value: 'boss', label: 'Boss', kinds: ['boss'] }, { value: 'event', label: 'Event fight', kinds: ['event'] },
];
export function monsterFacets(guide, { catalog = null, unchecked = null } = {}) {
  const you = {
    killed: (f) => (f.stats?.killedYou ?? 0) > 0,
    fought: (f) => (f.stats?.n ?? 0) > 0,
    never: (f) => !(f.stats?.n ?? 0),
    drafts: (f) => (unchecked?.(f.id) ?? 0) > 0,
  };
  return [
    characterFacet(catalog, { scope: true, test: () => true }),
    { key: 'act', label: 'Act', values: named(ACTS, (a) => `Act ${a}`), test: (f, v) => String(ZONE_ACT[f.zone] ?? f.act ?? '') === v },
    {
      key: 'zone', label: 'Variant', parent: 'act',
      values: VARIANTS.map((z) => ({ value: z, label: catalog?.acts?.[z] ?? z, parent: String(ZONE_ACT[z]) })), test: (f, v) => f.zone === v,
    },
    { key: 'fight', label: 'Fight', values: FIGHTS.map(({ value, label }) => ({ value, label })), test: (f, v) => FIGHTS.find((x) => x.value === v).kinds.includes(f.kind) },
    { key: 'test', label: 'Tests your deck for', hideEmpty: true, values: TEST_KEYS.map((k) => ({ value: k, label: TESTS[k].label })), test: (f, v) => testsOf(guide, f.id).includes(v) },
    {
      key: 'you', label: 'You',
      values: [
        { value: 'killed', label: 'Killed you' }, { value: 'fought', label: 'Fought' }, { value: 'never', label: 'Never fought' },
        { value: 'drafts', label: 'Plans to check', when: (p) => p.char.length > 0 && Boolean(unchecked) },
      ],
      test: (f, v) => you[v](f),
    },
  ];
}

// Events: the character (whose visits the wall counts; it hides nothing), where the game puts it
// (an act, or any act), an event, an Ancient or one that can start a fight, what it did to you on
// average, and whether you met it. Entries are eventEntries rows, from the picked character's runs.
export function eventFacets(facts = null, catalog = null) {
  const place = (e) => eventPlace(e, facts);
  const gain = {
    hurt: (e) => (e.avgHp ?? 0) < 0, healed: (e) => (e.avgHp ?? 0) > 0,
    maxhp: (e) => (e.avgMaxHp ?? 0) > 0, gold: (e) => (e.avgGold ?? 0) > 0,
  };
  const kind = { event: (e) => !place(e).ancient, ancient: (e) => place(e).ancient, fight: (e) => Boolean(e.fight) };
  return [
    characterFacet(catalog, { scope: true, test: () => true }),
    { key: 'act', label: 'Act', values: [...named(ACTS, (a) => `Act ${a}`), { value: 'any', label: 'Any act' }], test: (e, v) => String(place(e).act ?? 'any') === v },
    { key: 'kind', label: 'Kind', values: [{ value: 'event', label: 'Event' }, { value: 'ancient', label: 'Ancient' }, { value: 'fight', label: 'Can start a fight' }], test: (e, v) => kind[v](e) },
    {
      key: 'gain', label: 'On average it',
      values: [{ value: 'hurt', label: 'Cost you HP' }, { value: 'healed', label: 'Healed you' }, { value: 'maxhp', label: 'Raised max HP' }, { value: 'gold', label: 'Gave gold' }],
      test: (e, v) => gain[v](e),
    },
    { key: 'you', label: 'You', values: [{ value: 'met', label: 'Met' }, { value: 'never', label: 'Never met' }], test: (e, v) => (v === 'met' ? e.n > 0 : !e.n) },
  ];
}
