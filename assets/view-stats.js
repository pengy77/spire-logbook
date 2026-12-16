// The Runs section's second tab: what your runs add up to and History doesn't show (rebuild-spec
// §3.2), so each number appears once. Where runs end, the cards you always take or skip (one
// character at a time), a few habits and the lifetime totals. The section's head and its
// character strip, shared with History (view-home.js), are here too.
import { cssUrl, src } from './art.js';
import { characterRecord } from './characters.js';
import { collectCards } from './collection-stats.js';
import { nodeArt, outcomeStrip, page, pageHead, stat, tally } from './kit.js';
import { outcomeKey } from './outcomes.js';
import { cardView } from './pieces.js';
import { cardHref, monsterHref } from './routes.js';
import { CHARACTERS, countable, deathSpots, headline, whereRunsEnd } from './stats.js';
import { characterClass, h, icon, percent, plural, toggled } from './ui.js';
import { actShare, memory, namer } from './view-shared.js';

const STARTERS = /^(STRIKE|DEFEND)_/;

// ---- The section's head, shared with the History tab ------------------------------------

const charIn = (hash) => hash.match(/--char-([A-Za-z0-9_]+)/)?.[1] ?? '';
const statsHref = (char) => `#stats${char ? `--char-${char}` : ''}`;

// "Runs" with its two tabs. The picked character goes with you between them, and History
// comes back to the filters and page you left when the character is the same.
export function runsHead(tab, char) {
  const history = charIn(memory.listHash) === char ? memory.listHash : `#runs${char ? `--char-${char}` : ''}`;
  return pageHead('Runs', [
    { href: history, label: 'History', on: tab === 'history' },
    { href: statsHref(char), label: 'Stats', on: tab === 'stats' },
  ]);
}

// Every run, then each character as its portrait: the win rate, how many runs it is out of, and
// how the last ten runs ended. The wins are the rate's other half, so they are only in the
// tooltip. Tapping a character picks it for the whole section; tapping it again, or Every run,
// clears it. link(char): the address with that character picked ('' for none).
export function runsStrip(runs, char, link, names) {
  const every = headline(runs);
  const last = (strip) => outcomeStrip(strip.slice(-10));
  const everyStrip = [...countable(runs)].sort((a, b) => a.start - b.start).map((r) => ({ id: r.id, outcome: outcomeKey(r) }));
  const nav = h('nav.runs-strip', { 'aria-label': 'Character' },
    h(`a.runs-all${char ? '' : '.is-on'}`, { href: link(''), 'aria-current': char ? null : 'true', title: every.runs ? `Won ${every.wins} of ${every.runs}` : null },
      h('span.label', null, 'Every run'),
      h('b.runs-rate', null, every.runs ? percent(every.winRate) : '–'),
      h('span.runs-record', null, every.runs ? plural(every.runs, 'run') : 'No runs yet'),
      every.runs ? last(everyStrip) : null),
    CHARACTERS.map((c) => {
      const rec = characterRecord(runs, c);
      const name = names.character(c);
      const cls = `${characterClass(c)}${char === c ? '.is-on' : char ? '.is-off' : ''}`;
      if (!rec.runs) {
        return h(`div.runs-char.is-none.${cls}`, { style: `--portrait:${cssUrl(src.portrait(c))}` },
          h('b.runs-rate', null, '–'), h('span.runs-record', null, h('b', null, name), h('span', null, 'No runs yet')));
      }
      return h(`a.runs-char.${cls}`, {
        href: link(toggled(char, c)), 'aria-current': char === c ? 'true' : null,
        title: `${name}: won ${rec.wins} of ${rec.runs}`, style: `--portrait:${cssUrl(src.portrait(c))}`,
      },
      h('b.runs-rate', null, percent(rec.winRate)),
      h('span.runs-record', null, h('b', null, name), h('span', null, plural(rec.runs, 'run'))),
      last(rec.strip));
    }));
  // On a phone the strip scrolls sideways: once it is on the page, bring the picked character
  // into view, centred where it can be, moving only the strip and never the page.
  if (char) {
    requestAnimationFrame(() => {
      const picked = nav.querySelector('.is-on');
      if (!nav.isConnected || !picked || nav.scrollWidth <= nav.clientWidth) return;
      const box = nav.getBoundingClientRect();
      const at = picked.getBoundingClientRect();
      nav.scrollLeft += at.left - box.left - (box.width - at.width) / 2;
    });
  }
  return nav;
}

// ---- Pieces --------------------------------------------------------------------------------

// One panel: a quiet label, anything that sits beside it (a legend), then its body.
function panel(title, { cls = '', aside = null } = {}, ...body) {
  return h(`section.sp${cls}`, null, h('div.sp-head', null, h('h2.label', null, title), aside), body);
}

// The answer a panel opens with, in words; the picture under it carries the numbers.
const lead = (value) => h('div.sp-lead', null, h('b', null, value));

// ---- Where runs end ------------------------------------------------------------------------

// Each act is a stretch of floors with a bar wherever runs ended, taller where more did, and
// every boss loss in the act as one bar at its end, topped with the boss that ended the most.
// The stretch with the most losses is the bright one and the answer at the top, so the words
// and the picture agree. The answer is only its name: its count is on its bar.
function wallsPanel(runs, names) {
  const losses = countable(runs).filter((r) => !r.win && !r.abandoned);
  if (losses.length < 3) return null;
  const spots = deathSpots(runs);
  const zones = whereRunsEnd(runs);
  const top = [...zones].sort((a, b) => b.n - a.n || b.order - a.order)[0];
  const tallest = Math.max(...spots.map((s) => s.n));
  const count = (k) => zones.find((z) => z.key === k)?.n ?? 0;

  const bar = (s) => {
    const killers = [...s.killers].sort((a, b) => b[1] - a[1]);
    const boss = killers[0]?.[0];
    const title = s.boss
      ? `${s.zone}: ${plural(s.n, 'loss', 'losses')} (${killers.map(([node, k]) => `${names.encounter(node.toUpperCase())} ${k}`).join(', ')})`
      : `Floor ${s.floor}: ${plural(s.n, 'loss', 'losses')}`;
    const labelled = s.boss || (s.n >= 3 && s.n >= tallest * 0.3);
    const left = s.boss ? 95 : 3 + Math.min(1, actShare(s.floor, s.act)) * 83;
    return h(`${s.boss && boss ? 'a' : 'span'}.wall-bar${s.boss ? '.is-boss' : ''}${s.zone === top.key ? '.is-wall' : ''}`, {
      href: s.boss && boss ? monsterHref(boss.toUpperCase()) : null,
      style: `left:${left.toFixed(1)}%;height:${Math.round((s.n / tallest) * 100)}%`,
      title,
    }, labelled ? h('span.wall-label', null, s.boss ? nodeArt(boss ?? 'boss', null, { size: 'sm' }) : null, h('b', null, s.n)) : null);
  };

  const acts = [0, 1, 2].map((act) => {
    const onWay = count(`Act ${act + 1}`);
    const atBoss = count(`Act ${act + 1} boss`);
    return h('div.walls-act', null,
      h('div.walls-plot', null, h('div.walls-bars', null, spots.filter((s) => s.act === act).map(bar))),
      h('div.walls-foot', { title: `${plural(onWay, 'loss', 'losses')} on the way, ${atBoss} at the boss` },
        h('span', null, `Act ${act + 1}`), h('b', null, onWay + atBoss)));
  });

  return panel('Where runs end', { cls: '.is-6' },
    lead(top.key),
    h('div.walls', { role: 'img', 'aria-label': zones.map((z) => `${z.key}: ${z.n}`).join(', ') }, acts));
}

// ---- Cards you always take, or never ---------------------------------------------------------

// A character's go-to picks and the cards it keeps passing on. Starters are left out.
function cardsPanels(runs, catalog, char) {
  if (!char) return [];
  const cards = collectCards(runs).filter((c) => !STARTERS.test(c.id));
  const taken = cards.filter((c) => c.took >= 2).sort((a, b) => b.took - a.took || b.took / b.seen - a.took / a.seen).slice(0, 5);
  const skipped = cards.filter((c) => c.refused >= 3).sort((a, b) => b.refused - a.refused || a.took / a.seen - b.took / b.seen).slice(0, 5);
  const row = (list, state) => h('div.pick-row', null, list.map((c) => h('a.pick', { href: cardHref(c.id) },
    cardView({ id: c.id }, catalog, { size: 'xs', state }), tally(c.took, c.refused))));
  return [
    taken.length ? panel('Go-to picks', { cls: '.is-3' }, row(taken, null)) : null,
    skipped.length ? panel('Always skipped', { cls: '.is-3' }, row(skipped, 'shelf')) : null,
  ];
}

// ---- Habits ----------------------------------------------------------------------------------

function habit(glyph, value, label, title) {
  return h('div.habit', { title }, h('span.habit-icon', null, icon(glyph, 22)), stat(value, label));
}

function habitsPanel(runs) {
  const decided = countable(runs).filter((r) => !r.abandoned);
  const losses = decided.filter((r) => !r.win);
  const wins = decided.filter((r) => r.win);
  const items = [];
  if (losses.length >= 3) {
    const potions = losses.filter((r) => r.potionsLeft > 0).length;
    const gold = losses.filter((r) => r.lastShopGold >= 100).length;
    // A habit you don't have says nothing, so it is left out.
    if (potions) items.push(habit('potion', percent(potions / losses.length), 'Lost with a potion left', `${potions} of ${losses.length} losses ended with a potion unused`));
    if (gold) items.push(habit('gold', percent(gold / losses.length), 'Lost with 100+ gold', `In ${gold} of ${losses.length} losses you left your last shop with 100 gold or more`));
  }
  const picks = decided.reduce((sum, r) => sum + (r.picks ?? 0), 0);
  const skips = decided.reduce((sum, r) => sum + (r.skips ?? 0), 0);
  if (picks + skips >= 10) items.push(habit('cards', percent(skips / (picks + skips)), 'Card rewards skipped', `Skipped ${skips} of ${picks + skips} card rewards`));
  if (wins.length >= 3) {
    const low = wins.reduce((sum, r) => sum + (r.lowestShare ?? 0), 0) / wins.length;
    items.push(habit('heart', `${Math.round(low)}%`, 'Lowest HP in a win', `On average a win dipped to ${Math.round(low)}% HP at its lowest`));
  }
  return items.length ? panel('Habits', { cls: '.is-6' }, h('div.habits', null, items)) : null;
}

// ---- Lifetime --------------------------------------------------------------------------------

function lifetimePanel(runs) {
  const t = headline(runs);
  if (!t.runs) return null;
  const num = (v) => v.toLocaleString();
  const hours = t.playtime / 3600;
  return panel('Lifetime', { cls: '.is-6' }, h('div.life', null,
    stat(hours >= 10 ? `${Math.round(hours)}h` : `${hours.toFixed(1)}h`, 'Played'),
    stat(num(t.floors), 'Floors climbed'),
    stat(num(t.elites), 'Elites fought'),
    stat(num(t.bosses), 'Bosses fought'),
    t.wins ? stat(t.bestStreak, 'Best win streak') : null,
    t.fastestWin != null ? stat(fastest(t.fastestWin), 'Fastest win') : null,
  ));
}

const fastest = (seconds) => {
  const m = Math.round(seconds / 60);
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`;
};

// ---- The page ------------------------------------------------------------------------------

// Two panels side by side; when one has nothing to show, the other takes the row.
function pair(a, b) {
  if (a && !b) a.classList.add('is-6');
  if (b && !a) b.classList.add('is-6');
  return [a, b];
}

export function renderStats(store, params = new URLSearchParams()) {
  const { index, catalog } = store;
  const names = namer(catalog);
  const all = index.runs;
  const char = all.some((r) => r.character === params.get('char')) ? params.get('char') : '';
  if (location.hash !== statsHref(char)) history.replaceState(null, '', statsHref(char));
  const runs = char ? all.filter((r) => r.character === char) : all;

  const panels = [
    wallsPanel(runs, names),
    ...pair(...cardsPanels(runs, catalog, char)),
    habitsPanel(runs),
    lifetimePanel(runs),
  ].filter(Boolean);

  return {
    nav: 'runs',
    title: 'Stats',
    content: page({
      head: runsHead('stats', char),
      tools: runsStrip(all, char, statsHref, names),
      body: panels.length ? h('div.sp-grid', null, panels) : h('p.empty.is-page', null, 'Not enough runs yet.'),
    }),
  };
}
