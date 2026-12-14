# Age-of-Fae
Age of (genre here) 

## Build Queue

**Not yet authorized.** Needs "go ahead and build it".

**#1 Fae Courts: Age of War 1:1 clone** | Target version: v0.1 | Full notes: `DESIGN_NOTES.md`

Build order (each step its own build and commit):
1. **Card data:** the 14 cards as data (id, name, clan, points, lines, steal box). Clan set values are one editable table (verified by Jon): Sunlit 10, Frost 8, Thistle 4, Starlight 8, Shadowbriar 5, High Fae Throne 3 (locks only). A completed clan scores its set value INSTEAD of its cards' printed points (max 38).
2. **Game module `fae.js`** (pattern of `pig.js`): pure `setup / legalActions / apply / observe / isOver / result`. Covers one line per roll, Sprite sums (>=), sacrifice and reroll, bust, steal with the extra Monarch line, clan locking, end condition, scoring, tiebreakers.
3. **Reused Diceverse modules** (`rng`, `dice-pool`, `engine`, `scheduler`, `save`, `roster`): inlined into one self-contained `index.html`, no CDN.
4. **Engine change:** `sameAction` in `engine.js` extended with Fae payload fields (target card, line, dice ids). *(Added by Claude. Change before authorizing if wanted.)*
5. **Bot:** new `candidatePlans`, `rollout` (one card attempt), `turnValue` for `brain.js`. Bots may attack unlocked cards, Monarch steal line included. No hidden info, so no card-dealing sampler.
6. **UI:** card table, 7 dice (Sprite faces show 1/2/3, other faces icon only), line placement, Pass & Play cover, solo vs AI.
7. **Later, not in v0.1:** Fae art pass, pocket print layout with d6 key (1-3 Sprite, 4 Moonbeam, 5 Dragonfly, 6 Monarch), card redesign before any sale (IP).

Keep from Diceverse: `moods.js` and avatars (Jon confirmed). Open: score panels (`panels.js`), not yet decided.

## Build Planner

_Empty — nothing here yet._

## Build Log

1. **Bare index.html skeleton** — `index.html` (doctype, viewport meta, title, empty body). Worked? Yes, 0 JS errors.
