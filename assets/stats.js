// Everything the Runs section (History and Stats) shows is computed here from the run index,
// so filters always produce numbers that agree with each other.

import { CHARACTERS } from './order.js';
import { reachedFinalBoss } from './outcomes.js';

// Characters in the game's order (order.js), also here for the pages that ask stats.js.
export { CHARACTERS };

export const GATES = { trend: 10, patterns: 5, compare: 3, winRates: 10, perItem: 3 };

// Custom-mode runs use altered rules, so they are listed but left out of the statistics.
export const countable = (runs) => runs.filter((r) => r.mode !== 'custom');
export const isTrivial = (r) => r.abandoned && r.floor <= 3;
const finished = (runs) => runs.filter((r) => !r.abandoned);

// Got as far as the Act 3 boss: every win, and every run that ended in an Act 3 boss fight, the
// same runs whereRunsEnd files under "Act 3 boss". Defined with the three outcomes.
export { reachedFinalBoss };

const avg = (values) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null);

export function headline(allRuns) {
  const runs = countable(allRuns);
  const wins = runs.filter((r) => r.win);
  const abandoned = runs.filter((r) => r.abandoned);
  const decided = finished(runs);
  const chronological = [...runs].sort((a, b) => a.start - b.start);

  let best = 0;
  let streak = 0;
  for (const r of chronological) {
    streak = r.win ? streak + 1 : 0;
    best = Math.max(best, streak);
  }
  const ascensionsWon = wins.map((r) => r.ascension);
  const reached = runs.filter(reachedFinalBoss).length;
  return {
    runs: runs.length,
    wins: wins.length,
    losses: runs.length - wins.length,
    abandoned: abandoned.length,
    winRate: runs.length ? wins.length / runs.length : null,
    reachedBoss: reached,
    bossRate: runs.length ? reached / runs.length : null,
    decidedWinRate: decided.length ? wins.length / decided.length : null,
    bestStreak: best,
    currentStreak: streak,
    fastestWin: wins.length ? Math.min(...wins.map((r) => r.runTime)) : null,
    highestWin: ascensionsWon.length ? Math.max(...ascensionsWon) : null,
    playtime: runs.reduce((sum, r) => sum + r.runTime, 0),
    floors: runs.reduce((sum, r) => sum + r.floor, 0),
    elites: runs.reduce((sum, r) => sum + r.elites, 0),
    bosses: runs.reduce((sum, r) => sum + r.bosses, 0),
    excluded: allRuns.length - runs.length,
  };
}

export function byCharacter(allRuns) {
  const runs = countable(allRuns);
  const ids = [...CHARACTERS, ...new Set(runs.map((r) => r.character).filter((c) => !CHARACTERS.includes(c)))];
  return ids.map((id) => {
    const own = runs.filter((r) => r.character === id);
    const wins = own.filter((r) => r.win);
    const reached = own.filter(reachedFinalBoss).length;
    return {
      id,
      runs: own.length,
      wins: wins.length,
      losses: own.length - wins.length,
      winRate: own.length ? wins.length / own.length : null,
      reachedBoss: reached,
      bossRate: own.length ? reached / own.length : null,
      avgFloor: avg(own.map((r) => r.floor)),
      fastest: wins.length ? Math.min(...wins.map((r) => r.runTime)) : null,
    };
  });
}

export function rollingWinRate(allRuns, windowSize = 10) {
  const runs = [...countable(allRuns)].sort((a, b) => a.start - b.start);
  const points = [];
  for (let i = windowSize - 1; i < runs.length; i++) {
    const slice = runs.slice(i - windowSize + 1, i + 1);
    points.push({ index: i + 1, id: runs[i].id, share: slice.filter((r) => r.win).length / windowSize, start: runs[i].start });
  }
  return points;
}

// How far runs get, for History's funnel: every run, then those that reached Act 2, Act 3 and
// the Act 3 boss, then the wins. An abandoned run counts where it stopped, as in outcomes.js. Each
// stage says how many runs ended on the way to it (ended), split into died and abandoned, and
// which runs those were (lost), for the stage's peek. lastAct counts from 0 (Act 1).
export function funnel(allRuns, character = '') {
  const runs = countable(allRuns).filter((r) => !character || r.character === character);
  const reach = (act) => (r) => r.win || r.lastAct >= act - 1;
  const stages = [
    { key: 'all', label: 'Started', runs },
    { key: 'act2', label: 'Reached Act 2', runs: runs.filter(reach(2)) },
    { key: 'act3', label: 'Reached Act 3', runs: runs.filter(reach(3)) },
    { key: 'boss', label: 'Act 3 boss', runs: runs.filter(reachedFinalBoss) },
    { key: 'win', label: 'Won', runs: runs.filter((r) => r.win) },
  ];
  return stages.map(({ key, label, runs: here }, i) => {
    const gone = i ? stages[i - 1].runs.filter((r) => !here.includes(r)) : [];
    const abandoned = gone.filter((r) => r.abandoned).length;
    return { key, label, n: here.length, ended: gone.length, died: gone.length - abandoned, abandoned, lost: gone };
  });
}

export function whereRunsEnd(allRuns) {
  const losses = finished(countable(allRuns)).filter((r) => !r.win);
  const groups = new Map();
  const add = (key, order, run) => {
    const entry = groups.get(key) ?? { key, order, n: 0, runs: [] };
    entry.n += 1;
    entry.runs.push(run.id);
    groups.set(key, entry);
  };
  for (const r of losses) {
    const act = r.lastAct + 1;
    const boss = r.fights.at(-1)?.kind === 'boss';
    add(boss ? `Act ${act} boss` : `Act ${act}`, act * 2 + (boss ? 1 : 0), r);
  }
  return [...groups.values()].sort((a, b) => a.order - b.order);
}

// Where losses happen along the climb, one spot per floor, except that every boss loss in an
// act is one spot: Act 3's two bosses sit on floors 48 and 49 but are one wall. `zone` matches
// whereRunsEnd's keys, and `killers` counts the map node each loss ended on.
export function deathSpots(allRuns) {
  const losses = finished(countable(allRuns)).filter((r) => !r.win);
  const spots = new Map();
  for (const r of losses) {
    const boss = r.fights.at(-1)?.kind === 'boss';
    const key = boss ? `${r.lastAct}:boss` : `${r.lastAct}:${r.floor}`;
    const spot = spots.get(key) ?? { key, act: r.lastAct, floor: r.floor, boss, zone: `Act ${r.lastAct + 1}${boss ? ' boss' : ''}`, n: 0, killers: new Map(), runs: [] };
    spot.n += 1;
    spot.floor = Math.max(spot.floor, r.floor);
    spot.runs.push(r.id);
    const node = r.route?.at(-1) ?? r.killedBy?.id?.toLowerCase();
    if (node) spot.killers.set(node, (spot.killers.get(node) ?? 0) + 1);
    spots.set(key, spot);
  }
  return [...spots.values()].sort((a, b) => a.act - b.act || a.boss - b.boss || a.floor - b.floor);
}

// The last few results, oldest first, and the streak the newest run is on (wins or losses).
export function recentForm(allRuns, size = 10) {
  const newest = [...countable(allRuns)].sort((a, b) => b.start - a.start);
  let n = 0;
  for (const r of newest) {
    if (r.win !== newest[0].win) break;
    n += 1;
  }
  return { recent: newest.slice(0, size).reverse(), streak: { win: Boolean(newest[0]?.win), n } };
}

export function nemeses(allRuns) {
  const runs = countable(allRuns);
  const counts = new Map();
  for (const r of finished(runs)) {
    if (r.win || !r.killedBy) continue;
    const key = `${r.killedBy.kind}:${r.killedBy.id}`;
    const entry = counts.get(key) ?? { ...r.killedBy, kills: 0, faced: 0 };
    entry.kills += 1;
    counts.set(key, entry);
  }
  for (const r of runs) {
    for (const f of r.fights) {
      const entry = counts.get(`encounter:${f.id}`);
      if (entry) entry.faced += 1;
    }
  }
  return [...counts.values()].sort((a, b) => b.kills - a.kills || a.id.localeCompare(b.id));
}

export function fightTable(allRuns) {
  const rows = new Map();
  for (const r of countable(allRuns)) {
    for (const f of r.fights) {
      const row = rows.get(f.id) ?? { id: f.id, kind: f.kind, n: 0, dmg: 0, share: 0, turns: 0, worst: 0 };
      row.n += 1;
      row.dmg += f.dmg;
      row.share += f.share;
      row.turns += f.turns;
      row.worst = Math.max(row.worst, f.dmg);
      rows.set(f.id, row);
    }
  }
  return [...rows.values()]
    .map((row) => ({ ...row, avgDmg: row.dmg / row.n, avgShare: row.share / row.n, avgTurns: row.turns / row.n }))
    .sort((a, b) => b.avgDmg - a.avgDmg);
}

function itemTable(runs, readItems, baseRate) {
  const rows = new Map();
  const row = (id) => {
    if (!rows.has(id)) rows.set(id, { id, picked: 0, skipped: 0, runs: 0, wins: 0 });
    return rows.get(id);
  };
  for (const r of runs) {
    const { held, picked = [], skipped = [] } = readItems(r);
    for (const id of new Set(held)) {
      const entry = row(id);
      entry.runs += 1;
      if (r.win) entry.wins += 1;
    }
    picked.forEach((id) => { row(id).picked += 1; });
    skipped.forEach((id) => { row(id).skipped += 1; });
  }
  return [...rows.values()].map((entry) => {
    const offered = entry.picked + entry.skipped;
    const winRate = entry.runs ? entry.wins / entry.runs : null;
    return {
      ...entry,
      offered,
      pickRate: offered ? entry.picked / offered : null,
      winRate,
      lift: winRate === null || baseRate === null ? null : winRate - baseRate,
    };
  });
}

export function cardTable(allRuns) {
  const runs = countable(allRuns).filter((r) => !isTrivial(r));
  const base = runs.length ? runs.filter((r) => r.win).length / runs.length : null;
  return itemTable(runs, (r) => ({ held: r.deck, picked: r.offered.picked, skipped: r.offered.skipped }), base);
}

export function relicTable(allRuns) {
  const runs = countable(allRuns).filter((r) => !isTrivial(r));
  const base = runs.length ? runs.filter((r) => r.win).length / runs.length : null;
  return itemTable(runs, (r) => ({ held: r.relics }), base);
}

const COMPARE_METRICS = [
  { key: 'deckSize', label: 'Final deck size', digits: 1 },
  { key: 'relicCount', label: 'Relics held', digits: 1 },
  { key: 'elites', label: 'Elites fought', digits: 1 },
  { key: 'removals', label: 'Cards removed', digits: 1 },
  { key: 'upgraded', label: 'Cards upgraded', digits: 1 },
  { key: 'potionsUsed', label: 'Potions used', digits: 1 },
  { key: 'smiths', label: 'Smiths', digits: 1 },
  { key: 'heals', label: 'Rests', digits: 1 },
  { key: 'skips', label: 'Card rewards skipped', digits: 1 },
  { key: 'dmgPerFloor', label: 'Damage per floor', digits: 1, read: (r) => (r.floor ? r.dmg / r.floor : 0) },
  { key: 'goldSpent', label: 'Gold spent', digits: 0 },
];

// Losses end earlier than wins, so raw counts would mostly measure run length. To compare
// like with like, this only uses runs that reached at least Act 3.
export function winsVersusLosses(allRuns) {
  const runs = finished(countable(allRuns)).filter((r) => r.lastAct >= 2);
  const wins = runs.filter((r) => r.win);
  const losses = runs.filter((r) => !r.win);
  const rows = COMPARE_METRICS.map((metric) => {
    const read = metric.read ?? ((r) => r[metric.key]);
    return {
      ...metric,
      win: avg(wins.map(read)),
      loss: avg(losses.map(read)),
    };
  });
  return { wins: wins.length, losses: losses.length, rows };
}

// Plain-language habits, each with a count so the reader can judge how solid it is.
export function patterns(allRuns, names) {
  const decided = finished(countable(allRuns));
  const losses = decided.filter((r) => !r.win);
  const wins = decided.filter((r) => r.win);
  const out = [];
  if (losses.length >= 3) {
    const withPotions = losses.filter((r) => r.potionsLeft > 0).length;
    if (withPotions / losses.length >= 0.25) {
      out.push({
        icon: 'potion',
        tone: 'review',
        title: `You often die with potions left`,
        detail: `${withPotions} of ${losses.length} losses ended with at least one unused potion.`,
      });
    }
    const withGold = losses.filter((r) => r.lastShopGold >= 100).length;
    if (withGold / losses.length >= 0.25) {
      out.push({
        icon: 'gold',
        tone: 'review',
        title: 'Gold is going unspent',
        detail: `In ${withGold} of ${losses.length} losses you left your last shop with 100 gold or more.`,
      });
    }
    const ends = whereRunsEnd(allRuns).sort((a, b) => b.n - a.n)[0];
    if (ends && ends.n / losses.length >= 0.3) {
      out.push({
        icon: 'skull',
        tone: 'review',
        title: `${ends.key} is your biggest wall`,
        detail: `${ends.n} of ${losses.length} losses ended there.`,
      });
    }
    const top = nemeses(allRuns)[0];
    if (top && top.kills >= 3) {
      out.push({
        icon: 'boss',
        tone: 'review',
        title: `${names(top)} is your nemesis`,
        detail: `It has ended ${top.kills} of your runs${top.faced ? ` across ${top.faced} attempts` : ''}.`,
      });
    }
  }
  const characters = byCharacter(allRuns).filter((c) => c.runs >= 5).sort((a, b) => b.winRate - a.winRate);
  if (characters.length >= 2 && characters[0].winRate > characters.at(-1).winRate) {
    const bestChar = characters[0];
    out.push({
      icon: 'medal',
      tone: 'good',
      title: `${names({ kind: 'character', id: bestChar.id })} is your strongest character`,
      detail: `${Math.round(bestChar.winRate * 100)}% win rate over ${bestChar.runs} runs.`,
    });
  }
  if (wins.length >= 3) {
    const cheap = avg(wins.map((r) => r.lowestShare ?? 0));
    out.push({
      icon: 'heart',
      tone: 'good',
      title: 'How close your wins get',
      detail: `On average your lowest point in a win is ${Math.round(cheap)}% HP.`,
    });
  }
  return out;
}
