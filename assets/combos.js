// Combos: cards and relics that make each other better. They are read from the rules text
// in the catalog and only count when the deck holds both halves. Shared by the run page
// and the sync's run review, like build.js.
//
// Two jobs:
//   adjustRoles  - fixes card roles that depend on the rest of the deck (Squeeze grows
//                  with your Osty attacks, Bone Flute blocks on every Osty hit, ...), so
//                  the five build ratings see what the combos really do.
//   findCombos   - names the combos in a deck, with the pieces and one number each.

const plain = (text) => String(text ?? '')
  .replace(/(\d+) \[(energy|star):\d+\]/g, '$1 $2')
  .replace(/\[energy:(\d+)\]/g, '$1 energy')
  .replace(/\[star:(\d+)\]/g, '$1 star')
  .replace(/\[\/?[a-z]+(?::[^\]]*)?\]/gi, '')
  .replace(/\s+/g, ' ')
  .trim()
  .toLowerCase();

// What a card or relic does, as tags read from its text.
const TEXT_TAGS = {
  ostyAttack: (t, m) => m.type === 'Attack' && /\bosty\b[^.]*\bdeals?\b|\bhe deals\b/.test(t),
  summon: (t) => /\bsummon \d/.test(t),
  recursion: (t) => /discard pile into your hand/.test(t),
  vulnerable: (t) => /\b(?:apply|applies|and) \d+ (?:weak and )?vulnerable\b/.test(t),
  doom: (t) => /\bapply (?:\d+ |that much )?doom\b/.test(t) && !/doom to yourself/.test(t),
  soul: (t) => /\bsouls? into\b|\binto soul\b/.test(t),
  exhaust: (t) => /\bexhaust (?:\d+|a|an|your|all|up to|it)\b/.test(t),
  selfDamage: (t) => /(?:^|\. )lose \d+ hp\b/.test(t),
  strength: (t) => /\bgain \d+ strength\b(?! this turn)|\bstrength for each\b/.test(t),
  shiv: (t) => /\bshivs?\+? (?:into|to)\b/.test(t),
  poison: (t) => /\bapply \d+ poison\b/.test(t),
  lightning: (t) => /\bchannel\b[^.]*\blightning\b/.test(t),
  frost: (t) => /\bchannel\b[^.]*\bfrost\b/.test(t),
  orb: (t) => /\bchannel\b/.test(t),
  focus: (t) => /\bgain \d+ focus\b(?! this turn)/.test(t),
  forge: (t) => /\bforge \d+/.test(t),
};

const textCache = new WeakMap();

// Lower-case plain rules text, upgraded when the card is.
function textOf(kind, id, up, catalog) {
  if (!catalog) return '';
  let cache = textCache.get(catalog);
  if (!cache) { cache = new Map(); textCache.set(catalog, cache); }
  const key = `${kind}|${id}|${up ? 1 : 0}`;
  if (!cache.has(key)) {
    const meta = (kind === 'relic' ? catalog.relics : catalog.cards)?.[id] ?? {};
    cache.set(key, plain((up && meta.upDesc) || meta.desc));
  }
  return cache.get(key);
}

function tagsOf(kind, id, up, catalog, roles) {
  const meta = (kind === 'relic' ? catalog?.relics : catalog?.cards)?.[id] ?? {};
  const text = textOf(kind, id, up, catalog);
  const tags = new Set(Object.keys(TEXT_TAGS).filter((tag) => TEXT_TAGS[tag](text, meta)));
  if (kind === 'card' && roles && meta.type === 'Attack' && roles.d && ((roles.h ?? 1) >= 2 || roles.x)) tags.add('multiHit');
  if (kind === 'card' && roles && meta.type === 'Skill' && (roles.b ?? 0) >= 5) tags.add('block');
  if (kind === 'relic' && (meta.roles?.str ?? 0) > 0) tags.add('strength');
  return tags;
}

const number = (text, re) => {
  const m = text.match(re);
  return m ? Number(m[1]) : null;
};

// ---- Roles that depend on the rest of the deck -----------------------------------------

// cards: [{ card, r }] as build.js makes them. Returns new role objects; the catalog's are
// never changed. Lethality needs the best hit in hand, which only the simulation knows, so
// it is marked here (r.lethal) and finished in build.js.
export function adjustRoles(cards, relics, catalog, handSize) {
  const relicIds = new Set(relics.map((r) => r.id));
  const flute = relicIds.has('BONE_FLUTE') ? 2 : 0;
  const isOsty = cards.map(({ card, r }) => tagsOf('card', card.id, card.up, catalog, r).has('ostyAttack'));
  const ostyCount = isOsty.filter(Boolean).length;
  const size = Math.max(1, cards.length);
  const recursion = cards.some(({ card }) => tagsOf('card', card.id, card.up, catalog).has('recursion'));
  // Osty attacks you can expect in one hand, besides the card being played.
  const othersInHand = Math.min(3, (handSize - 1) * Math.max(0, ostyCount - 1) / Math.max(1, size - 1) + (recursion ? 0.5 : 0));
  const ostyPerTurn = Math.min(3, handSize * ostyCount / size + (recursion ? 0.5 : 0));

  return cards.map((entry, i) => {
    const { card } = entry;
    const text = textOf('card', card.id, card.up, catalog);
    let r = entry.r;
    const set = (patch) => { r = { ...r, ...patch }; };

    if (isOsty[i]) {
      set({ osty: true });
      if (flute) set({ b: (r.b ?? 0) + flute * (r.h ?? 1) });
    }
    const growth = number(text, /deals (\d+) additional damage for all your other osty attacks/);
    if (growth !== null) {
      const base = number(text, /deals (\d+) damage/) ?? 0;
      set({ d: base + growth * Math.max(0, ostyCount - 1), h: 1 });
    }
    if (/costs 0 energy if osty has attacked this turn/.test(text)) set({ free: 'osty' });
    const sic = number(text, /whenever osty hits this enemy this turn, summon (\d+)/);
    if (sic !== null) {
      const summoned = sic * (1 + othersInHand);
      set({ summoned, b: Math.round((summoned + flute) * 10) / 10, sb: Math.round(summoned * 5) / 10 });
    }
    const calcify = number(text, /osty's attacks deal (\d+) additional damage/);
    if (calcify !== null) set({ sd: Math.round(calcify * ostyPerTurn * 10) / 10 });
    const lethal = number(text, /first attack each turn deals (\d+)% additional damage/);
    if (lethal !== null) set({ lethal: lethal / 100 });
    return { ...entry, r };
  });
}

// ---- Finding combos --------------------------------------------------------------------

function entriesOf(cards, relics, catalog) {
  const groups = new Map();
  for (const { card, r } of cards) {
    const key = `${card.id}|${card.up ?? 0}`;
    if (!groups.has(key)) {
      groups.set(key, {
        kind: 'card', id: card.id, up: card.up, count: 0, r,
        cost: r?.c ?? null,
        type: catalog.cards?.[card.id]?.type,
        tags: tagsOf('card', card.id, card.up, catalog, r),
        text: textOf('card', card.id, card.up, catalog),
      });
    }
    groups.get(key).count += 1;
  }
  const relicEntries = relics.map((relic) => ({
    kind: 'relic', id: relic.id, count: 1,
    tags: tagsOf('relic', relic.id, 0, catalog),
    text: textOf('relic', relic.id, 0, catalog),
  }));
  return [...groups.values(), ...relicEntries];
}

const total = (list) => list.reduce((sum, e) => sum + e.count, 0);

function nameOf(e, catalog) {
  const meta = (e.kind === 'relic' ? catalog.relics : catalog.cards)?.[e.id];
  return `${meta?.name ?? e.id}${e.up ? '+' : ''}`;
}

function joinList(items) {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}

function listNames(list, catalog, max = 3) {
  const names = list.slice(0, max).map((e) => `${nameOf(e, catalog)}${e.count > 1 ? ` ×${e.count}` : ''}`);
  if (list.length > max) names.push(`${list.length - max} more`);
  return joinList(names);
}

// Cheapest first, so the free hits (Poke, Flatten) lead the row.
const byCost = (a, b) => (a.r?.free ? 0 : a.cost ?? 9) - (b.r?.free ? 0 : b.cost ?? 9) || b.count - a.count;

// The usual shape: one or more payoff cards or relics, fed by enough cards of a kind.
// Most of these have no single number worth leading with, so they show none; figure(),
// when given, supplies one.
function payoffCombo({ id, name, axis, priority = 3, payoff, payoffTag, fuel, need = 2, figure = null, say }) {
  return {
    id, name, axis, priority,
    find(all, catalog) {
      const payoffs = all.filter((e) => payoff?.includes(e.id) || (payoffTag && e.tags.has(payoffTag)));
      if (!payoffs.length) return null;
      const fuels = all.filter((e) => e.kind === 'card' && !payoffs.includes(e) && e.tags.has(fuel)).sort(byCost);
      if (total(fuels) < need) return null;
      return {
        payoffs, fuels,
        ...(figure ? figure(payoffs, fuels) : {}),
        text: say(listNames(payoffs, catalog, 2), listNames(fuels, catalog), total(payoffs) === 1),
      };
    },
  };
}

export const COMBOS = [
  // ---- Necrobinder
  {
    id: 'first-strike', name: 'Big first hit', axis: 'sd', priority: 10,
    find(all, catalog) {
      const payoffs = all.filter((e) => e.r?.lethal);
      if (!payoffs.length) return null;
      const pct = Math.round(Math.max(...payoffs.map((e) => e.r.lethal)) * 100);
      const big = all.filter((e) => e.type === 'Attack' && !e.r?.x && (e.r?.d ?? 0) >= 20).sort((a, b) => b.r.d - a.r.d)[0];
      if (!big) return null;
      const vuln = all.filter((e) => e.kind === 'card' && e !== big && e.tags.has('vulnerable')).slice(0, 2);
      const marbles = all.filter((e) => e.id === 'BAG_OF_MARBLES');
      const amps = all.filter((e) => ['DEBILITATE', 'CRUELTY', 'PAPER_PHROG'].includes(e.id));
      const vulnerable = vuln.length || marbles.length;
      const growth = /for all your other osty attacks/.test(big.text);
      const others = growth ? total(all.filter((e) => e.tags.has('ostyAttack'))) - 1 : 0;
      let text = `${listNames(payoffs, catalog, 1)} adds ${pct}% to your first attack each turn. ${nameOf(big, catalog)} hits for ${Math.round(big.r.d)}`;
      text += growth ? ` with your ${others} other Osty attacks.` : '.';
      if (vulnerable) text += ` ${listNames([...vuln, ...marbles], catalog, 2)} make${vuln.length + marbles.length > 1 ? '' : 's'} the enemy Vulnerable.`;
      if (amps.some((e) => e.id === 'DEBILITATE')) text += ' Debilitate doubles that.';
      return {
        payoffs: [...payoffs, big],
        fuels: [...vuln, ...marbles, ...amps],
        figure: Math.round(big.r.d * (1 + pct / 100) * (vulnerable ? 1.5 : 1)),
        unit: vulnerable ? 'damage vs Vulnerable' : 'damage',
        text,
      };
    },
  },
  {
    id: 'osty-summon', name: 'Osty wall', axis: 'sb', priority: 8,
    find(all, catalog) {
      const payoffs = all.filter((e) => /whenever osty hits this enemy this turn, summon \d+/.test(e.text));
      if (!payoffs.length) return null;
      const fuels = all.filter((e) => !payoffs.includes(e) && e.tags.has('ostyAttack')).sort(byCost);
      if (total(fuels) < 2) return null;
      const boosts = all.filter((e) => e.kind === 'card' && e.tags.has('recursion'));
      const summon = Math.max(...payoffs.map((e) => number(e.text, /summon (\d+)/)));
      const cheap = fuels.filter((e) => e.cost === 0 || e.r?.free);
      const extras = [];
      if (cheap.length) extras.push(`${listNames(cheap, catalog, 2)} ${total(cheap) > 1 ? 'are cheap hits' : 'is a cheap hit'}`);
      if (boosts.length) extras.push(`${listNames(boosts, catalog, 2)} bring${total(boosts) > 1 ? '' : 's'} them back`);
      return {
        payoffs, fuels, boosts,
        figure: Math.round(payoffs[0].r?.summoned ?? summon),
        unit: `Osty HP per ${nameOf(payoffs[0], catalog).replace(/\+$/, '')}`,
        text: `Every Osty hit after ${listNames(payoffs, catalog, 1)} summons ${summon}.${extras.length ? ` ${extras.join(', and ')}.` : ''}`,
      };
    },
  },
  {
    id: 'squeeze', name: 'Squeeze', axis: 'fd', priority: 7,
    find(all, catalog) {
      const payoffs = all.filter((e) => /for all your other osty attacks/.test(e.text));
      if (!payoffs.length) return null;
      const fuels = all.filter((e) => !payoffs.includes(e) && e.tags.has('ostyAttack')).sort(byCost);
      if (total(fuels) < 3) return null;
      const growth = number(payoffs[0].text, /deals (\d+) additional damage/);
      return {
        payoffs, fuels,
        figure: Math.round(payoffs[0].r?.d ?? 0), unit: 'damage',
        text: `${nameOf(payoffs[0], catalog)} gains ${growth} for each of your ${total(fuels)} other Osty attacks.`,
      };
    },
  },
  {
    id: 'bone-flute', name: 'Bone Flute block', axis: 'fb', priority: 6,
    find(all, catalog, ctx) {
      const payoffs = all.filter((e) => e.id === 'BONE_FLUTE');
      if (!payoffs.length) return null;
      const fuels = all.filter((e) => e.tags.has('ostyAttack')).sort(byCost);
      if (total(fuels) < 3) return null;
      const perTurn = Math.round(2 * Math.min(3, ctx.handSize * total(fuels) / ctx.size + (ctx.recursion ? 0.5 : 0)));
      return {
        payoffs, fuels,
        figure: `+${perTurn}`, unit: 'Block a turn',
        text: `2 Block every time Osty attacks, and ${total(fuels)} of your cards are Osty attacks.`,
      };
    },
  },
  payoffCombo({
    id: 'calcify', name: 'Calcify', axis: 'sd', priority: 6, payoff: ['CALCIFY'], fuel: 'ostyAttack', need: 3,
    say: (p, f) => `${p} adds damage to every Osty attack: ${f}.`,
  }),
  payoffCombo({
    id: 'osty-hp', name: 'Osty HP into damage', axis: 'fd', priority: 3, payoff: ['UNLEASH', 'PROTECTOR', 'SACRIFICE', 'NECRO_MASTERY'], fuel: 'summon',
    say: (p, f, one) => `${p} turn${one ? 's' : ''} Osty's HP into damage or Block, and ${f} keep him big.`,
  }),
  payoffCombo({
    id: 'doom', name: 'Doom', axis: 'sd', priority: 4, payoff: ['TIMES_UP', 'DEATHS_DOOR', 'SHROUD', 'END_OF_DAYS', 'NO_ESCAPE', 'UNDYING_SIGIL', 'BOOK_REPAIR_KNIFE'], fuel: 'doom',
    say: (p, f, one) => `${p} cash${one ? 'es' : ''} in the Doom from ${f}.`,
  }),
  payoffCombo({
    id: 'souls', name: 'Souls', axis: 'sd', priority: 4, payoff: ['HAUNT', 'DEVOUR_LIFE', 'SOUL_STORM'], fuel: 'soul',
    say: (p, f, one) => `${p} pay${one ? 's' : ''} off the Souls from ${f}.`,
  }),
  // ---- Ironclad
  payoffCombo({
    id: 'strength', name: 'Strength on multi-hits', axis: 'sd', priority: 4, payoffTag: 'strength', fuel: 'multiHit',
    figure: (payoffs, fuels) => ({
      figure: `+${fuels.reduce((sum, e) => sum + e.count * (e.r?.x ? 3 : e.r?.h ?? 1), 0)}`,
      unit: 'damage per Strength',
    }),
    say: (p, f) => `Strength from ${p} counts on every hit of ${f}.`,
  }),
  payoffCombo({
    id: 'exhaust', name: 'Exhaust engine', axis: 'fb', priority: 4,
    payoff: ['FEEL_NO_PAIN', 'DARK_EMBRACE', 'CHARONS_ASHES', 'ASHEN_STRIKE', 'PACTS_END', 'EVIL_EYE', 'FORGOTTEN_SOUL', 'JOSS_PAPER', 'BURNING_STICKS', 'MIDNIGHT'],
    fuel: 'exhaust', say: (p, f, one) => `${p} pay${one ? 's' : ''} off every card that ${f} exhaust.`,
  }),
  payoffCombo({
    // Spite and Centennial Puzzle pay off this turn; Rupture and the rest over the fight.
    id: 'self-damage', name: 'Losing HP on purpose', axis: (payoffs) => (payoffs.some((e) => ['RUPTURE', 'INFERNO', 'TEAR_ASUNDER'].includes(e.id)) ? 'sd' : 'fd'), priority: 4,
    payoff: ['RUPTURE', 'SPITE', 'TEAR_ASUNDER', 'INFERNO', 'CENTENNIAL_PUZZLE', 'SELF_FORMING_CLAY', 'DEMON_TONGUE'],
    fuel: 'selfDamage', say: (p, f, one) => `${f} cost HP, which ${p} reward${one ? 's' : ''}.`,
  }),
  payoffCombo({
    id: 'vulnerable', name: 'Vulnerable payoff', axis: 'fd', priority: 3,
    payoff: ['CRUELTY', 'PAPER_PHROG', 'DEBILITATE', 'DISMANTLE', 'BULLY', 'MOLTEN_FIST', 'DOMINATE', 'VICIOUS'],
    fuel: 'vulnerable', say: (p, f, one) => `${p} get${one ? 's' : ''} more out of the Vulnerable from ${f}.`,
  }),
  payoffCombo({
    id: 'barricade', name: 'Block that stays', axis: 'sb', priority: 6, payoff: ['BARRICADE'], fuel: 'block', need: 4,
    say: (p, f) => `${p} keeps the Block from ${f} turn after turn.`,
  }),
  // ---- Silent
  payoffCombo({
    id: 'poison', name: 'Poison', axis: 'sd', priority: 4, payoff: ['ACCELERANT', 'BUBBLE_BUBBLE', 'MIRAGE', 'SNECKO_SKULL'], fuel: 'poison',
    say: (p, f, one) => `${p} get${one ? 's' : ''} more out of the Poison from ${f}.`,
  }),
  payoffCombo({
    id: 'shivs', name: 'Shivs', axis: 'fd', priority: 4, payoff: ['ACCURACY', 'PHANTOM_BLADES', 'FAN_OF_KNIVES', 'KNIFE_TRAP', 'HELICAL_DART'], fuel: 'shiv',
    say: (p, f, one) => `${p} power${one ? 's' : ''} up the Shivs from ${f}.`,
  }),
  // ---- Defect
  payoffCombo({
    id: 'focus', name: 'Focus on orbs', axis: 'sd', priority: 4, payoff: ['DATA_DISK'], payoffTag: 'focus', fuel: 'orb', need: 3,
    say: (p, f) => `Focus from ${p} strengthens every orb from ${f}.`,
  }),
  payoffCombo({
    id: 'lightning', name: 'Lightning', axis: 'sd', priority: 4, payoff: ['THUNDER', 'TESLA_COIL', 'VOLTAIC'], fuel: 'lightning',
    say: (p, f, one) => `${p} pay${one ? 's' : ''} off the Lightning from ${f}.`,
  }),
  payoffCombo({
    id: 'frost', name: 'Frost', axis: 'sd', priority: 4, payoff: ['HAILSTORM'], fuel: 'frost',
    say: (p, f) => `${p} hits everything while ${f} keep Frost out.`,
  }),
  // ---- Regent
  payoffCombo({
    id: 'blade', name: 'Sovereign Blade', axis: 'sd', priority: 4, payoff: ['SWORD_SAGE', 'SEEKING_EDGE', 'CONQUEROR', 'PARRY', 'SUMMON_FORTH'], fuel: 'forge',
    say: (p, f, one) => `${f} grow the Blade, and ${p} make${one ? 's' : ''} it hit harder.`,
  }),
];

const pieceOf = (e, role) => ({ kind: e.kind, id: e.id, up: e.up, count: e.count, role });

// The combos in a deck, most important first. A combo is left out when everything that
// makes it work is already shown in one above it (Debilitate in "Big first hit" is not
// also its own "Vulnerable payoff").
// cards: [{ card, r }] after adjustRoles. relics: [{ id }].
export function findCombos(cards, relics, catalog, { handSize = 5 } = {}) {
  if (!catalog?.cards) return [];
  const all = entriesOf(cards, relics, catalog);
  const ctx = {
    handSize,
    size: Math.max(1, cards.length),
    recursion: all.some((e) => e.kind === 'card' && e.tags.has('recursion')),
  };
  const found = [];
  for (const combo of COMBOS) {
    const hit = combo.find(all, catalog, ctx);
    if (hit) found.push({ combo, hit });
  }
  found.sort((a, b) => b.combo.priority - a.combo.priority || total(b.hit.fuels) - total(a.hit.fuels));
  const shown = new Set();
  const out = [];
  for (const { combo, hit } of found) {
    if (hit.payoffs.every((e) => shown.has(e))) continue;
    [...hit.payoffs, ...hit.fuels, ...(hit.boosts ?? [])].forEach((e) => shown.add(e));
    out.push({
      id: combo.id,
      name: combo.name,
      axis: typeof combo.axis === 'function' ? combo.axis(hit.payoffs) : combo.axis,
      figure: hit.figure,
      unit: hit.unit,
      text: hit.text,
      pieces: [
        ...hit.payoffs.map((e) => pieceOf(e, 'payoff')),
        ...hit.fuels.map((e) => pieceOf(e, 'fuel')),
        ...(hit.boosts ?? []).map((e) => pieceOf(e, 'boost')),
      ],
    });
  }
  return out;
}
