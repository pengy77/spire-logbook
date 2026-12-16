// Pieces used by more than one page: names, the page frame, badges and run rows. Cards,
// relics and potions are drawn in pieces.js.
import { art, cssUrl, src } from './art.js';
import { globalSearch } from './global-search.js';
import { SECTIONS } from './routes.js';
import { nodeIcon, roomKind } from './nodes.js';
import { outcomeOf } from './outcomes.js';
import { characterClass, dateLabel, duration, h, icon, richText, timeAgo, withTip } from './ui.js';

export const KIND_LABELS = {
  monster: 'Fight', elite: 'Elite', boss: 'Boss', rest_site: 'Rest site', shop: 'Shop',
  treasure: 'Treasure', event: 'Event', ancient: 'Ancient',
};

export const KIND_ICONS = {
  monster: 'monster', elite: 'elite', boss: 'boss', rest_site: 'rest', shop: 'shop',
  treasure: 'treasure', event: 'event', ancient: 'ancient',
};

// A floor's room as the game's own map icon (a boss's portrait, an Ancient's face, a "?" that
// turned out to be a fight), used on the map and in the floor panel. A missing picture falls
// back to a line icon in a circle.
export function kindMark(floor, size = 15) {
  const kind = roomKind(floor);
  return h(`span.kind-mark.is-art.kind-${kind}`, { 'aria-hidden': 'true' },
    art(src.node(nodeIcon(floor)), '', { cls: 'kind-art', fallback: () => icon(KIND_ICONS[kind] ?? 'event', size) }));
}

export const humanize = (id) => String(id ?? 'Unknown')
  .replace(/_(WEAK|NORMAL|ELITE|BOSS)$/, '')
  .toLowerCase()
  .replace(/_/g, ' ')
  .replace(/\b\w/g, (c) => c.toUpperCase());

export function namer(catalog) {
  const get = (table, id) => catalog[table]?.[id]?.name ?? humanize(id);
  return {
    character: (id) => catalog.characters?.[id] ?? humanize(id),
    act: (id) => catalog.acts?.[id] ?? humanize(id),
    card: (id) => get('cards', id),
    relic: (id) => get('relics', id),
    potion: (id) => get('potions', id),
    encounter: (id) => get('encounters', id),
    event: (id) => get('events', id),
    killer: (k) => (k.kind === 'event' ? get('events', k.id) : get('encounters', k.id)),
  };
}

export function floorTitle(floor, names) {
  const room = floor.rooms.find((r) => r.id && ['monster', 'elite', 'boss'].includes(r.kind)) ?? floor.rooms.find((r) => r.id);
  if (room) return room.kind === 'event' ? names.event(room.id) : names.encounter(room.id);
  const kind = roomKind(floor);
  if (kind === 'shop') return 'Merchant';
  return KIND_LABELS[kind] ?? humanize(kind);
}

export function floorKindLabel(floor) {
  const kind = roomKind(floor);
  const label = KIND_LABELS[kind] ?? humanize(kind);
  return floor.type === 'unknown' && kind !== 'event' ? `? room · ${label}` : label;
}

export function resultOf(run) {
  if (run.win) return { key: 'win', label: 'Victory', icon: 'check' };
  if (run.abandoned) return { key: 'abandoned', label: 'Abandoned', icon: 'flag' };
  return { key: 'loss', label: 'Defeat', icon: 'cross' };
}

// History (the Runs section's run list) remembers its filters and page, so "back" from a run
// returns to the same list.
export const memory = { listHash: '#runs' };

// active: the section the page sits in (routes.js sectionOf), or none.
export function shell(content, { active, store }) {
  const { site, updatedAt } = store.index;
  const link = (s) => h('a.nav-link', { href: s.key === 'runs' ? memory.listHash : s.href, 'aria-current': active === s.key ? 'page' : null },
    s.key === 'discoveries' ? h('span.nav-star', { 'aria-hidden': 'true' }, '✦') : null, s.label);
  return h('div.page', null,
    h('header.topbar', null, h('div.topbar-inner', null,
      h('a.brand', { href: '#runs' }, icon('spire', 22), h('span.brand-name', null, site.title)),
      h('nav.nav', { 'aria-label': 'Sections' }, SECTIONS.map(link)),
      globalSearch(store),
    )),
    h('main.main', null, content),
    h('footer.footer', null,
      h('p', null, `Updated ${timeAgo(updatedAt)} · `,
        h('span', { title: 'Unofficial fan project, not affiliated with Mega Crit' }, 'Unofficial fan project'), ' · ',
        h('a', { href: 'https://spire-codex.com', rel: 'noopener', title: 'Art and data from Spire Codex' }, 'Spire Codex'), ' · ',
        h('a', { href: '#system', title: 'The colours, type and pieces this site is built from' }, 'Design')),
    ),
  );
}

export function renderError(isRun) {
  return h('div.page', null, h('main.main', null, h('div.empty.is-page', null,
    icon('skull', 32),
    h('h1', null, isRun ? 'That run could not be found' : 'The logbook could not be loaded'),
        h('a.btn', { href: '#runs' }, 'Back to runs'),
  )));
}

export function badgeChip(badge, catalog) {
  const meta = catalog.badges?.[`${badge.id}:${badge.rarity}`] ?? {};
  const name = meta.name ?? humanize(badge.id);
  const chip = h(`button.achievement.is-${badge.rarity}`, { type: 'button' }, icon('medal', 14), name);
  return withTip(chip, () => h('div.tip-body', null,
    h('strong', null, name),
    h('div.tip-meta', null, `${humanize(badge.rarity)} badge`),
    meta.desc ? h('p', null, richText(meta.desc)) : null,
  ));
}

// Where each act ends in a standard climb. Used to draw how far a run got.
const ACT_ENDS = [17, 33, 49];

export function actShare(floor, act) {
  const start = act ? ACT_ENDS[act - 1] : 0;
  const end = ACT_ENDS[act] ?? ACT_ENDS.at(-1);
  return Math.min(1, Math.max(0, (floor - start) / (end - start)));
}

// Three act bars side by side, each filled as far as the run got in that act. Named "climb", not
// "track": the monster page's move track already owns that class. glances (act-glance.js): each
// bar, pointed at, shows its act's glance, and pointing at the bars starts reading what it needs.
export function climbTrack(run, glances = null) {
  const fill = (act) => (run.win || act < run.lastAct ? 1 : act > run.lastAct ? 0 : Math.max(0.05, actShare(run.floor, act)));
  return h(`span.climb.is-${outcomeOf(run).tone}${glances ? '.is-live' : ''}`, {
    'aria-hidden': 'true', onPointerenter: glances ? () => glances.warm(run) : null,
  }, ACT_ENDS.map((_, act) => {
    const bar = h('span.climb-act', null, h('i', { style: `width:${Math.round(fill(act) * 100)}%` }));
    return glances ? withTip(bar, () => glances.glance(run, act), { clickThrough: true }) : bar;
  }));
}

// The fight that ended a run (the last boss beaten, or what killed you) as a picture, and the
// scene behind it: a boss's own arena, else the act the run ended in. Scenes are layered, so a
// missing boss arena falls through to the act.
function endPicture(run, catalog) {
  const end = run.win ? run.fights?.at(-1) : run.killedBy;
  const isEvent = end?.kind === 'event';
  const monster = end && !isEvent ? catalog.encounters?.[end.id]?.monsters?.[0] : null;
  const zone = run.acts?.[run.lastAct];
  return {
    foe: isEvent ? src.event(end.id) : monster ? src.monster(monster) : null,
    isEvent,
    scenes: [end && /_BOSS$/.test(end.id) ? src.scene(end.id) : null, zone ? src.scene(zone) : null].filter(Boolean),
  };
}

// What ended the run: the name of the boss you beat or of what killed you (null when the run
// names neither), the sentence that says it, and the icon a compact row shows it with.
function outcomeMark(run, names) {
  if (run.win) {
    const boss = run.fights?.at(-1);
    const name = boss ? names.encounter(boss.id) : null;
    return { icon: 'medal', name, short: 'Won', sentence: name ? `Beat ${name}` : `Won on floor ${run.floor}` };
  }
  const glyph = run.abandoned ? 'flag' : 'skull';
  const name = run.killedBy ? names.killer(run.killedBy) : null;
  const short = run.abandoned ? 'Abandoned' : 'Died';
  return { icon: glyph, name, short, sentence: name ? `${run.abandoned ? 'Abandoned at' : 'Killed by'} ${name}` : `${short} on floor ${run.floor}` };
}

// A run in a list, as a banner over the scene it ended in: the character's figure (named in the
// tooltip), when and how long, how far it got in each act, the foe it ended against with its name
// beside it, and the floor. How it went is said once, by the colour of the act bars: no pill, no
// medal or skull. compact: for a detail page's side column, with no scene, no climb and no foe
// picture, so there the end's icon (medal, skull) beside its name says how it went. glances
// (act-glance.js actGlances): each act bar shows its act when pointed at.
export function runRow(run, catalog, { showAscension = false, compact = false, glances = null } = {}) {
  const names = namer(catalog);
  const end = outcomeMark(run, names);
  const character = names.character(run.character);
  const where = `Act ${run.lastAct + 1} · Floor ${run.floor}`;
  const result = outcomeOf(run);
  const { foe, isEvent, scenes } = endPicture(run, catalog);
  const when = h('span.run-row-when', null, [dateLabel(run.start), duration(run.runTime), showAscension ? `A${run.ascension}` : null].filter(Boolean).join(' · '));
  const tags = [run.coop ? h('span.badge.is-sm', null, 'Co-op') : null, run.mode === 'custom' ? h('span.badge.is-sm', null, 'Custom') : null].filter(Boolean);
  return h(`a.run-row.is-${result.tone}.${characterClass(run.character)}${compact ? '.is-compact' : ''}`, {
    href: `#run-${run.id}`, 'data-run': run.id,
    'aria-label': `${character}, ${result.about}: ${end.sentence}, ${where}`,
    style: scenes.length && !compact ? `--scene:${scenes.map(cssUrl).join(', ')}` : null,
  },
    h('span.run-row-art', { title: character }, art(src.character(run.character), character, { cls: 'run-row-char' })),
    compact
      ? h('span.run-row-main', { title: end.sentence }, when,
        h(`span.run-row-end.is-${end.icon}`, null, icon(end.icon, 15), h('b', null, end.name ?? end.short)))
      : h('span.run-row-main', null, when, tags.length ? h('span.run-row-tags', null, tags) : null),
    // The bars' own glances say more than a title would, and the two would show at once.
    compact ? null : h('span.run-row-climb', { title: glances ? null : `${result.about} · ${where}` }, climbTrack(run, glances)),
    compact ? null : h(`span.run-row-foe${isEvent ? '.is-event' : ''}`, { title: end.sentence },
      // Only an abandoned run marks its end: the bars can't tell quitting from dying.
      end.name ? h('b.run-row-foe-name', null, run.abandoned ? icon('flag', 14) : null, end.name) : null,
      h('span.run-row-foe-pic', null, foe ? art(foe, '', { cls: 'run-row-foe-art' }) : null)),
    h('span.run-row-floor', { title: where }, h('b', null, run.floor), h('span', null, 'Floor')),
    compact ? null : h('span.run-row-go', null, icon('arrow', 16)),
  );
}
