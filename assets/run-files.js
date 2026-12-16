// Reading whole run files (data/runs/<id>.json) for pages that need more than the index: the
// Events wall and an event's page read every run, a card's or relic's page the runs it was in
// (for its combos). They are read a
// few at a time, and a failed read is tried again, since asking for dozens at once can make a
// small server drop some; a page that silently lost runs would show counts that are too low.
const AT_ONCE = 6;
const TRIES = 3;

async function fetchRun(id) {
  let last;
  for (let i = 0; i < TRIES; i++) {
    try {
      const res = await fetch(`data/runs/${id}.json`, { cache: 'no-cache' });
      if (!res.ok) throw new Error(`run ${id}: HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      last = err;
      await new Promise((r) => setTimeout(r, 150 * (i + 1)));
    }
  }
  throw last;
}

// store.runs caches the files for the whole app. Two pages asking for the same run share one
// read.
const pending = new Map();
export function readRun(store, id) {
  if (store.runs.has(id)) return Promise.resolve(store.runs.get(id));
  if (!pending.has(id)) {
    pending.set(id, fetchRun(id).then((run) => {
      store.runs.set(id, run);
      return run;
    }).finally(() => pending.delete(id)));
  }
  return pending.get(id);
}

// Every run asked for, in order. failed lists the ids that could not be read.
export async function readRuns(store, ids) {
  const out = new Array(ids.length).fill(null);
  const failed = [];
  let next = 0;
  async function worker() {
    while (next < ids.length) {
      const i = next++;
      try {
        out[i] = await readRun(store, ids[i]);
      } catch (err) {
        console.error(err);
        failed.push(ids[i]);
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, ids.length) }, worker));
  return { runs: out.filter(Boolean), failed };
}
