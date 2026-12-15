# Age-of-Fae
Age of (genre here) 

## Build Queue

**Not yet authorized.** Needs "go ahead and build it". Target version column is required for every entry.

| # | Item | Target version | Spec |
|---|------|----------------|------|
| 20 | **Compress the centre as cards leave** | v0.23 | Whenever the remaining centre cards fit in one row fewer (14 cards = 5 rows; after 2 are taken, 12 = 4 rows), the table drops its bottom row. Only the tiles from the dropped (last) row move: each goes into a gap in an earlier row, chosen so the table height never grows (the two 4-line cards 6 and 14 keep sharing a row). Done inside `nextLayout()` with the seeded RNG, so Resume rebuilds the same table. Busted centre cards still relocate into a gap without growing the height (`relocate`). **Jon's rules (decided):** after Resume the same cards must be in the centre, but their order does not matter; the two 4-line cards (6 and 14) must share a row at all times while both are in the centre. I enforce the pair rule with a check after every layout change and test it across many random games. Goal: the whole table plus dice stays on one screen while picking. This trades the v0.11 "tiles never move" rule for at most 2 tiles jumping once per row drop. *(Added by Claude. Change before authorizing if wanted.)* |

## Build Planner

Ideas only, not authorized. Needs design talk, then Queue, then "go ahead and build it".

| # | Idea | Notes |
|---|------|-------|
| 3 | **Art pass C: table** | Dice faces polish, background texture, pile areas. After B. |
| 4 | **Dice roll sound** | Short roll sound, with a mute toggle in Settings. |
| 5 | **Tap-and-hold icon tooltip** | Names each symbol (Monarch, Moonbeam, Dragonfly, Sprite) for new players. |
| 6 | **High-contrast icon mode** | Settings toggle for thicker outlines and stronger fills. |
| 8 | **Text size option in Settings** | The CSS already scales with `html[data-text]`; only the setting is missing. |
| 9 | **Bot moods and chatter** | Reuse the Diceverse mood lines for the AI seats (`moods.js` kept from Diceverse, Jon confirmed). |
| 10 | **Highlight fillable lines** | Mark which lines the current dice can fill. |
| 11 | **Grammar fix "1 cards"** | Score chip should read "1 card". |
| 12 | **Bold fallback rule** | When no card passes the hardest-two test, take the highest-clan card with the easiest hardest line, not just the top card. |
| 13 | **AI level names** | Levels are now personalities (Balanced, Bold, Cautious), not strength tiers; consider relabeling the setup menu. |
| 14 | **Pocket print layout** | Printable card set with the d6 key (1-3 Sprite, 4 Moonbeam, 5 Dragonfly, 6 Monarch).  |
| 15 | **Fill the clan size boxes** | The boxes under the clan tab on the opened card could fill for cards you hold in that clan. |
| 16 | **SVG number font** | Custom styled numerals (points on the opened card, tile points, scores). Design talk first. |
| 19 | **Card redesign before any sale (IP)** | The exact card set, clans, points and battle lines are Knizia's: fine for a private prototype, must be redesigned before selling on Google Play (see `DESIGN_NOTES.md`). Was listed in the old Queue's step 7. |

## Build Log








30. **Fairy icon: blue wings, white patch removed** — `index.html`: wing paths recoloured to pale-to-sky blue shades by lightness at 55% opacity (including the brown lower-left lobe, now masked too); the white sliver between her legs deleted; version 0.18. Worked? Yes, 0 JS errors; checked at 300px and icon size (screenshots).

31. **Fairy icon: legs gap cleared, wings 30%** — `index.html`: the gap between her legs is cut out of the solid silhouette (it was showing as a blue strip once the white path went), wing opacity 55% to 30%; version 0.19. Worked? Yes, 0 JS errors; checked at 300px and icon size (screenshots).

32. **Fairy icon touch-ups** — `index.html` + `reference/fairy-small.svg`: hair streak made hair brown, shoulder patch dress blue, 3 skin bumps removed (2 on the left arm vanish into the wing, the right-hand one takes the sleeve colour), blue line down the right leg made brown, shoes the same red, flesh on the right shoe red, shoe-top brown line completed; reference also gets the white sliver removed and legs gap cut (original wing colours kept); version 0.20. Worked? Yes, 0 JS errors; checked zoomed crops and at icon size.

33. **Give up beside the main button** — `src/games/fae.js` (`cannotFinish` also true after a roll where nothing fits and any sacrifice leaves too few dice) + inlined copy and dock in `index.html`: Give up is a 20% button left of Roll/Sacrifice (80%), never instead of it; version 0.21. Worked? Yes, 0 JS errors; 400 random games, Give up legal exactly by the rule and every sacrifice from a flagged state is unfinishable; split dock measured 20%/44px with steady height; full Solo and Pass & Play games pass.

34. **Random AI style (🎲) and Solo max 4 players (Queue #17, #18)** — `index.html`: fourth AI-level button 🎲 (aria-label Random; `RANDOM_STYLE`, `segment()` takes an optional aria label) gives each AI its own random style at game start, stored in the seat so Resume replays it, hidden until play; `MAX_SOLO = 4` caps the Solo stepper and an older 5-player setting loads as 4 (Pass & Play and saved 5-seat games untouched); version 0.22. Worked? Yes, 0 JS errors; all three styles appeared over 8 starts, Resume kept the styles, fixed Bold still gives Bold AIs, plus disabled at 4, full Solo game passes.
