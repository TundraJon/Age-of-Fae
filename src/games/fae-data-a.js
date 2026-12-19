// Fae Courts card data, ALTERNATE SET "A" (Planner #19 set E: flat scores, one gift card, one partial gift).
// NOT loaded by the game yet. src/games/fae-data.js stays the live set, so reverting is just not switching.
// Same shape and exports as fae-data.js so a later switch is one import line.
// Names are PLACEHOLDERS (clan keys reuse the six existing crests; card names are "A1".."F1"): Jon names them later.
// Symbols: M = Fae Monarch, B = Moonbeam, D = Dragonfly. A line is an array of symbols to place, or a number N = Sprite dice summing >= N.
// steal: true = the extra standalone Monarch line applies when the card is taken from another player.
// Source: README Planner #19, draft set E (exact odds, optimal play); gift = card 13 (E2), partial gift = card 10 (D1).

// set = score for a completed (locked) clan, REPLACING its cards' printed points. Bonus = set minus card points (+2, +2, +2, +1, +1, +0).
export const CLANS = {
  sunlit:      { name: 'Clan A', set: 11, cards: 3 },
  frost:       { name: 'Clan B', set: 8,  cards: 3 },
  thistle:     { name: 'Clan C', set: 10, cards: 3 },
  starlight:   { name: 'Clan D', set: 4,  cards: 2 },
  shadowbriar: { name: 'Clan E', set: 6,  cards: 2 },
  throne:      { name: 'Clan F', set: 3,  cards: 1 }, // one-card clan: locks on capture, no bonus over its 3 pts
};

export const CARDS = [
  { id: 1,  name: 'A1', clan: 'sunlit',      pts: 3, steal: true,  lines: [['B', 'D'], ['B', 'B']] },                 // 37%
  { id: 2,  name: 'A2', clan: 'sunlit',      pts: 4, steal: true,  lines: [['B'], 9, ['M']] },                        // 24%
  { id: 3,  name: 'A3', clan: 'sunlit',      pts: 2, steal: true,  lines: [['M', 'M'], 5] },                          // 50%
  { id: 4,  name: 'B1', clan: 'frost',       pts: 1, steal: true,  lines: [3, ['D'], ['B', 'B']] },                   // 62%
  { id: 5,  name: 'B2', clan: 'frost',       pts: 3, steal: true,  lines: [['B', 'D'], ['D', 'D']] },                 // 37%
  { id: 6,  name: 'B3', clan: 'frost',       pts: 2, steal: true,  lines: [9, ['B']] },                               // 40%
  { id: 7,  name: 'C1', clan: 'thistle',     pts: 4, steal: true,  lines: [['D', 'D'], 7] },                          // 24%
  { id: 8,  name: 'C2', clan: 'thistle',     pts: 3, steal: true,  lines: [['B', 'D'], 4, ['M'], 3] },                // 33%, 4 lines
  { id: 9,  name: 'C3', clan: 'thistle',     pts: 1, steal: true,  lines: [3, ['M'], ['B', 'B']] },                   // 62%
  { id: 10, name: 'D1', clan: 'starlight',   pts: 1, steal: true,  lines: [['D', 'D'], ['M']] },                      // 66%, partial gift
  { id: 11, name: 'D2', clan: 'starlight',   pts: 2, steal: true,  lines: [5, ['B', 'B']] },                          // 50%
  { id: 12, name: 'E1', clan: 'shadowbriar', pts: 4, steal: true,  lines: [['D', 'D'], 3, 6] },                       // 27%
  { id: 13, name: 'E2', clan: 'shadowbriar', pts: 1, steal: true,  lines: [2, ['B'], ['D'], ['M']] },                 // 92%, gift, 4 lines
  { id: 14, name: 'F1', clan: 'throne',      pts: 3, steal: false, lines: [['B', 'D'], ['M', 'M']] },                 // 39%
];

// Same startup sanity check as fae-data.js: catches a typo'd clan key or a card-count mismatch.
export function validateCards(cards = CARDS, clans = CLANS) {
  const problems = [];
  if (cards.length !== 14) problems.push(`expected 14 cards, got ${cards.length}`);
  for (const key of Object.keys(clans)) {
    const n = cards.filter((c) => c.clan === key).length;
    if (n !== clans[key].cards) problems.push(`${key}: ${n} cards, table says ${clans[key].cards}`);
  }
  for (const c of cards) if (!clans[c.clan]) problems.push(`card ${c.id}: unknown clan ${c.clan}`);
  return problems;
}
