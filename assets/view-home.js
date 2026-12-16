// History, the Runs section's first tab, #runs (rebuild-spec §3.1): every run and each character
// as a strip at the top (it also picks the character), then the win rate over time with every run
// as how it ended, and the runs themselves, paged, each drawn as a banner over the scene it ended
// in (runRow in view-shared.js). Beside them: how far runs get, the fights that ended the most,
// what losing decks lacked, and what wins do differently. Stats (view-stats.js) has the rest.
import { actGlances } from './act-glance.js';
import { AXES } from './build.js';
import { foeContext } from './foe-details.js';
import { choiceSeg, outcomeStrip, page as frame } from './kit.js';
import { lackCounts } from './needs.js';
import { OUTCOMES, outcomeKey, outcomeOf } from './outcomes.js';
import { peekName } from './peek.js';
import { eventHref, monsterHref, needHref } from './routes.js';
import { countable, funnel, headline, nemeses, rollingWinRate, winsVersusLosses } from './stats.js';
import { dateLabel, h, icon, percent, plural, svg } from './ui.js';
import { hardestRows } from './view-characters.js';
import { memory, namer, runRow } from './view-shared.js';
import { runsHead, runsStrip } from './view-stats.js';

const PAGE_SIZE = 10;
const WINDOW = 10;
// All, then the three outcomes (see outcomes.js).
const RESULTS = [{ key: '', label: 'All' }, ...OUTCOMES];
// Wins against losses on these yardsticks (stats.js winsVersusLosses), in this order.
const VERSUS = ['removals', 'upgraded', 'dmgPerFloor', 'goldSpent'];

const matchesResult = (run, result) => !result || outcomeKey(run) === result;

// Set when a page link is clicked, so the new page opens at the top of the list.
let scrollToList = false;

function linkTo(state, change) {
  const next = { ...state, page: 1, ...change };
  return `#runs${next.char ? `--char-${next.char}` : ''}${next.result ? `--result-${next.result}` : ''}${next.page > 1 ? `--page-${next.page}` : ''}`;
}

// A section of the main column, or of the side: a quiet label, anything beside it, then the body.
const mainSec = (id, label, aside, ...body) => h('section.detail-sec', { id },
  h('div.sec-head', null, h('h2.label', null, label), aside), body);
const sideSec = (id, title, ...body) => h('section.side-sec', { id }, h('h3.side-title', null, title), body);

// ---- Progress ------------------------------------------------------------------------------------

// The win rate of the ten runs up to each run, as a gold line over every run in the order played
// (each a mark coloured by how it ended), with the all-time rate dashed across. Pointing anywhere
// names that run; a click opens it.
function progress(runs, names) {
  const ordered = [...countable(runs)].sort((a, b) => a.start - b.start);
  if (ordered.length < 2) return null;
  const n = ordered.length;
  const overall = headline(ordered).winRate;
  const rolling = n >= WINDOW ? rollingWinRate(ordered, WINDOW) : [];
  const rateAt = new Map(rolling.map((p) => [p.index - 1, p.share]));
  const x = (i) => ((i + 0.5) / n) * 1000;
  const y = (share) => 100 - share * 100;
  const line = rolling.map((p, k) => `${k ? 'L' : 'M'}${x(p.index - 1).toFixed(1)},${y(p.share).toFixed(2)}`).join('');
  const area = rolling.length ? `${line}L${x(rolling.at(-1).index - 1).toFixed(1)},100L${x(rolling[0].index - 1).toFixed(1)},100Z` : '';
  const ticks = [0, 0.5, 1];
  // The area under the line fades from gold at its peak to clear at the baseline. The stops take
  // the gold token, and .trend-area's opacity (home.css) sets how strong the top is.
  const fill = svg('defs', null,
    svg('linearGradient', { id: 'trend-fill', x1: 0, y1: 0, x2: 0, y2: 1 },
      svg('stop', { offset: 0, style: 'stop-color: var(--gold)' }),
      svg('stop', { offset: 1, style: 'stop-color: var(--gold); stop-opacity: 0' })));
  const plotSvg = svg('svg', { class: 'trend-svg', viewBox: '0 0 1000 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' },
    fill,
    ticks.map((t) => svg('line', { class: 'trend-grid', x1: 0, x2: 1000, y1: y(t), y2: y(t), 'vector-effect': 'non-scaling-stroke' })),
    svg('line', { class: 'trend-avg', x1: 0, x2: 1000, y1: y(overall), y2: y(overall), 'vector-effect': 'non-scaling-stroke' }),
    area ? svg('path', { class: 'trend-area', d: area, style: 'fill: url(#trend-fill)' }) : null,
    line ? svg('path', { class: 'trend-line', d: line, 'vector-effect': 'non-scaling-stroke' }) : null);
  const end = rolling.at(-1);

  const strip = outcomeStrip(ordered.map((r) => ({ outcome: outcomeKey(r), title: `${dateLabel(r.start)} · ${names.character(r.character)} · ${outcomeOf(r).label}` })));
  strip.classList.add('is-lg');
  const marks = [...strip.children];
  const cross = h('div.trend-cross', { hidden: true });
  const dot = h('div.trend-dot', { hidden: true });
  const tip = h('div.trend-tip', { hidden: true });
  let lit = null;
  const plot = h('div.trend-plot', {
    role: 'img',
    'aria-label': `Win rate over ${n} runs${end ? `: ${percent(end.share)} over the last ${WINDOW}` : ''}, ${percent(overall)} all time`,
    onpointermove: (e) => {
      const box = plot.getBoundingClientRect();
      const i = Math.min(n - 1, Math.max(0, Math.floor(((e.clientX - box.left) / box.width) * n)));
      const r = ordered[i];
      const left = `${x(i) / 10}%`;
      cross.style.left = left;
      cross.hidden = false;
      dot.hidden = !rateAt.has(i);
      if (rateAt.has(i)) dot.style.cssText = `left:${left};top:${y(rateAt.get(i))}%`;
      tip.replaceChildren(h('b', null, rateAt.has(i) ? percent(rateAt.get(i)) : outcomeOf(r).label),
        h('span', null, [dateLabel(r.start), names.character(r.character), rateAt.has(i) ? outcomeOf(r).label : null].filter(Boolean).join(' · ')));
      tip.hidden = false;
      tip.style.left = left;
      tip.classList.toggle('is-flip', x(i) > 700);
      lit?.classList.remove('is-lit');
      lit = marks[i];
      lit.classList.add('is-lit');
      plot.dataset.run = r.id;
    },
    onpointerleave: () => {
      cross.hidden = true;
      dot.hidden = true;
      tip.hidden = true;
      lit?.classList.remove('is-lit');
      lit = null;
      delete plot.dataset.run;
    },
    onclick: () => { if (plot.dataset.run) location.hash = `#run-${plot.dataset.run}`; },
  },
  plotSvg,
  ticks.map((t) => h('span.trend-y', { style: `top:${y(t)}%` }, percent(t))),
  end ? h('span.trend-end', { style: `left:${x(end.index - 1) / 10}%;top:${y(end.share)}%`, title: `Last ${WINDOW}: ${percent(end.share)}` }) : null,
  cross, dot, tip);

  // The all-time rate is the big number in the strip above, so the dashed line is only named here.
  // The marks' colours are keyed by the result filter right under the chart.
  return mainSec('progress', 'Progress',
    h('span.sec-aside', { title: `All time: ${percent(overall)}` }, rolling.length ? `win rate over the last ${WINDOW} runs · ` : '', '– – all time'),
    h('div.trend-chart', null, plot, strip,
      h('div.trend-x', null, h('span', null, dateLabel(ordered[0].start)), h('span', null, dateLabel(ordered.at(-1).start)))));
}

// ---- The runs ------------------------------------------------------------------------------------

function pagination(state, total) {
  const pages = Math.ceil(total / PAGE_SIZE);
  if (pages <= 1) return null;
  const go = () => { scrollToList = true; };
  const link = (page, label, aria) => h('a.page-btn', {
    href: linkTo(state, { char: state.char, result: state.result, page }),
    'aria-current': page === state.page ? 'page' : null,
    'aria-label': aria ?? `Page ${page}`,
    onclick: go,
  }, label);
  const numbers = [];
  for (let p = 1; p <= pages; p++) {
    if (p === 1 || p === pages || Math.abs(p - state.page) <= 1) numbers.push(link(p, String(p)));
    else if (numbers.at(-1)?.tagName !== 'SPAN') numbers.push(h('span.page-gap', null, '…'));
  }
  return h('nav.pagination', { 'aria-label': 'Pages' },
    state.page > 1 ? link(state.page - 1, icon('back', 16), 'Previous page') : h('span.page-btn.is-off', null, icon('back', 16)),
    numbers,
    state.page < pages ? link(state.page + 1, icon('arrow', 16), 'Next page') : h('span.page-btn.is-off', null, icon('arrow', 16)),
  );
}

// ---- The side ------------------------------------------------------------------------------------

// How far runs get: Act 2, Act 3 and the Act 3 boss as a glance, each its name, one figure (its
// share of all runs) and a bar that long, split by how those runs went on: the part that reached
// the next stage, and in the outcome colours the part that ended before it (red), or at the boss
// the part that won (green) and the part it beat (amber). The counts, and what ended those runs,
// are in the stage's peek. No "Started 100%" row; no Won row, because the strip's big number is
// the win rate; Act 1's losses are the gap after the Act 2 bar.
function funnelRows(runs, names, state) {
  const stages = funnel(runs);
  const all = stages[0].n;
  const w = (n) => `--w:${all ? ((n / all) * 100).toFixed(1) : 0}%`;
  return h('div.funnel', null, stages.map((s, i) => {
    if (s.key === 'all' || s.key === 'win') return null;
    const next = stages[i + 1];
    const atBoss = s.key === 'boss';
    const row = h(`div.funnel-row.is-${s.key}`);
    row.append(
      h('span.funnel-label', null, peekName(s.label, row, () => stagePeek(s, next, all, names, state), { by: 'row' })),
      h('span.funnel-bar', { 'aria-hidden': 'true' },
        h(atBoss ? 'i.is-win' : 'i.is-on', { style: w(next.n) }),
        h(atBoss ? 'i.is-boss' : 'i.is-early', { style: w(next.ended) })),
      h('span.funnel-n', null, h('b', null, percent(s.n / all))));
    return row;
  }));
}

// Where the runs that got to a stage ended before the next one.
const ENDED_WHERE = { act2: 'in Act 2', act3: 'in Act 3', boss: 'to the Act 3 boss' };

// A funnel stage's peek: how many runs got there, how many of them ended before the next stage
// (and, at the boss, how many won), and for Acts 2 and 3 the fights or events that ended them
// most, each a link to its page. The boss stage leads to the list of runs it ended instead: its
// killers are the "Killed you most" list below.
function stagePeek(s, next, all, names, state) {
  const atBoss = s.key === 'boss';
  const counts = new Map();
  for (const r of atBoss ? [] : next.lost) {
    if (!r.killedBy) continue;
    const key = `${r.killedBy.kind}:${r.killedBy.id}`;
    const entry = counts.get(key) ?? { ...r.killedBy, n: 0 };
    entry.n += 1;
    counts.set(key, entry);
  }
  const killers = [...counts.values()].sort((a, b) => b.n - a.n || a.id.localeCompare(b.id)).slice(0, 3);
  return {
    name: s.label,
    kicker: `${s.n} of ${plural(all, 'run')}`,
    body: [
      atBoss && next.n ? h('p.peek-line', null, h('b', null, String(next.n)), ' of them won') : null,
      h('p.peek-line', null, h('b', null, String(next.ended)), ` of them lost ${ENDED_WHERE[s.key]}`,
        next.abandoned ? `, ${next.abandoned} by abandoning` : null),
      killers.length ? h('div.peek-links', null, h('span.peek-label', null, 'Ended most by'),
        killers.map((k) => h('a.go', { href: k.kind === 'event' ? eventHref(k.id) : monsterHref(k.id, { char: state.char }) },
          `${names.killer(k)} ×${k.n}`))) : null,
    ],
    href: atBoss && next.ended ? linkTo(state, { result: 'boss' }) : null,
    go: 'Runs lost to the boss →',
  };
}

// What losing decks lacked: each need, how many of the losses were short on it, and a link to its
// group on Discoveries. The number of losses is said once, in the heading (lackTitle).
function lackRows(lack, char) {
  return h('div.need-rows', null, AXES.map((a) => {
    const n = lack.counts[a.key] ?? 0;
    return h('a.need-row', { href: needHref(a.key, char), title: `${n} of ${plural(lack.losses, 'loss', 'losses')} died with a deck short on ${a.label.toLowerCase()}` },
      h(`span.test-dot.t-${a.key}`),
      h('span.need-name', null, a.label),
      h('span.need-track', null, h('i', { style: `width:${((n / lack.losses) * 100).toFixed(1)}%` })),
      h('b.need-n', null, n));
  }));
}

// Wins against losses among the runs that reached Act 3, so run length doesn't decide it: each
// yardstick a dumbbell, the loss and the win at either end.
function versusRows(runs) {
  const { wins, losses, rows } = winsVersusLosses(runs);
  if (wins < 3 || losses < 3) return null;
  const shown = VERSUS.map((k) => rows.find((r) => r.key === k)).filter((r) => r && r.win != null && r.loss != null);
  if (!shown.length) return null;
  const fmt = (v, digits) => v.toFixed(digits);
  return [
    h('div.sp-keys', { title: 'Only runs that reached Act 3, so run length does not decide it' },
      h('span.sp-key', null, h('i.is-win'), plural(wins, 'win')), h('span.sp-key', null, h('i.is-early'), plural(losses, 'loss', 'losses'))),
    h('div.diff-rows', null, shown.map((r) => {
      const top = Math.max(r.win, r.loss, 0.01) * 1.12;
      const at = (v) => `${((v / top) * 100).toFixed(1)}%`;
      return h('div.diff-row', { title: `${r.label}: ${fmt(r.win, r.digits)} in wins, ${fmt(r.loss, r.digits)} in losses` },
        h('span.diff-name', null, r.label),
        h('span.diff-track', null,
          h('i.diff-span', { style: `left:${at(Math.min(r.win, r.loss))};right:calc(100% - ${at(Math.max(r.win, r.loss))})` }),
          h('i.diff-dot.is-early', { style: `left:${at(r.loss)}` }),
          h('i.diff-dot.is-win', { style: `left:${at(r.win)}` })),
        h('span.diff-vals', null, h('b', null, fmt(r.win, r.digits)), h('span', null, fmt(r.loss, r.digits))));
    })),
  ];
}

// ---- The page ------------------------------------------------------------------------------------

export function renderOverview(store, params = new URLSearchParams()) {
  const { index, catalog } = store;
  const names = namer(catalog);
  const all = index.runs;
  const char = all.some((r) => r.character === params.get('char')) ? params.get('char') : '';
  const result = RESULTS.some((r) => r.key === params.get('result')) ? params.get('result') : '';
  const scoped = char ? all.filter((r) => r.character === char) : all;
  const listed = scoped.filter((r) => matchesResult(r, result));
  const pages = Math.max(1, Math.ceil(listed.length / PAGE_SIZE));
  const page = Math.min(Math.max(1, Number(params.get('page')) || 1), pages);
  const state = { char, result, page };
  memory.listHash = linkTo(state, state);
  // One URL per view (old #overview links, a bare address and out-of-range pages all land here),
  // so "back" from a run can find where you were.
  if (location.hash !== memory.listHash) history.replaceState(null, '', memory.listHash);
  const strip = runsStrip(all, char, (c) => linkTo(state, { char: c, result: '' }), names);

  if (!all.length) {
    return {
      nav: 'runs',
      title: 'Runs',
      content: frame({
        head: runsHead('history', ''),
        tools: strip,
        body: h('p.empty.is-page', null, 'No runs yet. Sync from the phone to fill this in.'),
      }),
    };
  }

  const showAscension = new Set(all.map((r) => r.ascension)).size > 1;
  // Each run's act bars open onto their act's HP line (act-glance.js).
  const glances = actGlances(store);
  // Results as one segment: an icon and a short word each, coloured by tone. A choice with no
  // runs for this character is dimmed.
  const resultSeg = choiceSeg('Result', result, RESULTS.map((r) => ({
    value: r.key,
    face: r.icon ? [icon(r.icon, 14), r.label] : r.label,
    title: r.about ?? null,
    empty: r.key !== '' && !scoped.some((run) => matchesResult(run, r.key)),
    cls: r.tone ? `.has-color.tone-${r.tone}` : '',
  })), (key) => linkTo(state, { result: key }));
  // How many runs the list holds, only once a result narrows it: unfiltered, the strip says it.
  const list = mainSec('runs-list', 'Runs', [resultSeg, result ? h('span.sec-aside', null, plural(listed.length, 'run')) : null],
    listed.length
      ? h('div.run-list', null, listed.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((r) => runRow(r, catalog, { showAscension, glances })))
      : h('p.empty.is-list', null, 'No runs match.'),
    pagination(state, listed.length));

  const killers = nemeses(scoped).slice(0, 4);
  const lack = lackCounts(all, char);
  const versus = versusRows(scoped);
  const side = [
    scoped.length ? sideSec('how-far', 'How far runs get', funnelRows(scoped, names, state)) : null,
    killers.length ? sideSec('killed-you', 'Killed you most', hardestRows(killers, foeContext(store, char), char)) : null,
    lack.losses ? sideSec('lacked', `${lack.losses} losing ${lack.losses === 1 ? 'deck' : 'decks'} lacked`, lackRows(lack, char)) : null,
    versus ? sideSec('versus', 'Wins vs losses', versus) : null,
  ].filter(Boolean);

  return {
    nav: 'runs',
    title: 'Runs',
    mounted: () => {
      if (scrollToList && list.getBoundingClientRect().top < 0) list.scrollIntoView({ block: 'start' });
      scrollToList = false;
    },
    content: frame({
      head: runsHead('history', char),
      tools: strip,
      body: h('div.detail-cols', null,
        h('div.detail-main', null, progress(scoped, names), list),
        side.length ? h('aside.detail-side', null, side) : null),
    }),
  };
}
