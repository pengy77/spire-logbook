// The detail behind the map, tucked into collapsible sections: the numbers, the HP and gold
// charts, and a plain floor-by-floor list.
import { climbChart, roomKind } from './charts.js';
import { stats } from './kit.js';
import { h, icon, percent, plural, signed } from './ui.js';
import { cardChip, potionChip, relicChip } from './pieces.js';
import { floorKindLabel, floorTitle, humanize, KIND_ICONS, namer } from './view-shared.js';

const REST_LABELS = { COOK: 'Cooked', LIFT: 'Lifted', DIG: 'Dug', HATCH: 'Hatched' };

function damageBar(facts) {
  const parts = [
    { key: 'boss', label: 'Bosses', value: facts.dmgBy.boss },
    { key: 'hallway', label: 'Normal fights', value: facts.dmgBy.hallway },
    { key: 'elite', label: 'Elites', value: facts.dmgBy.elite },
    { key: 'other', label: 'Events', value: facts.dmgBy.other },
  ].filter((p) => p.value > 0);
  const total = parts.reduce((sum, p) => sum + p.value, 0);
  if (!total) return null;
  return h('section.damage-split', null,
    h('h3.side-label', { title: `Taken over ${plural(facts.fights, 'fight')}` }, 'Damage', h('b', null, `−${total}`)),
    // Each part's number is in the key under the bar, not on the bar as well.
    h('div.segbar', { role: 'img', 'aria-label': parts.map((p) => `${p.label}: ${p.value} HP`).join(', ') },
      parts.map((p) => h(`div.segbar-part.is-${p.key}`, { style: `flex:${p.value} 1 0`, title: `${p.label}: ${p.value} HP (${percent(p.value / total)})` }))),
    h('div.seg-legend', null, parts.map((p) => h('span.key', null, h(`i.key-swatch.is-${p.key}`), p.label, h('b', null, p.value)))),
  );
}

function decisionRow(label, ...items) {
  const content = items.flat(Infinity).filter(Boolean);
  if (!content.length) return null;
  return h('div.decision', null, h('span.decision-label', null, label), h('div.decision-items', null, content));
}

function floorDecisions(f, catalog) {
  const card = (c, opts) => cardChip(typeof c === 'string' ? { id: c } : c, catalog, opts);
  const relic = (id, opts) => relicChip(id, catalog, opts);
  const potion = (id, opts) => potionChip(id, catalog, opts);
  const plain = (text, cls = '') => h(`span.plain${cls}`, null, text);
  const dimRelics = (f.relicsOffered ?? []).filter((r) => !r.picked).map((r) => relic(r.id, { dim: true }));
  const dimPotions = (f.potionsOffered ?? []).filter((p) => !p.picked).map((p) => potion(p.id, { dim: true }));
  const rows = [];

  for (const choice of f.rest ?? []) {
    if (choice === 'SMITH') rows.push(decisionRow('Smithed', (f.upgraded ?? []).map((id) => card({ id, up: 1 }))));
    else if (choice === 'HEAL') rows.push(decisionRow('Rested', plain(`+${f.healed} HP`, '.t-good')));
    else rows.push(decisionRow(REST_LABELS[choice] ?? humanize(choice), plain('✓')));
  }
  if (f.ancient?.length) {
    rows.push(decisionRow('Chose', f.ancient.filter((a) => a.picked).map((a) => relic(a.id))));
    rows.push(decisionRow('Over', f.ancient.filter((a) => !a.picked).map((a) => relic(a.id, { dim: true }))));
  }
  for (const choice of f.eventChoices ?? []) {
    if (choice.text) rows.push(decisionRow('Chose', plain(choice.text)));
  }

  if (f.rooms.some((r) => r.kind === 'shop')) {
    rows.push(decisionRow('Bought',
      (f.gained ?? []).map((c) => card(c)),
      (f.boughtRelics ?? []).map((id) => relic(id)),
      (f.potionsBought ?? []).map((id) => potion(id))));
    rows.push(decisionRow('Removed', (f.removed ?? []).map((c) => card(c))));
    const shelf = [...(f.offered ?? []).filter((c) => !c.picked).map((c) => card(c, { dim: true })), ...dimRelics, ...dimPotions];
    if (shelf.length) rows.push(h('details.shelf', null, h('summary', null, `Shelf (${shelf.length})`), h('div.decision-items', null, shelf)));
  } else {
    const offered = f.offered ?? [];
    const skippedAll = offered.length > 0 && !offered.some((c) => c.picked) && !f.gained?.length;
    rows.push(decisionRow(offered.length ? 'Took' : 'Gained', (f.gained ?? []).map((c) => card(c))));
    rows.push(decisionRow(skippedAll ? 'Skipped' : 'Passed on', offered.filter((c) => !c.picked).map((c) => card(c, { dim: true }))));
    if (!f.ancient?.length) {
      rows.push(decisionRow('Relic', (f.relicsOffered ?? []).filter((r) => r.picked).map((r) => relic(r.id))));
      rows.push(decisionRow('Left', dimRelics));
    }
    rows.push(decisionRow('Removed', (f.removed ?? []).map((c) => card(c))));
    rows.push(decisionRow('Potion', (f.potionsOffered ?? []).filter((p) => p.picked).map((p) => potion(p.id))));
    rows.push(decisionRow('Left', dimPotions));
    if (!f.rest) rows.push(decisionRow('Upgraded', (f.upgraded ?? []).map((id) => card({ id, up: 1 }))));
  }

  rows.push(decisionRow('Used', (f.potionsUsed ?? []).map((id) => potion(id))));
  rows.push(decisionRow('Discarded', (f.potionsDiscarded ?? []).map((id) => potion(id))));
  for (const t of f.transformed ?? []) rows.push(decisionRow('Transformed', card(t.from), plain('→'), card(t.to)));
  rows.push(decisionRow('Enchanted', (f.enchanted ?? []).map((c) => card(c))));
  rows.push(decisionRow('Downgraded', (f.downgraded ?? []).map((id) => card({ id }))));
  rows.push(decisionRow('Lost relic', (f.relicsRemoved ?? []).map((id) => relic(id))));
  if (f.maxHpGained) rows.push(decisionRow('Max HP', plain(`+${f.maxHpGained}`, '.t-good')));
  if (f.maxHpLost) rows.push(decisionRow('Max HP', plain(`−${f.maxHpLost}`, '.t-bad')));
  if (f.goldLost) rows.push(decisionRow('Gold lost', plain(`−${f.goldLost}`, '.t-bad')));
  return rows.filter(Boolean);
}

function floorRow(f, catalog, names, flags) {
  const kind = roomKind(f);
  const turns = f.rooms.reduce((sum, r) => sum + (r.turns ?? 0), 0);
  const decisions = floorDecisions(f, catalog);
  const flag = flags.get(f.n);
  const goldNet = f.goldGained - f.goldSpent - (f.goldLost ?? 0);
  return h(`article.floor.kind-${kind}`, { id: `floor-${f.n}`, class: flag ? `is-flag-${flag}` : '' },
    h('div.floor-rail', null, h('span.floor-node', null, icon(KIND_ICONS[kind] ?? 'event', 16))),
    h('div.floor-card', null,
      h('div.floor-top', null,
        h('div.floor-name', null,
          h('span.floor-num', null, f.n),
          h('h4', null, floorTitle(f, names)),
          floorKindLabel(f) !== floorTitle(f, names) ? h('span.floor-kind', null, floorKindLabel(f)) : null,
          flag === 'review' ? h('span.flag-dot', { title: 'Mentioned in the run review' }) : null,
        ),
        h('div.floor-stats', null,
          turns ? h('span.fl-stat', { title: plural(turns, 'turn') }, `${turns}t`) : null,
          goldNet ? h(`span.fl-stat${goldNet > 0 ? '.is-gold' : ''}`, { title: 'Gold' }, `${signed(goldNet)}g`) : null,
          f.dmg ? h('span.fl-stat.is-bad', { title: 'HP lost' }, `−${f.dmg}`) : null,
          f.healed ? h('span.fl-stat.is-good', { title: 'HP healed' }, `+${f.healed}`) : null,
          h('span.floor-hp', null,
            h('span.hp-track', { 'aria-hidden': 'true' }, h('i', { style: `width:${f.maxHp ? Math.round((f.hp / f.maxHp) * 100) : 0}%` })),
            h('span', null, `${f.hp}/${f.maxHp}`),
          ),
        ),
      ),
      decisions.length ? h('div.floor-body', null, decisions) : null,
    ),
  );
}

function floorLog(run, catalog, names, flagged) {
  const flags = new Map();
  run.review.good.forEach((item) => item.floors?.forEach((n) => flags.set(n, 'good')));
  run.review.review.forEach((item) => item.floors?.forEach((n) => flags.set(n, 'review')));
  flagged?.forEach((n) => flags.set(n, 'review'));
  return [...new Set(run.floors.map((f) => f.act))].map((act) => {
    const floors = run.floors.filter((f) => f.act === act);
    const dmg = floors.reduce((sum, f) => sum + f.dmg, 0);
    return h('div.act', null,
      h('div.act-head', null,
        h('h3', null, `Act ${act + 1}`, run.acts[act] ? h('span', null, names.act(run.acts[act])) : null),
        dmg ? h('p.is-bad', { title: `${dmg} HP lost in floors ${floors[0].n}–${floors.at(-1).n}` }, `−${dmg} HP`) : null,
      ),
      floors.map((f) => floorRow(f, catalog, names, flags)),
    );
  });
}

export function runDetails(run, store, { onFloor, flagged = null }) {
  const { catalog } = store;
  const names = namer(catalog);
  const { facts } = run.review;
  if (!run.floors.length) return null;
  return h('div.details-stack', null,
    h('details.more', null,
      h('summary', null, 'Stats'),
      h('div.more-body', null,
        // Final and lowest HP are labelled on the chart below, the damage heads its bar, and the
        // gold a loss left unspent is on the hero, so none of them is a number here as well.
        stats([
          { value: `+${facts.healed}`, label: 'Healed', tone: 'good' },
          { value: facts.elites, label: 'Elites' },
          { value: facts.goldSpent, label: 'Gold spent', tone: 'gold' },
          // The campfire's two buttons, in the game's words: how many times you healed, how many you upgraded.
          { value: [icon('rest', 14), facts.heals], label: 'Rest', title: `Rested at ${facts.heals} of ${plural(facts.rests, 'campfire')}` },
          { value: [icon('smith', 14), facts.smiths], label: 'Smith', title: `Smithed at ${facts.smiths} of ${plural(facts.rests, 'campfire')}` },
          { value: facts.removals, label: 'Removed', title: 'Cards removed' },
        ]),
        run.floors.length >= 2 ? h('section.climb-box', null,
          climbChart(run, {
            floorTitle: (f) => floorTitle(f, names),
            kindLabel: floorKindLabel,
            actName: (act) => (run.acts[act] ? names.act(run.acts[act]) : ''),
            onSelect: onFloor,
          }),
        ) : null,
        damageBar(facts),
      ),
    ),
    h('details.more', null,
      h('summary', null, 'Floor log'),
      h('div.more-body', null, floorLog(run, catalog, names, flagged)),
    ),
  );
}
