// Rebuilds what you were holding at any floor of a run. A run file records your final deck
// plus every change along the way, so this starts from the end and undoes changes backwards.

// Prefers an exact match on upgrade and enchantment, then any copy of the card.
function locate(deck, card) {
  const exact = deck.findIndex((c) => c.id === card.id && (c.up ?? 0) === (card.up ?? 0) && (c.ench ?? null) === (card.ench ?? null));
  return exact >= 0 ? exact : deck.findIndex((c) => c.id === card.id);
}

function undoFloor(deck, floor, stats) {
  const miss = () => { stats.misses += 1; };
  for (const card of floor.enchanted ?? []) {
    const copy = deck.find((c) => c.id === card.id && c.ench);
    if (copy) delete copy.ench;
    else miss();
  }
  for (const id of floor.upgraded ?? []) {
    const copy = deck.find((c) => c.id === id && c.up);
    if (copy) {
      copy.up -= 1;
      if (!copy.up) delete copy.up;
    } else miss();
  }
  for (const id of floor.downgraded ?? []) {
    const copy = deck.find((c) => c.id === id);
    if (copy) copy.up = (copy.up ?? 0) + 1;
    else miss();
  }
  for (const change of floor.transformed ?? []) {
    const index = locate(deck, change.to);
    if (index >= 0) deck.splice(index, 1);
    else miss();
    deck.push({ ...change.from });
  }
  for (const card of floor.gained ?? []) {
    const index = locate(deck, card);
    if (index >= 0) deck.splice(index, 1);
    else miss();
  }
  for (const card of floor.removed ?? []) deck.push({ ...card });
}

// floorNumber 0 means the deck you started with; n means the deck as you left floor n.
export function deckAtFloor(run, floorNumber, stats = { misses: 0 }) {
  const deck = run.deck.map((card) => ({ id: card.id, up: card.up, ench: card.ench }));
  for (let i = run.floors.length - 1; i >= 0; i--) {
    const floor = run.floors[i];
    if (floor.n <= floorNumber) break;
    undoFloor(deck, floor, stats);
  }
  return deck;
}

export function relicsAtFloor(run, floorNumber) {
  const lost = new Set();
  for (const floor of run.floors) {
    if (floor.n <= floorNumber) (floor.relicsRemoved ?? []).forEach((id) => lost.add(id));
  }
  return run.relics.filter((relic) => relic.floor <= floorNumber && !lost.has(relic.id));
}

// Which cards and relics arrived on this exact floor, so they can be highlighted.
export function newOnFloor(floor) {
  const cards = new Set((floor.gained ?? []).map((c) => c.id));
  (floor.transformed ?? []).forEach((t) => cards.add(t.to.id));
  (floor.upgraded ?? []).forEach((id) => cards.add(id));
  (floor.enchanted ?? []).forEach((c) => cards.add(c.id));
  return cards;
}
