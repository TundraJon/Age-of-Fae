# Age-of-Fae
Age of (genre here) 

## Build Queue

**Not yet authorized.** Needs "go ahead and build it".

**#1 Fae Courts: Age of War 1:1 clone** | Target version: v0.1 | Full notes: `DESIGN_NOTES.md`

Build order (each step its own build and commit):
1. **Card data:** built, see Build Log #2.
2. **Game module `fae.js`:** built, see Build Log #3.
3. **Reused Diceverse modules:** built, see Build Log #4.
4. **Engine change:** built, see Build Log #5.
5. **Bot:** built, see Build Log #6.
6. **UI:** card table, 7 dice (Sprite faces show 1/2/3, other faces icon only), line placement, Pass & Play cover, solo vs AI.
7. **Later, not in v0.1:** Fae art pass, pocket print layout with d6 key (1-3 Sprite, 4 Moonbeam, 5 Dragonfly, 6 Monarch), card redesign before any sale (IP).

Keep from Diceverse: `moods.js`, avatars and score panels `panels.js` (Jon confirmed). No open questions.

## Build Planner

Ideas only, not authorized. Needs design talk, then Queue, then "go ahead and build it".

| # | Idea | Notes |
|---|------|-------|
| 3 | **Art pass C: table** | Dice faces polish, background texture, pile areas. After B. |
| 4 | **Dice roll sound** | Short roll sound, with a mute toggle in Settings. |
| 5 | **Tap-and-hold icon tooltip** | Names each symbol (Monarch, Moonbeam, Dragonfly, Sprite) for new players. |
| 6 | **High-contrast icon mode** | Settings toggle for thicker outlines and stronger fills. |
| 7 | **Menu logo icon** | Menu hero still uses the 🧚 emoji; swap for the Sprite SVG. |
| 8 | **Text size option in Settings** | The CSS already scales with `html[data-text]`; only the setting is missing. |
| 9 | **Bot moods and chatter** | Reuse the Diceverse mood lines for the AI seats. |
| 10 | **Highlight fillable lines** | Mark which lines the current dice can fill. |
| 11 | **Grammar fix "1 cards"** | Score chip should read "1 card". |
| 12 | **Bold fallback rule** | When no card passes the hardest-two test, take the highest-clan card with the easiest hardest line, not just the top card. |
| 13 | **AI level names** | Levels are now personalities (Balanced, Bold, Cautious), not strength tiers; consider relabeling the setup menu. |
| 14 | **Pocket print layout** | Printable card set with the d6 key (1-3 Sprite, 4 Moonbeam, 5 Dragonfly, 6 Monarch). Already listed in the Queue's step 7. |
| 15 | **Fill the clan size boxes** | The boxes under the clan tab on the opened card could fill for cards you hold in that clan. |
| 16 | **SVG number font** | Custom styled numerals (points on the opened card, tile points, scores). Design talk first. |

## Build Log







29. **Fairy title icon** — `index.html`: the fairy from `reference/fairy-small.svg` (full figure) replaces the 🧚 on the menu and now sits in the in-game header; one shared `<symbol id="fairy">` drawn with `fairyIcon()`; wing paths at 60% opacity with the solid silhouette masked out behind them; version 0.17. Worked? Yes, 0 JS errors; both icons rendered (screenshots), full Solo game passes.

30. **Fairy icon: blue wings, white patch removed** — `index.html`: wing paths recoloured to pale-to-sky blue shades by lightness at 55% opacity (including the brown lower-left lobe, now masked too); the white sliver between her legs deleted; version 0.18. Worked? Yes, 0 JS errors; checked at 300px and icon size (screenshots).

31. **Fairy icon: legs gap cleared, wings 30%** — `index.html`: the gap between her legs is cut out of the solid silhouette (it was showing as a blue strip once the white path went), wing opacity 55% to 30%; version 0.19. Worked? Yes, 0 JS errors; checked at 300px and icon size (screenshots).

32. **Fairy icon touch-ups** — `index.html` + `reference/fairy-small.svg`: hair streak made hair brown, shoulder patch dress blue, 3 skin bumps removed (2 on the left arm vanish into the wing, the right-hand one takes the sleeve colour), blue line down the right leg made brown, shoes the same red, flesh on the right shoe red, shoe-top brown line completed; reference also gets the white sliver removed and legs gap cut (original wing colours kept); version 0.20. Worked? Yes, 0 JS errors; checked zoomed crops and at icon size.

33. **Give up beside the main button** — `src/games/fae.js` (`cannotFinish` also true after a roll where nothing fits and any sacrifice leaves too few dice) + inlined copy and dock in `index.html`: Give up is a 20% button left of Roll/Sacrifice (80%), never instead of it; version 0.21. Worked? Yes, 0 JS errors; 400 random games, Give up legal exactly by the rule and every sacrifice from a flagged state is unfinishable; split dock measured 20%/44px with steady height; full Solo and Pass & Play games pass.
