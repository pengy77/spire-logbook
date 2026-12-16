// The search in the top bar: type a name and jump straight to that character, monster, card, relic
// or event (on its own page), a need or potion (its group on Discoveries) or a discovery (opened in
// place). ⌘K (Ctrl+K) reaches it from anywhere, and "/" does on pages without a search of their own.
// Names forgive a typo or two. The matching is in search-index.js.
import { art, src } from './art.js';
import { charIcon, nodeArt, searchBox } from './kit.js';
import { searchFor, searchItems } from './search-index.js';
import { h, icon } from './ui.js';

const LIST_ID = 'global-search-list';
const MAC = /Mac|iP(hone|ad|od)/.test(navigator.platform ?? navigator.userAgent);

// Built on first use, and again after a sync brings a new index.
const built = new WeakMap();
function itemsFor(store) {
  if (!built.has(store.index)) built.set(store.index, searchItems(store));
  return built.get(store.index);
}

// The map icon a fight shows on the Monsters wall, so a result reads the way the wall does.
const FIGHT_NODE = { boss: 'boss', elite: 'elite', hard: 'monster', easy: 'monster', event: 'unknown_monster' };
const FIGHT_WORD = { boss: 'Boss', elite: 'Elite', hard: 'Monster', easy: 'Monster', event: 'Fight from an event' };
const NOTE_KIND = { combo: { icon: 'check', word: 'Discovery: wins runs' }, trap: { icon: 'skull', word: 'Discovery: ends runs' }, lesson: { icon: 'bulb', word: 'Discovery: a lesson' } };

// A result's picture: the thing's own art, or its kind's icon while the art is missing.
function picture(item) {
  const glyph = () => (item.kind === 'note' ? icon(NOTE_KIND[item.noteKind]?.icon ?? 'bulb', 20) : kindMark(item).firstChild);
  const pic = (path) => art(path, '', { fallback: glyph });
  if (item.kind === 'need') return h(`span.test-dot.is-search.t-${item.id}`, null, icon(item.icon, 18));
  if (item.kind === 'character') return charIcon(item.id, null, { size: 'md' });
  if (item.kind === 'monster') return item.art ? pic(src.monster(item.art)) : glyph();
  if (item.kind === 'card') return pic(src.card({ id: item.id }));
  if (item.kind === 'relic') return pic(src.relic(item.id));
  if (item.kind === 'potion') return pic(src.potion(item.id));
  if (item.kind === 'event') return pic(src.event(item.id));
  if (item.monster) return pic(src.monster(item.monster));
  if (item.piece?.card) return pic(src.card({ id: item.piece.card }));
  if (item.piece?.relic) return pic(src.relic(item.piece.relic));
  return glyph();
}

// What kind of thing it is, as the icon the rest of the site uses for it, named in the tooltip.
function kindMark(item) {
  const wrap = (title, face) => h('span.gsearch-kind', { title }, face);
  // A need's picture is already its mark, so the kind column stays empty.
  if (item.kind === 'need') return wrap('Your finds for it, its potions and its cards', null);
  if (item.kind === 'character') return wrap('Character', null);
  if (item.kind === 'monster') return wrap(FIGHT_WORD[item.foeKind] ?? 'Monster', nodeArt(FIGHT_NODE[item.foeKind] ?? 'monster', null, { size: 'sm' }));
  if (item.kind === 'event') return wrap(item.ancient ? 'Ancient' : 'Event', nodeArt(item.ancient ? item.id.toLowerCase() : 'event', null, { size: 'sm' }));
  if (item.kind === 'card') return wrap('Card', icon('cards', 16));
  if (item.kind === 'relic') return wrap('Relic', icon('relic', 16));
  if (item.kind === 'potion') return wrap('Potion', icon('potion', 16));
  const note = NOTE_KIND[item.noteKind] ?? NOTE_KIND.combo;
  return wrap(note.word, icon(note.icon, 16));
}

// Whose card or relic, when it belongs to one character: six Strikes look alike by name.
function owner(item, catalog) {
  const pool = ({ card: catalog.cards, relic: catalog.relics, potion: catalog.potions })[item.kind]?.[item.id]?.pool;
  const id = pool?.toUpperCase();
  return id && catalog.characters?.[id] ? charIcon(id, catalog.characters[id], { size: 'sm' }) : null;
}

export function globalSearch(store) {
  const { el: box, input } = searchBox('Search everything');
  input.id = 'global-search';
  Object.assign(input, { enterKeyHint: 'go' });
  input.setAttribute('aria-label', 'Search monsters, relics, cards, events and discoveries');
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-controls', LIST_ID);
  input.setAttribute('aria-expanded', 'false');
  box.classList.add('gsearch-box');
  box.title = `Jump to any monster, relic, card, potion, event or discovery (${MAC ? '⌘K' : 'Ctrl+K'})`;
  box.append(h('kbd.gsearch-key', { 'aria-hidden': 'true' }, MAC ? '⌘K' : 'Ctrl K'));

  const list = h('div.gsearch-list', { id: LIST_ID, role: 'listbox', 'aria-label': 'Results', hidden: true });
  // Pressing a result mustn't take focus from the field first, or the list would close under the pointer.
  list.addEventListener('pointerdown', (e) => e.preventDefault());
  const root = h('div.gsearch', null, box, list);

  let results = [];
  let active = -1;

  function close() {
    list.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
  }

  function highlight(at) {
    active = at;
    list.querySelectorAll('.gsearch-item').forEach((row, i) => row.classList.toggle('is-active', i === at));
    const row = list.children[at];
    if (row?.id) {
      input.setAttribute('aria-activedescendant', row.id);
      row.scrollIntoView({ block: 'nearest' });
    } else input.removeAttribute('aria-activedescendant');
  }

  // Going to a result: the page opens its panel. Going where you already are changes nothing, so
  // just tidy up.
  function go(item) {
    input.value = '';
    close();
    input.blur();
    root.classList.remove('is-typing');
    if (location.hash !== item.href) location.hash = item.href;
  }

  function paint() {
    const query = input.value.trim();
    root.classList.toggle('is-typing', Boolean(input.value));
    if (!query) {
      results = [];
      close();
      return;
    }
    results = searchFor(itemsFor(store), query);
    list.replaceChildren(...(results.length ? results.map((item, i) => h('a.gsearch-item', {
      id: `${LIST_ID}-${i}`, role: 'option', href: item.href, tabindex: '-1',
      onclick: (e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        go(item);
      },
      onpointermove: () => { if (active !== i) highlight(i); },
    },
    h(`span.gsearch-art.is-${item.kind}`, null, picture(item)),
    h('span.gsearch-name', null, item.name),
    owner(item, store.catalog),
    kindMark(item))) : [h('p.gsearch-empty', null, 'Nothing by that name')]));
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    highlight(results.length ? 0 : -1);
  }

  input.addEventListener('input', paint);
  input.addEventListener('focus', () => { if (input.value.trim()) paint(); });
  input.addEventListener('blur', close);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!results.length) return;
      e.preventDefault();
      if (list.hidden) paint();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      highlight((active + step + results.length) % results.length);
    } else if (e.key === 'Enter') {
      if (!results[active]) return;
      e.preventDefault();
      go(results[active]);
    } else if (e.key === 'Escape') {
      // Esc empties the field, then leaves it. Either way the page's own panel stays open.
      e.stopPropagation();
      e.preventDefault();
      if (input.value) {
        input.value = '';
        paint();
      } else input.blur();
    }
  });
  return root;
}

// ⌘K or Ctrl+K from anywhere, and "/" where the page hasn't taken it for its own search (the
// four walls do, for their rail's search box, and they handle it first).
window.addEventListener('keydown', (e) => {
  const field = document.getElementById('global-search');
  if (!field || e.altKey) return;
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    field.focus();
    field.select();
  } else if (e.key === '/' && !e.metaKey && !e.ctrlKey && !typing && !e.defaultPrevented) {
    e.preventDefault();
    field.focus();
  }
});
