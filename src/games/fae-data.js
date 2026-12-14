// Fae Courts card data (Age of War 1:1 clone, Fae-themed). Pure data + one startup check.
// Symbols: M = Fae Monarch, B = Moonbeam (archery), D = Dragonfly (cavalry).
// A line is an array of symbols that must all be placed, or a number N = Sprite dice summing >= N.
// steal: true = the extra standalone Monarch line applies when the card is taken from another player.
// Source of truth: DESIGN_NOTES.md (verified by Jon).

// Clan set values live in ONE table so they can be edited without touching rules code.
// set = score for a completed (locked) clan, REPLACING its cards' printed points.
export const CLANS = {
  sunlit:      { name: 'Sunlit Court',      set: 10, cards: 4 },
  frost:       { name: 'Frost Court',       set: 8,  cards: 3 },
  thistle:     { name: 'Thistle Court',     set: 4,  cards: 2 },
  starlight:   { name: 'Starlight Court',   set: 8,  cards: 2 },
  shadowbriar: { name: 'Shadowbriar Court', set: 5,  cards: 2 },
  throne:      { name: 'High Fae Throne',   set: 3,  cards: 1 }, // locks on capture, no bonus over its 3 pts
};

export const CARDS = [
  { id: 1,  name: 'Dewdrop Glade',     clan: 'sunlit',      pts: 1, steal: true,  lines: [['M'], ['B'], ['D']] },
  { id: 2,  name: 'Amber Spire',       clan: 'sunlit',      pts: 2, steal: true,  lines: [['B'], ['B'], 7] },
  { id: 3,  name: 'Gossamer Meadow',   clan: 'sunlit',      pts: 1, steal: true,  lines: [10] },
  { id: 4,  name: 'Summer Crown Keep', clan: 'sunlit',      pts: 3, steal: true,  lines: [['B'], ['D', 'D'], 5] },
  { id: 5,  name: 'Crystal Hollow',    clan: 'frost',       pts: 3, steal: true,  lines: [['B', 'D'], ['B', 'D'], 3] },
  { id: 6,  name: 'Rimewatch',         clan: 'frost',       pts: 2, steal: true,  lines: [['M'], ['B'], ['D'], 3] },
  { id: 7,  name: 'Icicle Crag',       clan: 'frost',       pts: 1, steal: true,  lines: [['M'], ['B', 'B']] },
  { id: 8,  name: 'Bramble Fort',      clan: 'thistle',     pts: 2, steal: true,  lines: [['M'], 4, 4] },
  { id: 9,  name: 'Nettlewatch',       clan: 'thistle',     pts: 1, steal: true,  lines: [['M', 'M'], ['D']] },
  { id: 10, name: 'Astral Sanctuary',  clan: 'starlight',   pts: 4, steal: true,  lines: [['B', 'B'], ['D', 'D']] },
  { id: 11, name: 'Moonwell Bastion',  clan: 'starlight',   pts: 3, steal: true,  lines: [['M'], ['B', 'D'], 6] },
  { id: 12, name: 'Nightshade Fen',    clan: 'shadowbriar', pts: 2, steal: true,  lines: [['M'], 8] },
  { id: 13, name: 'Mothwing Hold',     clan: 'shadowbriar', pts: 2, steal: true,  lines: [['D', 'D'], 5, 2] },
  { id: 14, name: 'The Eternal Glade', clan: 'throne',      pts: 3, steal: false, lines: [['M', 'M'], ['B'], ['D'], 4] },
];

// Startup sanity check: catches a typo'd clan key or a card-count mismatch before any rules code trusts the data.
// Returns a list of problems (empty = good) instead of throwing, so the UI can decide what to do.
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
