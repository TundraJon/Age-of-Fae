// Fae Courts card data, ALTERNATE SET "A" (Planner #19 set E: flat scores, one gift card, one partial gift).
// NOT loaded by the game yet. src/games/fae-data.js stays the live set, so reverting is just not switching.
// Same shape and exports as fae-data.js so a later switch is one import line.
// Clan keys reuse the six existing crests and names; card names were chosen by Jon and assigned by difficulty (Planner #19).
// Symbols: M = Fae Monarch, B = Moonbeam, D = Dragonfly. A line is an array of symbols to place, or a number N = Sprite dice summing >= N.
// steal: true = the extra standalone Monarch line applies when the card is taken from another player.
// Source: README Planner #19, draft set E (exact odds, optimal play); gift = card 13 (Nightshade Fen), partial gift = card 10 (Aurora Reach).

// set = score for a completed (locked) clan, REPLACING its cards' printed points. Bonus = set minus card points (+2, +2, +2, +1, +1, +0).
export const CLANS = {
  sunlit:      { name: 'Sunlit Court', set: 11, cards: 3 },
  frost:       { name: 'Frost Court', set: 8,  cards: 3 },
  thistle:     { name: 'Thistle Court', set: 10, cards: 3 },
  starlight:   { name: 'Starlight Court', set: 4,  cards: 2 },
  shadowbriar: { name: 'Shadowbriar Court', set: 6,  cards: 2 },
  throne:      { name: 'High Fae Throne', set: 3,  cards: 1 }, // one-card clan: locks on capture, no bonus over its 3 pts
};

export const CARDS = [
  { id: 1,  name: 'Gossamer Meadow', clan: 'sunlit',      pts: 3, steal: true,  lines: [['B', 'B'], ['B', 'D']] },                 // 37%
  { id: 2,  name: 'Amber Spire', clan: 'sunlit',      pts: 4, steal: true,  lines: [['M'], ['B'], 9] },                        // 24%
  { id: 3,  name: 'Dewdrop Glade', clan: 'sunlit',      pts: 2, steal: true,  lines: [['M', 'M'], 5] },                          // 50%
  { id: 4,  name: 'Snowdrift Spire', clan: 'frost',       pts: 1, steal: true,  lines: [['B', 'B'], ['D'], 3] },                   // 62%
  { id: 5,  name: 'Icicle Crag', clan: 'frost',       pts: 3, steal: true,  lines: [['B', 'D'], ['D', 'D']] },                 // 37%
  { id: 6,  name: 'Rimewatch', clan: 'frost',       pts: 2, steal: true,  lines: [['B'], 9] },                               // 40%
  { id: 7,  name: 'Bramble Fort', clan: 'thistle',     pts: 4, steal: true,  lines: [['D', 'D'], 7] },                          // 24%
  { id: 8,  name: 'Thornwick Keep', clan: 'thistle',     pts: 3, steal: true,  lines: [['M'], ['B', 'D'], 4, 3] },                // 33%, 4 lines
  { id: 9,  name: 'Nettlewatch', clan: 'thistle',     pts: 1, steal: true,  lines: [['M'], ['B', 'B'], 3] },                   // 62%
  { id: 10, name: 'Aurora Reach', clan: 'starlight',   pts: 1, steal: true,  lines: [['M'], ['D', 'D']] },                      // 66%, partial gift
  { id: 11, name: 'Moonwell Bastion', clan: 'starlight',   pts: 2, steal: true,  lines: [['B', 'B'], 5] },                          // 50%
  { id: 12, name: 'Gloomthorn Mire', clan: 'shadowbriar', pts: 4, steal: true,  lines: [['D', 'D'], 6, 3] },                       // 27%
  { id: 13, name: 'Nightshade Fen', clan: 'shadowbriar', pts: 1, steal: true,  lines: [['M'], ['B'], ['D'], 2] },                 // 92%, gift, 4 lines
  { id: 14, name: 'The Eternal Glade', clan: 'throne',      pts: 3, steal: false, lines: [['M', 'M'], ['B', 'D']] },                 // 39%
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
