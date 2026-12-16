// Loads the data and routes between pages. Routes are plain hash names such as #runs,
// #run-1793892806, #cards--char-REGENT--does-sd or #monster-AEONGLASS_BOSS, so any page can be
// bookmarked or shared and the site works from any host or sub-path. Every address is read, and
// written, by routes.js. An old address (#collection--tab-foes, #overview, a Needs tab link) is
// rewritten to where it lives now before anything renders (legacyRedirect), without a history
// entry, so Back skips it.
import { DETAILS, legacyRedirect, parseHash, sectionOf } from './routes.js';
import { hideTip } from './ui.js';
import { renderCards } from './view-cards.js';
import { renderCharacter, renderCharacters } from './view-characters.js';
import { renderDiscoveries } from './view-discoveries.js';
import { renderEvent } from './view-event.js';
import { renderEvents } from './view-events.js';
import { renderMonsters } from './view-foes.js';
import { renderOverview } from './view-home.js';
import { renderRelics } from './view-relics.js';
import { renderItem } from './view-card.js';
import { renderMonster } from './view-monster.js';
import { renderRun } from './view-run.js';
import { renderStats } from './view-stats.js';
import { renderSystem } from './view-system.js';
import { renderError, shell } from './view-shared.js';

const app = document.getElementById('app');
const store = { index: null, catalog: null, notebook: { notes: [] }, runs: new Map() };

async function getJson(path) {
  const res = await fetch(path, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return res.json();
}

// The Monsters tab's boss and elite guide and its fight facts are optional too: without them
// the tab still lists the fights you had, with kinds read from their ids but no acts,
// move lists or counters. A dropped connection gets one more try, so a flaky host doesn't
// silently hide the counters; a missing file (an HTTP error) falls back at once.
function loadOptional(path, fallback) {
  return getJson(path)
    .catch((err) => (err instanceof TypeError ? getJson(path) : Promise.reject(err)))
    .catch((err) => {
      console.error(err);
      return fallback;
    });
}

const loadFoes = () => Promise.all([
  loadOptional('data/foes.json', { foes: {}, answers: {} }),
  loadOptional('data/foe-facts.json', { encounters: {}, monsters: {}, powers: {} }),
]);

// The notebook is written by hand, so a missing or broken file only empties Discoveries.
function loadNotebook() {
  return getJson('data/notebook.json').catch((err) => {
    console.error(err);
    return { notes: [] };
  });
}

async function loadData() {
  const [index, catalog, notebook, [foeGuide, foeFacts], eventGuide] = await Promise.all([
    getJson('data/index.json'), getJson('data/catalog.json'), loadNotebook(), loadFoes(),
    // How each event's choices work, written by hand: without it an event page shows only your picks.
    loadOptional('data/event-guide.json', { events: {} }),
  ]);
  Object.assign(store, { index, catalog, notebook, foeGuide, foeFacts, eventGuide });
}

async function loadCore() {
  if (!store.index) await loadData();
}

async function loadRun(id) {
  if (!store.runs.has(id)) {
    if (!/^\d+$/.test(id)) throw new Error('Bad run id');
    store.runs.set(id, await getJson(`data/runs/${id}.json`));
  }
  return store.runs.get(id);
}

// The pages, by the name before the first "--" (routes.js). A detail page gets its id.
const VIEWS = {
  stats: (params) => renderStats(store, params),
  monster: (params, id) => renderMonster(store, id, params),
  card: (params, id) => renderItem(store, 'card', id, params),
  relic: (params, id) => renderItem(store, 'relic', id, params),
  event: (params, id) => renderEvent(store, id),
  character: (params, id) => renderCharacter(store, id, params),
  cards: (params) => renderCards(store, params),
  monsters: (params) => renderMonsters(store, params),
  relics: (params) => renderRelics(store, params),
  events: (params) => renderEvents(store, params),
  characters: () => renderCharacters(store),
  discoveries: (params) => renderDiscoveries(store, params),
  system: () => renderSystem(store),
};

// Scroll is remembered per address, leaving out the open peek (--open-), which a wall writes
// without a new render.
const withoutOpen = (hash) => String(hash ?? '').split('--').filter((p) => !p.startsWith('open-')).join('--');
const DETAIL = Object.keys(DETAILS);

let renderToken = 0;
let lastPath = null;
let lastHash = null;
let activeView = null;
// Where you were on each list, so coming back from a run lands on the same row. The browser's
// own restoration would move the page before the route runs, so this site handles it.
const scrollMemory = new Map();
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

function redirectOld() {
  const to = legacyRedirect(location.hash);
  if (to && to !== location.hash) history.replaceState(history.state, '', to);
}

async function route() {
  const token = ++renderToken;
  hideTip();
  if (lastHash !== null) scrollMemory.set(withoutOpen(lastHash), window.scrollY);
  redirectOld();
  const { page, id, params } = parseHash(location.hash);
  try {
    await loadCore();
    let view;
    let section = sectionOf(page);
    if (page === 'run' && id) {
      const run = await loadRun(id);
      if (token !== renderToken) return;
      view = renderRun(run, store, params);
    } else if (VIEWS[page] && (!(page in DETAILS) || id)) view = VIEWS[page](params, id);
    // History, the Runs section's first tab: #runs, and any name no page has.
    else {
      view = renderOverview(store, params);
      section = 'runs';
    }
    if (token !== renderToken) return;
    activeView?.cleanup?.();
    activeView = view;
    app.replaceChildren(shell(view.content, { active: section ?? view.nav, store }));
    document.title = view.title ? `${view.title} · ${store.index.site.title}` : store.index.site.title;
    // Changing a filter keeps your place on the page. A new page starts at the top, unless
    // you are coming back from a run, a monster's, card's or relic's page to the list you left.
    const path = `${VIEWS[page] || page === 'run' ? page : 'runs'}/${id ?? ''}`;
    if (path !== lastPath) {
      const fromDetail = DETAIL.some((d) => lastPath?.startsWith(`${d}/`)) && !DETAIL.includes(page);
      const back = fromDetail ? scrollMemory.get(withoutOpen(location.hash)) : undefined;
      window.scrollTo(0, back ?? 0);
    }
    lastPath = path;
    // Read after rendering, since a page may tidy its own URL (History and Stats do).
    lastHash = location.hash;
    view.mounted?.();
  } catch (err) {
    if (token !== renderToken) return;
    console.error(err);
    app.replaceChildren(renderError(page === 'run'));
  }
}

// The local server (npm start) says when a sync finishes, so an open page picks up new runs
// without a reload. A run page keeps what you are looking at and gets the new data when you
// move on. Static hosts have no /events, and the browser stops asking after the first 404.
function listenForSyncs() {
  if (!('EventSource' in window)) return;
  new EventSource('events').addEventListener('synced', async () => {
    try {
      await loadData();
      store.runs.clear();
      if (parseHash(location.hash).page !== 'run') route();
    } catch (err) {
      console.error(err);
    }
  });
}

window.addEventListener('hashchange', route);
route();
listenForSyncs();
