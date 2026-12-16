// Which icon a floor shows on the map. Used by both the site and the sync script.
const ANCIENTS = new Set(['neow', 'orobas', 'nonupeipe', 'darv', 'pael', 'tanx', 'tezcatara', 'vakuu']);
const BOSSES = new Set([
  'aeonglass_boss', 'ceremonial_beast_boss', 'kaiser_crab_boss', 'knowledge_demon_boss', 'lagavulin_matriarch_boss', 'queen_boss',
  'soul_fysh_boss', 'test_subject_boss', 'the_insatiable_boss', 'the_kin_boss', 'vantom_boss', 'waterfall_giant_boss',
]);
const COMBAT = ['monster', 'elite', 'boss'];

export function roomKind(floor) {
  if (floor.type === 'ancient') return 'ancient';
  const combat = floor.rooms.find((room) => COMBAT.includes(room.kind));
  return combat?.kind ?? floor.rooms[0]?.kind ?? floor.type;
}

export function nodeIcon(floor) {
  const kind = roomKind(floor);
  if (kind === 'ancient') {
    const id = floor.rooms[0]?.id?.toLowerCase();
    return ANCIENTS.has(id) ? id : 'ancient';
  }
  if (kind === 'boss') {
    const id = floor.rooms.find((room) => room.kind === 'boss')?.id?.toLowerCase();
    return BOSSES.has(id) ? id : 'elite';
  }
  if (kind === 'event') return 'event';
  // A "?" room that turned out to be a fight, shop or chest has its own icon in the game.
  if (floor.type === 'unknown' && ['monster', 'elite', 'shop', 'treasure'].includes(kind)) return `unknown_${kind}`;
  return kind;
}

// The floors that set up a death: the rooms walked between the last fight you won and the one
// that ended the run, kept when they cost HP or spent a campfire on a Smith while hurt (under
// 70%). These are what "went in at 45/88" is made of, so the run page marks them for review.
export function leadUpFloors(run) {
  const last = run.floors.at(-1);
  if (run.win || !last || !COMBAT.includes(roomKind(last))) return [];
  const out = [];
  for (let i = run.floors.length - 2; i >= 0; i -= 1) {
    const f = run.floors[i];
    if (COMBAT.includes(roomKind(f))) break;
    const hurt = f.maxHpBefore > 0 && f.hpBefore / f.maxHpBefore < 0.7;
    if (f.dmg > 0 || (f.rest?.includes('SMITH') && hurt)) out.unshift(f.n);
  }
  return out;
}
