// How a run ended, in three: won, lost at the Act 3 boss, or lost before it. Worked out from the
// run itself, so every run is sorted and nothing is kept by hand. An abandoned run counts by
// where it stopped. No DOM here, so the tests can use it.

export const OUTCOMES = [
  { key: 'win', label: 'Won', icon: 'check', tone: 'win', about: 'Won the run' },
  { key: 'boss', label: 'Act 3 boss', icon: 'boss', tone: 'boss', about: 'Lost at the Act 3 boss' },
  { key: 'early', label: 'Before Act 3 boss', icon: 'cross', tone: 'loss', about: 'Lost before the Act 3 boss' },
];

const BY_KEY = Object.fromEntries(OUTCOMES.map((o) => [o.key, o]));

// Ended in an Act 3 boss fight (floor 48 or 49). Takes a run from the index (lastAct and fights)
// or a full run file (floors), since the run page has only the second.
function endedAtFinalBoss(run) {
  if (Array.isArray(run.floors)) {
    const last = run.floors.at(-1);
    return !!last && last.act >= 2 && last.type === 'boss';
  }
  return run.lastAct >= 2 && run.fights?.at(-1)?.kind === 'boss';
}

// Got as far as the Act 3 boss: every win, and every run that ended in that fight.
export const reachedFinalBoss = (run) => run.win || endedAtFinalBoss(run);

export const outcomeKey = (run) => (run.win ? 'win' : endedAtFinalBoss(run) ? 'boss' : 'early');

export const outcomeOf = (run) => BY_KEY[outcomeKey(run)];
