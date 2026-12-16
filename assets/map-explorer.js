// The run map: your route through each act as a quiet row of floors, with the HP you had
// after each one. Pointing at a floor writes a one-line summary into its act's header, where
// it covers nothing; clicking opens the floor in the side panel, and clicking it again (or
// Escape) lets it go. Drag across the row, use the arrow keys or replay the climb to step
// through it.
//
// Finished runs only record the path you walked, so this shows your route and never invents
// the branches you did not take.
import { cardOptions, crowdCheck, crowdIcon } from './floor-card.js';
import { seg, segItem } from './kit.js';
import { roomKind } from './nodes.js';
import { h, icon, toggled } from './ui.js';
import { floorKindLabel, floorTitle, kindMark, namer } from './view-shared.js';

// Room types are already visible on the map, so the filters only pick out decisions. Each is
// an icon and one short word; the full name is in the tooltip.
const FILTERS = [
  { key: 'all', label: 'All', title: 'Every floor', test: () => true },
  { key: 'cards', label: 'Picks', title: 'Card picks', glyph: () => icon('cards', 14), test: (f) => cardOptions(f).length > 0 },
  { key: 'crowd', label: 'Crowd', title: 'Went against the crowd', glyph: () => crowdIcon(14), test: (f, ctx) => crowdCheck(cardOptions(f), ctx.catalog).against },
  { key: 'hits', label: 'Hits', title: 'Big hits: a fifth of your max HP or more', glyph: () => icon('heart', 14), test: (f) => f.maxHpBefore > 0 && f.dmg / f.maxHpBefore >= 0.2 },
  { key: 'flagged', label: 'Review', title: 'Worth a look', glyph: () => h('i.map-flag-dot'), test: (f, ctx) => ctx.flagged.has(f.n) },
];

const share = (value, max) => (max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0);
// HP colour as the game's health bar reads it at a glance: fine, hurt, in danger.
const hpTone = (hp, max) => (hp <= 0 || share(hp, max) < 30 ? 'is-bad' : share(hp, max) < 60 ? 'is-warn' : '');

export function mapExplorer(run, store, { onSelect, flaggedFloors }) {
  const { catalog } = store;
  const names = namer(catalog);
  const ctx = { catalog, flagged: flaggedFloors };
  const floors = run.floors;
  const cells = new Map();
  let selected = null;
  // Set while a drag is scrubbing, so letting go on a floor keeps it instead of unpinning it.
  let scrubbed = false;
  let timer = null;
  let speed = 1;

  // One line about a floor: where you were, what it was, and what it cost.
  function summary(floor) {
    return [
      h('b', null, floorTitle(floor, names)),
      h('span', null,
        `${floor.hp}/${floor.maxHp}`,
        floor.dmg ? h('em.is-bad', null, ` −${floor.dmg}`) : null,
        floor.healed ? h('em.is-good', null, ` +${floor.healed}`) : null),
    ];
  }

  function floorCell(floor, act) {
    const kind = roomKind(floor);
    const lost = Math.min(floor.dmg, Math.max(0, floor.maxHp - floor.hp));
    const button = h(`button.rt-floor.kind-${kind}`, {
      type: 'button',
      tabIndex: -1,
      'aria-label': `Floor ${floor.n}, ${floorKindLabel(floor)}, ${floor.hp} of ${floor.maxHp} HP`,
      onpointerenter: (e) => {
        if (e.pointerType !== 'mouse') return;
        act.read(floor);
        // Holding the button down while moving along the row scrubs through the floors.
        if (e.buttons === 1 && selected !== floor.n) { scrubbed = true; stop(); select(floor.n); }
      },
      onpointerdown: () => { scrubbed = false; },
      onpointerleave: () => act.read(null),
      onfocus: () => act.read(floor),
      onblur: () => act.read(null),
      onclick: () => {
        stop();
        if (selected === floor.n && !scrubbed) clear();
        else select(floor.n, { tap: true });
        scrubbed = false;
      },
    },
    h('span.rt-mark', null,
      kindMark(floor, kind === 'boss' ? 16 : 15),
      ctx.flagged.has(floor.n) ? h('i.rt-flag') : null),
    // HP after the floor, on top of its bar, so the row reads as an HP chart with its values.
    h(`span.rt-hpnum${hpTone(floor.hp, floor.maxHp) ? `.${hpTone(floor.hp, floor.maxHp)}` : ''}`, { 'aria-hidden': 'true' }, floor.hp),
    h('span.rt-hp', { 'aria-hidden': 'true' },
      h('i.rt-hp-fill', { style: `height:${share(floor.hp, floor.maxHp)}%` }),
      lost ? h('i.rt-hp-lost', { style: `bottom:${share(floor.hp, floor.maxHp)}%;height:${share(lost, floor.maxHp)}%` }) : null),
    h('span.rt-num', { 'aria-hidden': 'true' }, floor.n));
    cells.set(floor.n, { button, floor });
    return button;
  }

  const route = h('div.route-map', {
    onkeydown: (e) => {
      if (e.key === 'Escape' && selected !== null) {
        e.preventDefault();
        stop();
        clear();
        return;
      }
      if (!['ArrowRight', 'ArrowLeft'].includes(e.key)) return;
      e.preventDefault();
      stop();
      step(e.key === 'ArrowRight' ? 1 : -1);
      cells.get(selected)?.button.focus();
    },
  });

  for (const actIndex of [...new Set(floors.map((f) => f.act))]) {
    const inAct = floors.filter((f) => f.act === actIndex);
    const scene = run.acts[actIndex];
    const lost = inAct.reduce((sum, f) => sum + f.dmg, 0);
    // A boss that ended the run has its HP-going-in on the hero's chip for that floor already.
    const boss = inAct.find((f) => roomKind(f) === 'boss' && !(!run.win && f === run.floors.at(-1)));
    const bossMax = boss ? boss.maxHpBefore || boss.maxHp : 0;
    // At rest the header shows what the act cost and the HP you took into its boss; pointing
    // at a floor shows that floor.
    const resting = () => [
      lost ? h('em.is-bad', { title: `${lost} HP lost in floors ${inAct[0].n}–${inAct.at(-1).n}` }, `−${lost} HP`) : null,
      boss ? h(`span.rt-boss-in${hpTone(boss.hpBefore, bossMax) ? `.${hpTone(boss.hpBefore, bossMax)}` : ''}`, { title: `Went into the boss with ${boss.hpBefore}/${bossMax} HP` },
        icon('boss', 12), `${boss.hpBefore}/${bossMax}`) : null,
    ].filter(Boolean);
    const info = h('p.rt-info', null, resting());
    const act = {
      read: (floor) => {
        info.classList.toggle('is-reading', !!floor);
        info.replaceChildren(...(floor ? summary(floor).filter(Boolean) : resting()));
      },
    };
    route.append(h('section.rt-act', null,
      h('header.rt-head', null,
        h('h3.rt-name', null, `Act ${actIndex + 1}`, scene ? h('span', null, catalog.acts?.[scene] ?? '') : null),
        info),
      h('div.rt-floors', { style: `--n:${inAct.length}` }, inAct.map((f) => floorCell(f, act))),
    ));
  }

  // Empty until a floor is pinned, then "12/49". Its width is reserved, so nothing shifts.
  const floorLabel = h('span.rt-at', { title: `${floors.length} floors` });
  const playButton = h('button.btn.is-ghost.is-sm.is-icon', { type: 'button', onclick: () => (timer ? stop() : play()) });
  const speedButton = h('button.btn.is-ghost.is-sm.ctl.is-speed', {
    type: 'button',
    'aria-label': 'Replay speed',
    title: 'Replay speed',
    onclick: () => {
      speed = speed === 1 ? 2 : speed === 2 ? 4 : 1;
      speedButton.textContent = `${speed}×`;
      if (timer) { stop(); play(); }
    },
  }, '1×');

  function setPlayIcon() {
    playButton.replaceChildren(icon(timer ? 'pause' : 'play', 13));
    playButton.title = timer ? 'Pause' : 'Replay the climb';
    playButton.setAttribute('aria-label', playButton.title);
  }

  function paint() {
    for (const [n, { button }] of cells) {
      const isSelected = n === selected;
      button.classList.toggle('is-selected', isSelected);
      button.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
      button.classList.toggle('is-future', !!timer && selected !== null && n > selected);
      button.tabIndex = isSelected || (selected === null && n === floors[0]?.n) ? 0 : -1;
    }
  }

  function select(n, { tap = false } = {}) {
    if (!cells.has(n)) return;
    selected = n;
    floorLabel.textContent = `${n}/${floors.length}`;
    paint();
    onSelect?.(cells.get(n).floor, { tap });
    if (timer) cells.get(n).button.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  // Unpin the floor: the map goes back to the whole run and the panel to its overview.
  function clear() {
    if (selected === null) return;
    selected = null;
    floorLabel.textContent = '';
    paint();
    onSelect?.(null, { tap: false });
  }

  function step(delta) {
    select(Math.max(1, Math.min(floors.length, (selected ?? 0) + delta)));
  }

  function play() {
    if (selected === null || selected >= floors.length) select(1);
    timer = setInterval(() => {
      if (selected >= floors.length) stop();
      else step(1);
    }, 1500 / speed);
    setPlayIcon();
    paint();
  }

  function stop() {
    if (!timer) return;
    clearInterval(timer);
    timer = null;
    setPlayIcon();
    paint();
  }

  let filter = 'all';
  const chips = new Map();
  function setFilter(key) {
    filter = key;
    const f = FILTERS.find((x) => x.key === key);
    for (const [k, chip] of chips) {
      chip.setAttribute('aria-pressed', String(k === key));
      if (k === key) chip.setAttribute('aria-current', 'true');
      else chip.removeAttribute('aria-current');
    }
    for (const { button, floor } of cells.values()) button.classList.toggle('is-dim', !f.test(floor, ctx));
  }
  const filterChips = FILTERS.filter((f) => f.key === 'all' || floors.some((floor) => f.test(floor, ctx))).map((f) => {
    const chip = segItem({ on: f.key === filter, title: f.title, onclick: () => setFilter(toggled(filter, f.key, 'all')) },
      f.glyph ? f.glyph() : null, h('span', null, f.label));
    chips.set(f.key, chip);
    return chip;
  });

  setPlayIcon();
  const element = h('div.explorer', null,
    h('div.map-tools', null,
      seg('Show floors', filterChips),
      h('div.map-player', null,
        h('button.btn.is-ghost.is-sm.is-icon', { type: 'button', 'aria-label': 'Previous floor', title: 'Previous floor (←)', onclick: () => { stop(); step(-1); } }, icon('back', 15)),
        floorLabel,
        h('button.btn.is-ghost.is-sm.is-icon', { type: 'button', 'aria-label': 'Next floor', title: 'Next floor (→)', onclick: () => { stop(); step(1); } }, icon('arrow', 15)),
        playButton,
        speedButton,
      ),
    ),
    route,
  );

  return {
    element,
    select,
    clear,
    flash(floorNumbers) {
      for (const n of floorNumbers) {
        const button = cells.get(n)?.button;
        if (!button) continue;
        button.classList.remove('is-flash');
        void button.offsetWidth;
        button.classList.add('is-flash');
      }
    },
    destroy() {
      stop();
    },
  };
}
