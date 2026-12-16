// The main figure on a run page: HP across the whole climb, with gold in its own small
// chart beneath. They share an x-axis and a crosshair, but never a y-axis. Drawn at the
// container's real pixel width, so text stays crisp and correctly sized on any screen.
import { linePath } from './chart-small.js';
import { roomKind } from './nodes.js';
import { h, signed, svg } from './ui.js';

const PAD = { left: 34, right: 14 };

function niceStep(domain) {
  return [5, 10, 20, 25, 50, 100, 200, 500, 1000, 2000].find((step) => domain / step <= 4) ?? 5000;
}

export { roomKind };

export function climbChart(run, { floorTitle, kindLabel, actName, onSelect }) {
  const floors = run.floors;
  const root = h('figure.climb', {
    tabIndex: 0,
    role: 'group',
    'aria-label': `HP and gold across ${floors.length} floors. Use the left and right arrow keys to step through floors, and Enter to jump to that floor in the log.`,
  });
  const legend = h('div.chart-legend', { 'aria-hidden': 'true' },
    h('span.key', null, h('i.key-line.is-hp'), 'HP'),
    h('span.key', null, h('i.key-line.is-max'), 'Max HP'),
    h('span.key', null, h('i.key-mark.is-elite'), 'Elite'),
    h('span.key', null, h('i.key-mark.is-boss'), 'Boss'),
    h('span.key', null, h('i.key-mark.is-rest'), 'Rest site'),
    h('span.key', null, h('i.key-mark.is-shop'), 'Shop'),
  );
  const plot = h('div.climb-plot');
  const tip = h('div.chart-tip', { hidden: true, 'aria-live': 'polite' });
  root.append(legend, plot);
  plot.append(tip);

  let geometry = null;
  let active = null;

  function draw() {
    const width = Math.max(plot.clientWidth, 280);
    const compact = width < 560;
    const stripTop = compact ? 190 : 250;
    const stripHeight = 10;
    const goldTop = stripTop + stripHeight + 28;
    const goldHeight = compact ? 64 : 76;
    const goldBottom = goldTop + goldHeight;
    const total = goldBottom + 22;
    const innerWidth = width - PAD.left - PAD.right;
    const x = (n) => PAD.left + (floors.length > 1 ? ((n - 1) / (floors.length - 1)) * innerWidth : innerWidth / 2);

    const maxHp = Math.max(...floors.map((f) => f.maxHp), 1);
    const step = niceStep(maxHp);
    const hpTop = Math.ceil(maxHp / step) * step;
    const hpPlotTop = 22;
    const hpPlotBottom = stripTop - 6;
    const yHp = (v) => hpPlotBottom - (v / hpTop) * (hpPlotBottom - hpPlotTop);

    const maxGold = Math.max(...floors.map((f) => f.gold), 1);
    const goldStep = niceStep(maxGold);
    const goldMax = Math.ceil(maxGold / goldStep) * goldStep;
    const yGold = (v) => goldBottom - (v / goldMax) * (goldHeight - 6);

    const chart = svg('svg', { width, height: total, viewBox: `0 0 ${width} ${total}`, class: 'climb-svg', 'aria-hidden': 'true' });

    // Act bands and labels.
    const half = floors.length > 1 ? innerWidth / (floors.length - 1) / 2 : 0;
    [...new Set(floors.map((f) => f.act))].forEach((act, i) => {
      const inAct = floors.filter((f) => f.act === act);
      const left = Math.max(PAD.left, x(inAct[0].n) - half);
      const right = Math.min(width - PAD.right, x(inAct.at(-1).n) + half);
      if (i % 2 === 1) chart.append(svg('rect', { x: left, y: 0, width: right - left, height: goldBottom, class: 'act-band' }));
      if (i > 0) chart.append(svg('line', { x1: left, x2: left, y1: 0, y2: goldBottom, class: 'act-rule' }));
      chart.append(svg('text', { x: left + 6, y: 13, class: 'act-label' }, compact ? `Act ${act + 1}` : `Act ${act + 1} · ${actName(act)}`));
    });

    for (let v = 0; v <= hpTop; v += step) {
      chart.append(svg('line', { x1: PAD.left, x2: width - PAD.right, y1: yHp(v), y2: yHp(v), class: 'grid' }));
      chart.append(svg('text', { x: PAD.left - 8, y: yHp(v) + 4, class: 'tick', 'text-anchor': 'end' }, v));
    }

    const hpPoints = floors.map((f) => [x(f.n), yHp(f.hp)]);
    const zero = yHp(0).toFixed(1);
    chart.append(
      svg('path', { d: `${linePath(hpPoints)}L${hpPoints.at(-1)[0].toFixed(1)} ${zero}L${hpPoints[0][0].toFixed(1)} ${zero}Z`, class: 'hp-area' }),
      svg('path', { d: linePath(floors.map((f) => [x(f.n), yHp(f.maxHp)])), class: 'max-line' }),
      svg('path', { d: linePath(hpPoints), class: 'hp-line' }),
    );

    // Elite and boss markers sit on the HP line.
    for (const f of floors) {
      const kind = roomKind(f);
      const cx = x(f.n);
      const cy = yHp(f.hp);
      if (kind === 'boss') chart.append(svg('circle', { cx, cy, r: 5, class: 'mark mark-boss' }));
      if (kind === 'elite') chart.append(svg('path', { d: `M${cx} ${cy - 6}L${cx + 6} ${cy}L${cx} ${cy + 6}L${cx - 6} ${cy}Z`, class: 'mark mark-elite' }));
    }

    // Label only the lowest point and the end, so the line stays readable.
    const lowest = floors.reduce((low, f) => (f.hp / f.maxHp < low.hp / low.maxHp ? f : low), floors[0]);
    const last = floors.at(-1);
    const labelAt = (f, alignEnd) => {
      const px = x(f.n);
      const anchor = alignEnd || px > width - 90 ? 'end' : px < PAD.left + 50 ? 'start' : 'middle';
      let py = yHp(f.hp) + 19;
      if (py > hpPlotBottom - 2) py = yHp(f.hp) - 11;
      chart.append(svg('text', { x: px, y: py, class: 'direct-label', 'text-anchor': anchor }, `${f.hp}/${f.maxHp}`));
    };
    if (lowest !== last) labelAt(lowest, false);
    labelAt(last, true);

    // A strip of room types along the floor axis.
    const stepWidth = floors.length > 1 ? innerWidth / (floors.length - 1) : innerWidth;
    const tickWidth = Math.max(2, Math.min(stepWidth - 2, 14));
    for (const f of floors) {
      chart.append(svg('rect', { x: x(f.n) - tickWidth / 2, y: stripTop, width: tickWidth, height: stripHeight, rx: 2, class: `strip strip-${roomKind(f)}` }));
    }

    // Gold in its own chart, on its own scale.
    const goldPoints = floors.map((f) => [x(f.n), yGold(f.gold)]);
    chart.append(
      svg('text', { x: PAD.left, y: goldTop - 8, class: 'small-title' }, 'Gold'),
      svg('line', { x1: PAD.left, x2: width - PAD.right, y1: goldBottom, y2: goldBottom, class: 'grid' }),
      svg('text', { x: PAD.left - 8, y: goldBottom + 4, class: 'tick', 'text-anchor': 'end' }, 0),
      svg('text', { x: PAD.left - 8, y: yGold(goldMax) + 4, class: 'tick', 'text-anchor': 'end' }, goldMax),
      svg('path', { d: `${linePath(goldPoints)}L${goldPoints.at(-1)[0].toFixed(1)} ${goldBottom}L${goldPoints[0][0].toFixed(1)} ${goldBottom}Z`, class: 'gold-area' }),
      svg('path', { d: linePath(goldPoints), class: 'gold-line' }),
    );

    const every = floors.length <= 12 ? 1 : compact ? 10 : 5;
    for (const f of floors) {
      if (f.n === 1 || f.n % every === 0) chart.append(svg('text', { x: x(f.n), y: total - 6, class: 'tick', 'text-anchor': 'middle' }, f.n));
    }

    const crosshair = svg('line', { y1: 0, y2: goldBottom, class: 'crosshair', visibility: 'hidden' });
    const hpDot = svg('circle', { r: 5, class: 'hover-dot', visibility: 'hidden' });
    const goldDot = svg('circle', { r: 4, class: 'hover-dot is-gold', visibility: 'hidden' });
    const hit = svg('rect', { x: PAD.left - 10, y: 0, width: innerWidth + 20, height: total, class: 'hit' });
    chart.append(crosshair, hpDot, goldDot, hit);

    plot.querySelector('svg')?.remove();
    plot.prepend(chart);
    geometry = { x, yHp, yGold, crosshair, hpDot, goldDot, width };
    wire(hit);
    if (active !== null) highlight(active);
  }

  function highlight(index) {
    if (!geometry) return;
    active = index;
    const f = floors[index];
    const { x, yHp, yGold, crosshair, hpDot, goldDot, width } = geometry;
    const px = x(f.n);
    crosshair.setAttribute('x1', px);
    crosshair.setAttribute('x2', px);
    hpDot.setAttribute('cx', px);
    hpDot.setAttribute('cy', yHp(f.hp));
    goldDot.setAttribute('cx', px);
    goldDot.setAttribute('cy', yGold(f.gold));
    [crosshair, hpDot, goldDot].forEach((el) => el.setAttribute('visibility', 'visible'));

    const hpDelta = f.hp - f.hpBefore;
    const goldDelta = index > 0 ? f.gold - floors[index - 1].gold : 0;
    tip.replaceChildren(
      h('div.chart-tip-head', null, h('strong', null, floorTitle(f)), h('span', null, `Floor ${f.n} · ${kindLabel(f)}`)),
      h('div.chart-tip-row', null, h('i.key-line.is-hp'), h('strong', null, `${f.hp}/${f.maxHp}`), h('span', null, hpDelta ? `HP (${signed(hpDelta)})` : 'HP')),
      h('div.chart-tip-row', null, h('i.key-line.is-gold'), h('strong', null, f.gold), h('span', null, goldDelta ? `Gold (${signed(goldDelta)})` : 'Gold')),
    );
    tip.hidden = false;
    const tipWidth = tip.offsetWidth;
    tip.style.left = `${Math.max(0, px + 14 + tipWidth > width ? px - tipWidth - 14 : px + 14)}px`;
  }

  function clearHighlight() {
    if (!geometry) return;
    active = null;
    [geometry.crosshair, geometry.hpDot, geometry.goldDot].forEach((el) => el.setAttribute('visibility', 'hidden'));
    tip.hidden = true;
  }

  function indexFromEvent(event) {
    const box = plot.getBoundingClientRect();
    const ratio = (event.clientX - box.left - PAD.left) / (geometry.width - PAD.left - PAD.right);
    return Math.max(0, Math.min(floors.length - 1, Math.round(ratio * (floors.length - 1))));
  }

  function wire(hit) {
    hit.addEventListener('pointermove', (e) => highlight(indexFromEvent(e)));
    hit.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') clearHighlight(); });
    // A mouse click jumps to the floor. On touch, the first tap reads a floor and tapping
    // the same floor again jumps to it, so the page never moves unexpectedly.
    let lastTouch = null;
    hit.addEventListener('click', (e) => {
      const index = indexFromEvent(e);
      if (e.pointerType !== 'touch' || lastTouch === index) {
        lastTouch = null;
        onSelect?.(floors[index].n);
      } else {
        lastTouch = index;
        highlight(index);
      }
    });
  }

  root.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const delta = e.key === 'ArrowRight' ? 1 : -1;
      const start = active ?? (delta > 0 ? -1 : floors.length);
      highlight(Math.max(0, Math.min(floors.length - 1, start + delta)));
    } else if (e.key === 'Enter' && active !== null) {
      onSelect?.(floors[active].n);
    } else if (e.key === 'Escape') {
      clearHighlight();
    }
  });
  root.addEventListener('blur', clearHighlight);

  new ResizeObserver(() => {
    if (plot.clientWidth && plot.clientWidth !== geometry?.width) draw();
  }).observe(plot);
  return root;
}
