// The group headings on the Cards and Relics walls: whose it is, and its rarity. groupLevel in order.js picks the broadest one the wall
// still splits on.
import { charIcon, nodeArt } from './kit.js';
import { CHARACTERS } from './stats.js';
import { h } from './ui.js';

// A character's pool is its icon and name; a rarity is its gem.
const POOL_NAMES = { colorless: 'Colorless', shared: 'Shared', event: 'Event', quest: 'Quest', status: 'Status', curse: 'Curses' };
const GEMS = ['Basic', 'Starter', 'Common', 'Uncommon', 'Rare', 'Ancient', 'Shop', 'Event'];

export function poolLevel(metaOf, names) {
  return {
    key: (e) => metaOf(e).pool ?? 'other',
    head: (pool) => {
      const id = pool.toUpperCase();
      if (CHARACTERS.includes(id)) return { label: names.character(id), glyph: charIcon(id, null, { size: 'sm' }) };
      if (pool === 'event') return { label: POOL_NAMES.event, glyph: nodeArt('event', 'Found in events', { size: 'sm' }) };
      return { label: POOL_NAMES[pool] ?? 'Other', glyph: pool === 'colorless' ? h('i.colorless-dot') : null };
    },
  };
}

// With a character picked, its own come first under their own headings, then the rest under
// theirs: its cards by rarity, then Colorless and Event; its few relics under its name, then the
// shared ones by rarity.
export function mineThenRest(own, metaOf, mine, rest) {
  const isMine = (e) => metaOf(e).pool === own;
  const level = (e) => (isMine(e) ? mine : rest);
  return {
    key: (e) => `${isMine(e) ? 'mine' : 'rest'}:${level(e).key(e)}`,
    head: (key, e) => level(e).head(level(e).key(e), e),
  };
}

export function rarityLevel(metaOf) {
  return {
    key: (e) => metaOf(e).rarity ?? 'Other',
    head: (rarity) => ({ label: rarity, glyph: GEMS.includes(rarity) ? h(`i.rarity-gem.is-${rarity.toLowerCase()}`) : null }),
  };
}
