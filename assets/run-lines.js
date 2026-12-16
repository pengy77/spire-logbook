// The run page's drawings (view-run.js): each act's HP line over its scene, a close shave with
// and without the relic that got you through it, and the engines as lines along the climb. Every
// drawing places a floor at the same spot across its act (xOf), so a piece of an engine sits right
// under its floor's icon on the act's HP line. Colours, sizes and the rest are run-page.css's.
//
// The lines are SVG stretched to the width (non-scaling strokes); dots, numbers and labels are
// HTML placed in % over them, so they stay round and readable at any width.
import { art, cssUrl, src } from './art.js';
import { roomKind } from './nodes.js';
import { cardView, relicView } from './pieces.js';
import { peekOn } from './peek.js';
import { h, icon, svg } from './ui.js';
import { kindMark } from './view-shared.js';

// ---- Placing floors -----------------------------------------------------------------------------

// Room at each end of an act's line for its START and END numbers, in % of the width.
export const PAD_L = 12;
export const PAD_R = 16;

// Where floor n sits across its act, in % of the act's width.
export function xOf(act, n) {
  const i = act.floors.findIndex((f) => f.n === n);
  const count = act.floors.length;
  if (count < 2) return 50;
  const at = i < 0 ? (n < act.first.n ? 0 : count - 1) : i;
  return PAD_L + (at * (100 - PAD_L - PAD_R)) / (count - 1);
}
const stepOf = (act) => (act.floors.length < 2 ? 40 : (100 - PAD_L - PAD_R) / (act.floors.length - 1));

const pct = (v) => `${v.toFixed(2)}%`;
const at = (x, y = null) => `left:${pct(x)};${y === null ? '' : `top:${y.toFixed(1)}px;`}`;

// ---- An act's HP line ---------------------------------------------------------------------------

// The drawings' heights: the HTML over them is placed in px against these, so they are set here.
export const PANEL_H = 136;
const TOP = 32;
const BOTTOM = 12;

// The path of your HP across floors: in at hpBefore, down to the floor's low, out at hp.
function hpPath(points, x, y, { start, end }) {
  let d = `M${start.x} ${y(start.hp)}`;
  for (const p of points) d += ` L${x(p.x - p.d)} ${y(p.hpIn)} L${x(p.x)} ${y(p.low)} L${x(p.x + p.d)} ${y(p.hpOut)}`;
  return `${d} L${end.x} ${y(end.hp)}`;
}

// The act's HP over its scene: where it ended, the lowest point, half HP, and a numbered flag on
// each floor with a moment. Under it, every floor's map icon, each opening its floor's peek.
// scale: the run's highest max HP, so the acts share one scale. flags: Map(floor → [moment
// numbers]). marks: floors a finding points at. floorPeek(floor): the peek's card for a floor;
// without it (a glance, act-glance.js) the icons are pictures that open nothing.
// floorName(floor): its name. first: the first act, the only one to say START and name the half-HP
// line (each act starts where the one before it ended). death: the floor the run ended on, and
// ended: the word for it ("Died", "Abandoned").
export function actPanel(act, { scale, flags = new Map(), marks = new Set(), death = null, ended = 'Died', first: isFirst = false, floorPeek = null, floorName }) {
  const y = (hp) => TOP + (1 - Math.max(0, hp) / scale) * (PANEL_H - TOP - BOTTOM);
  const step = stepOf(act);
  const points = act.floors.map((f) => ({ x: xOf(act, f.n), d: step * 0.28, hpIn: f.hpBefore, low: act.lows.get(f.n).low, hpOut: f.hp }));
  // The viewBox is 1000 wide, so a point at x% is at x × 10.
  const X = (v) => (v * 10).toFixed(1);
  const Y = (v) => y(v).toFixed(1);
  const first = points[0];
  const last = points.at(-1);
  const start = { x: X(first.x - step / 2), hp: act.hpIn };
  const end = { x: X(last.x + last.d), hp: act.hpOut };
  const line = hpPath(points, X, Y, { start, end });
  // An act with no floor that cost HP has no lowest point.
  const low = act.lowest ?? { n: null, hp: null, upTo: null, max: null };
  const lowX = low.n ? xOf(act, low.n) : 0;
  const outMax = act.maxOut || act.last.maxHp;
  const half = y(outMax / 2);
  const endLow = outMax && act.hpOut / outMax <= 0.5;
  // Lowest on the act's last floor with nothing healed after: END already says the number.
  const lowIsEnd = low.n === act.last.n && low.hp === act.hpOut && !(low.upTo > low.hp);

  const drawing = svg('svg', { class: 'act-svg', viewBox: `0 0 1000 ${PANEL_H}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' },
    svg('line', { class: 'act-half', x1: X(PAD_L - 8), x2: X(100 - PAD_R + 8), y1: half, y2: half }),
    svg('path', { class: 'act-area', d: `${line} L${end.x} ${PANEL_H} L${start.x} ${PANEL_H} Z` }),
    svg('path', { class: 'act-shade', d: line }),
    svg('path', { class: 'act-hp', d: line }),
    [...flags.keys()].filter((n) => act.floors.some((f) => f.n === n)).map((n) => {
      const p = points[act.floors.findIndex((f) => f.n === n)];
      return svg('line', { class: 'act-flag-stalk', x1: X(p.x), x2: X(p.x), y1: 22, y2: Y(p.low) });
    }),
  );

  const lowWords = !low.n ? null : low.upTo > low.hp ? `at most ${low.upTo}` : String(low.hp);
  const panel = h('div.act-panel', { style: `height:${PANEL_H}px;${act.id ? `--scene:${cssUrl(src.scene(act.id))}` : ''}`,
    role: 'img', 'aria-label': `Act ${act.n}: ${act.hpIn} HP in, ${death ? ended.toLowerCase() : `${act.hpOut} out`}${lowWords ? `, lowest ${lowWords} on floor ${low.n}` : ''}` },
  drawing,
  isFirst ? h('span.act-half-label', { style: at(PAD_L, half + 2) }, 'half HP') : null,
  isFirst ? h('span.act-end.is-start', { style: `top:${(y(act.hpIn) - 30).toFixed(1)}px` }, h('span.label', null, 'Start'), h('b', null, act.hpIn)) : null,
  // Where you died needs no number: the banner says what you went in with.
  death
    ? h('span.act-end.is-end.is-dead', { style: `top:${(PANEL_H - 28).toFixed(1)}px` }, h('span.label', null, ended))
    : h(`span.act-end.is-end${endLow ? '.is-low' : ''}`, { style: `top:${Math.min(PANEL_H - 40, y(act.hpOut) - 34).toFixed(1)}px` },
      h('span.label', null, 'End'),
      h('b', null, act.hpOut, h('small', null, `/${outMax}`))),
  // The lowest point, when it was low: at half HP or less.
  low.n && !(death && low.n === death) && low.hp <= (low.max || outMax) / 2 ? [
    h('i.act-dot', { style: at(lowX, y(low.hp)) }),
    lowIsEnd ? null : h(`span.act-low${lowX > 60 ? '.is-left' : ''}`, { style: at(lowX, y(low.hp) - 8), title: low.upTo > low.hp ? `Somewhere from ${low.hp} to ${low.upTo}: the fight healed you midway` : null },
      h('b', null, low.upTo > low.hp ? `≤${low.upTo}` : low.hp), ' lowest'),
  ] : null,
  [...flags].filter(([n]) => act.floors.some((f) => f.n === n)).map(([n, ks]) => h('span.act-flag', {
    style: at(xOf(act, n)), title: `${ks.length > 1 ? 'Moments' : 'Moment'} ${ks.join(' and ')}, floor ${n}`,
  }, ks.join(' '))));

  // Each floor's icon is as wide as its step at most, so neighbours never overlap.
  const floors = h('div.act-floors', { style: `--step:${pct(step)}` }, act.floors.map((f) => {
    const what = [flags.has(f.n) ? 'a moment' : null, marks.has(f.n) ? 'to do better' : null, death === f.n ? ended.toLowerCase() : null].filter(Boolean);
    const b = h(`${floorPeek ? 'button' : 'span'}.act-floor${marks.has(f.n) ? '.is-marked' : ''}${flags.has(f.n) ? '.is-moment' : ''}${death === f.n ? '.is-death' : ''}`, {
      type: floorPeek ? 'button' : null, style: at(xOf(act, f.n)), 'data-n': f.n,
      'aria-label': `Floor ${f.n}: ${floorName(f)}${what.length ? ` (${what.join(', ')})` : ''}`, title: `F${f.n} · ${floorName(f)}`,
    }, kindMark(f, 13));
    return floorPeek ? peekOn(b, () => floorPeek(f)) : b;
  }), h('span.act-floor-n', { style: at(xOf(act, act.first.n)) }, `F${act.first.n}`), h('span.act-floor-n', { style: at(xOf(act, act.last.n)) }, `F${act.last.n}`));

  return h('div.act-line', null, panel, floors);
}

// ---- A close shave ------------------------------------------------------------------------------

const SHAVE_H = 112;
const SHAVE_PAD_L = 14;
const SHAVE_PAD_R = 22;

// The stretch of floors around a close shave: your HP with the relics that got you through it (the
// solid line) and without them (dashed, stopping where it would have killed you), the low point,
// the two ends labelled, and under each floor what you fought there, opening its peek.
// relicName: their names; withMark: what "with" shows (their pictures). foeArt(floor): the floor's
// picture; floorPeek(floor) and floorName(floor) as for actPanel.
export function shaveChart(shave, run, { scale, relicName = null, withMark = null, foeArt, floorPeek, floorName }) {
  const pts = shave.line;
  const n = pts.length;
  const xs = pts.map((_, i) => SHAVE_PAD_L + (n < 2 ? 0 : (i * (100 - SHAVE_PAD_L - SHAVE_PAD_R)) / (n - 1)));
  const step = n < 2 ? 20 : xs[1] - xs[0];
  const d = Math.min(step * 0.26, 6);
  const y = (hp) => 12 + (1 - Math.max(0, hp) / scale) * (SHAVE_H - 18);
  const X = (v) => (v * 10).toFixed(1);
  const Y = (v) => y(v).toFixed(1);
  const x0 = Math.max(4, xs[0] - step / 2);
  const endX = xs.at(-1) + d + 2;
  const withPts = pts.map((p, i) => ({ x: xs[i], d, hpIn: p.hpIn, low: p.low, hpOut: p.hpOut }));
  const withLine = hpPath(withPts, X, Y, { start: { x: X(x0), hp: pts[0].hpIn }, end: { x: X(endX), hp: pts.at(-1).hpOut } });
  const relic = shave.relics.length > 0;
  // Without: the same, stopping at 0 where it would have killed you.
  let without = null;
  let dead = null;
  if (relic) {
    let path = `M${X(x0)} ${Y(pts[0].wIn)}`;
    for (let i = 0; i < n; i += 1) {
      const p = pts[i];
      path += ` L${X(xs[i] - d)} ${Y(p.wIn)} L${X(xs[i])} ${Y(p.wLow)}`;
      if (p.wLow <= 0) { dead = i; break; }
      path += ` L${X(xs[i] + d)} ${Y(p.wOut)}`;
    }
    if (dead === null) path += ` L${X(endX)} ${Y(pts.at(-1).wOut)}`;
    without = path;
  }
  const lowI = pts.reduce((best, p, i) => (p.low < pts[best].low ? i : best), 0);
  const half = y(shave.max / 2);
  const endWith = pts.at(-1).hpOut;
  const endWithout = pts.at(-1).wOut;
  // The two end labels, the lower one moved down to clear the other.
  const yWith = y(endWith) - 9;
  const yWithout = Math.max(y(endWithout) - 9, yWith + 20);

  return h('div.shave', null,
    h('div.shave-chart', { style: `height:${SHAVE_H}px`, role: 'img', 'aria-label': relic
      ? `HP with ${relicName}: ${endWith} at floor ${pts.at(-1).n}. Without it: ${dead !== null ? `dead on floor ${pts[dead].n}` : endWithout}.`
      : `HP down to ${pts[lowI].low} on floor ${pts[lowI].n}` },
    svg('svg', { class: 'shave-svg', viewBox: `0 0 1000 ${SHAVE_H}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' },
      svg('line', { class: 'act-half', x1: 0, x2: X(100 - SHAVE_PAD_R + 4), y1: half, y2: half }),
      svg('path', { class: 'act-area', d: `${withLine} L${X(endX)} ${SHAVE_H} L${X(x0)} ${SHAVE_H} Z` }),
      without ? svg('path', { class: 'shave-without', d: without }) : null,
      svg('path', { class: 'act-hp', d: withLine })),
    h('i.act-dot', { style: at(xs[lowI], y(pts[lowI].low)) }),
    h('span.act-low.is-left', { style: at(xs[lowI], y(pts[lowI].low) - 8) }, h('b', null, shave.n === pts[lowI].n && shave.upTo > shave.hp ? `≤${shave.upTo}` : pts[lowI].low)),
    relic ? [
      h('span.shave-end', { style: `top:${yWith.toFixed(1)}px`, title: `With ${relicName}` }, h('b', null, endWith), 'with', withMark),
      dead !== null
        ? h('span.shave-dead', { style: at(xs[dead], y(0) - 22) }, icon('skull', 14))
        : h('span.shave-end.is-without', { style: `top:${yWithout.toFixed(1)}px` }, h('b', null, endWithout), 'without'),
    ] : null),
  h('div.shave-foes', null, pts.map((p, i) => {
    const f = run.floors.find((g) => g.n === p.n);
    const b = h('button.shave-foe', { type: 'button', style: at(xs[i]), 'aria-label': `Floor ${p.n}: ${floorName(f)}`, title: `F${p.n} · ${floorName(f)}` },
      foeArt(f), h('span', null, `F${p.n}`));
    return peekOn(b, () => floorPeek(f));
  })));
}

// ---- The engines ------------------------------------------------------------------------------

// Room for a piece over or under its line, and the gaps around the lines.
const STATION = 64;
const LINE_GAP = 12;
const UP_ROW = 20;

// A piece's art on the line: the card or relic, and under it the floor it came from.
function stationFace(piece, run, catalog) {
  const floor = run.floors.find((f) => f.n === piece.n);
  return h('span.station-face', null,
    piece.kind === 'relic'
      ? relicView(piece.id, catalog, { compact: true })
      : cardView({ id: piece.id, up: piece.up }, catalog, { size: 'xs' }),
    h('span.station-floor', null, floor ? kindMark(floor, 11) : null, piece.n ? `F${piece.n}` : 'Start'));
}

// Over or under: a piece too close to the one before it on the same side goes a row further out.
function tiersOf(list, acts) {
  const actOf = (n) => acts.find((a) => a.floors.some((f) => f.n === n))?.n ?? 1;
  let prev = null;
  return list.map((p) => {
    const tier = prev && actOf(prev.n) === actOf(p.n) && p.n - prev.n < 3 && prev.tier === 0 ? 1 : 0;
    prev = { n: p.n, tier };
    return tier;
  });
}

// The engines as lines along the climb, one per engine, cut into the acts above them: dashed
// before the engine's first piece, thin while it is being built, full once every part of it is in
// the deck (the key above the lines says from when). Each piece hangs off its line at the floor you took it, and opens a peek
// (where it came from, what you passed on for it, when it was upgraded); an upgrade is a diamond
// on the line. Two engines face each other, the first's pieces over its line and the second's
// under its own, and a piece both share sits once between the two lines.
// stationPeek(piece, engine): the peek's card for a piece; pieceName(piece): its name;
// upWords(upgrade): what upgraded it, in words.
export function engineLines(engines, acts, run, catalog, { stationPeek, pieceName, upWords }) {
  const pair = engines.length === 2;
  const sharedKeys = pair ? new Set(engines[0].pieces.filter((p) => p.kind === 'relic' && engines[1].pieces.some((q) => q.key === p.key)).map((p) => p.key)) : new Set();
  // Each lane: its pieces (shared ones left out), which side they hang on, and their rows.
  const lanes = engines.map((e, i) => {
    const below = pair && i === 1;
    const own = e.pieces.filter((p) => !sharedKeys.has(p.key));
    const tiers = tiersOf(own, acts);
    return { e, below, own, tiers, rows: own.length ? Math.max(...tiers) + 1 : 0 };
  });
  // The height of each lane, top to bottom, and where its line runs.
  let y = 0;
  const shared = pair ? engines[0].pieces.filter((p) => sharedKeys.has(p.key)) : [];
  for (const [i, lane] of lanes.entries()) {
    if (lane.below) {
      y += shared.length ? STATION + LINE_GAP : UP_ROW + LINE_GAP;
      lane.line = y;
      y += LINE_GAP + lane.rows * STATION;
    } else {
      lane.line = y + lane.rows * STATION + LINE_GAP;
      y = lane.line + UP_ROW;
      if (!pair && i < lanes.length - 1) y += LINE_GAP;
    }
  }
  const height = y + 4;

  const cols = acts.map((act) => {
    const inAct = (n) => act.floors.some((f) => f.n === n) || (n === 0 && act.n === 1);
    const parts = [];
    for (const lane of lanes) {
      const { e } = lane;
      const ends = [act.first.n, act.last.n];
      const firstPiece = e.pieces[0]?.n ?? Infinity;
      const working = e.working ?? Infinity;
      // The line's three looks, cut to this act: [from, to, look].
      const spans = [[-Infinity, firstPiece, 'is-none'], [firstPiece, working, 'is-building'], [working, Infinity, 'is-working']];
      for (const [a, b, look] of spans) {
        const from = Math.max(a, ends[0]);
        const to = Math.min(b, ends[1]);
        if (from > to) continue;
        // A span that runs on from the act before starts at the column's edge, so even one that
        // ends on the act's first floor draws the stretch up to it.
        const left = from === ends[0] && a < ends[0] ? 0 : xOf(act, from);
        const right = to === ends[1] && b > ends[1] ? 100 : xOf(act, to);
        if (right <= left) continue;
        parts.push(h(`i.eng-line.${look}.t-${e.need ?? 'none'}`, { style: `left:${pct(left)};width:${pct(right - left)};top:${lane.line}px` }));
      }
      // Its own pieces, over or under the line.
      lane.own.forEach((p, k) => {
        if (!inAct(p.n)) return;
        const x = p.n ? xOf(act, p.n) : 2;
        const tier = lane.tiers[k];
        const top = lane.below ? lane.line + LINE_GAP + tier * STATION : lane.line - LINE_GAP - (tier + 1) * STATION;
        parts.push(h(`i.eng-stalk.t-${e.need ?? 'none'}`, { style: lane.below
          ? `${at(x)}top:${lane.line}px;height:${LINE_GAP + tier * STATION}px`
          : `${at(x)}top:${top + STATION}px;height:${lane.line - top - STATION}px` }));
        parts.push(h(`i.eng-dot.t-${e.need ?? 'none'}`, { style: at(x, lane.line) }));
        const b = h('button.station', { type: 'button', style: `${at(x, top)}height:${STATION}px`, 'aria-label': `${pieceName(p)}, ${p.n ? `floor ${p.n}` : 'you started with it'}` }, stationFace(p, run, catalog));
        parts.push(peekOn(b, () => stationPeek(p, e)));
      });
      // Upgrades: a diamond on the line and where it came from.
      for (const p of e.pieces) {
        for (const u of p.ups) {
          if (!inAct(u.n) || (sharedKeys.has(p.key) && lane !== lanes[0])) continue;
          const x = xOf(act, u.n);
          const by = u.by.kind === 'smith' ? icon('smith', 11) : u.by.kind === 'relic' ? relicView(u.by.id, catalog, { compact: true }) : icon('event', 11);
          parts.push(h(`i.eng-up.t-${e.need ?? 'none'}`, { style: at(x, lane.line) }));
          parts.push(h('span.eng-up-label', { style: at(x, lane.below ? lane.line - 18 : lane.line + 6), title: upWords(u) }, by, `F${u.n}`));
        }
      }
    }
    // A piece two engines share, once, between their lines.
    for (const p of shared) {
      if (!inAct(p.n)) continue;
      const x = xOf(act, p.n);
      const [a, b] = lanes;
      parts.push(h('i.eng-stalk.is-shared', { style: `${at(x)}top:${a.line}px;height:${b.line - a.line}px` }));
      parts.push(h('i.eng-dot.is-shared', { style: at(x, a.line) }), h('i.eng-dot.is-shared', { style: at(x, b.line) }));
      const btn = h('button.station.is-shared', { type: 'button', style: `${at(x, (a.line + b.line) / 2 - STATION / 2)}height:${STATION}px`, 'aria-label': `${pieceName(p)}, ${p.n ? `floor ${p.n}` : 'you started with it'}` }, stationFace(p, run, catalog));
      parts.push(peekOn(btn, () => stationPeek(p, null)));
    }
    return h('div.eng-col', { style: `height:${height}px` }, parts);
  });
  return h('div.eng-lines', null, cols);
}

// A floor's picture for a chart: the monsters fought there, or the room's map icon.
export function floorArt(floor, catalog) {
  const kind = roomKind(floor);
  const fight = floor.rooms.find((r) => ['monster', 'elite', 'boss'].includes(r.kind));
  const monsters = fight ? [...new Set(catalog.encounters?.[fight.id]?.monsters ?? [])].slice(0, 2) : [];
  if (monsters.length) {
    return h(`span.foe-pics${monsters.length > 1 ? '.is-group' : ''}`, { 'data-kind': kind },
      monsters.map((id) => art(src.monster(id), '', { cls: 'foe-pic' })));
  }
  return kindMark(floor, 14);
}
