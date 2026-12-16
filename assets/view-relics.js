// The Relics wall, #relics: every relic in the game in rarity groups, a picked character's own
// first, each tile its art and how many runs you held it in. It is the Cards wall's twin and
// shares its code (view-cards.js).
import { itemWall } from './view-cards.js';

export const renderRelics = (store, params) => itemWall(store, params, 'relic');
