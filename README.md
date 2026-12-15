# Age-of-Fae
Age of (genre here) 

## Build Queue

**Not yet authorized.** Needs "go ahead and build it". Target version column is required for every entry.

| # | Item | Target version | Spec |
|---|------|----------------|------|
| 23 | **Steal crown icon size** | v0.25 | The steal badge (top-left of the opened card) sits outside `.cvlines`, so it misses the `.cvlines svg.sym` size (1.5rem) and renders smaller than every other icon. Give `.stealbadge svg.sym` the line-icon size or slightly larger (1.7rem). **Jon's decision:** the box stays as is (wider, with its ✓ slot); only the crown icon gets bigger. CSS only. *(Added by Claude. Change before authorizing if wanted.)* |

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
| 24 | **Custom SVG dice/line icons (replace the current symbols)** | Jon is supplying tiny SVGs for Sprite, Moonbeam, Dragonfly, Monarch (emoji rejected: they render differently per device, and the 🐞 is a ladybug). Received so far: `reference/dice-sprite.svg` (full fairy with wand, 10 KB) `reference/dice-moonbeam.svg` (smiling crescent-moon face, 6 KB) and `reference/dice-monarch.svg` (jewelled crown, 9 KB) and `reference/dice-dragonfly.svg` (blue-headed dragonfly, 14 KB). All four received. Dragonfly simplified (bold wings and body, no eyes, 4 KB): `reference/dice-dragonfly-simple.svg`, to be used for the dice; the original was too faint at die size. Sprite simplified too (bold outline, solid wings, plain face, straight right leg, 4 KB): `reference/dice-sprite-simple.svg`, the base for the 1/2/3 recolours. Moonbeam simplified (bold outline, one dot eye, 1 KB): `reference/dice-moonbeam-simple.svg`. Monarch simplified (bold outline, three big jewels, 3 KB): `reference/dice-monarch-simple.svg`. All four simplified icons are ready. **Sprite colours (decided by Jon):** Sprite 1 = black hair, blue dress, tan skin (🧚🏼‍♀️); Sprite 2 = the current pink hair and purple suit with medium-brown skin (🧚🏽‍♀️); Sprite 3 = blonde hair, green dress, the current light skin. Made by recolouring `dice-sprite-simple.svg` (hair/suit gradient stops and the two skin fills). Previewed: all three read clearly at 24-110px. Icons go on the dice and in the line/tile/card views. Next step: Jon's go-ahead to build. Plan: repair + shrink it later; make the Sprite variants by recolouring hair, skin and outfit (decided: one recolour per Sprite value, so the 1, 2 and 3 dice each get their own hair/skin/outfit colours). Inline as `<symbol>`s with prefixed gradient IDs, as the title fairy does. Not authorized. *(Added by Claude.)* |

## Build Log








32. **Fairy icon touch-ups** — `index.html` + `reference/fairy-small.svg`: hair streak made hair brown, shoulder patch dress blue, 3 skin bumps removed (2 on the left arm vanish into the wing, the right-hand one takes the sleeve colour), blue line down the right leg made brown, shoes the same red, flesh on the right shoe red, shoe-top brown line completed; reference also gets the white sliver removed and legs gap cut (original wing colours kept); version 0.20. Worked? Yes, 0 JS errors; checked zoomed crops and at icon size.

33. **Give up beside the main button** — `src/games/fae.js` (`cannotFinish` also true after a roll where nothing fits and any sacrifice leaves too few dice) + inlined copy and dock in `index.html`: Give up is a 20% button left of Roll/Sacrifice (80%), never instead of it; version 0.21. Worked? Yes, 0 JS errors; 400 random games, Give up legal exactly by the rule and every sacrifice from a flagged state is unfinishable; split dock measured 20%/44px with steady height; full Solo and Pass & Play games pass.

34. **Random AI style (🎲) and Solo max 4 players (Queue #17, #18)** — `index.html`: fourth AI-level button 🎲 (aria-label Random; `RANDOM_STYLE`, `segment()` takes an optional aria label) gives each AI its own random style at game start, stored in the seat so Resume replays it, hidden until play; `MAX_SOLO = 4` caps the Solo stepper and an older 5-player setting loads as 4 (Pass & Play and saved 5-seat games untouched); version 0.22. Worked? Yes, 0 JS errors; all three styles appeared over 8 starts, Resume kept the styles, fixed Bold still gives Bold AIs, plus disabled at 4, full Solo game passes.

35. **Centre compresses as cards leave (Queue #20)** — `index.html`: `compact()`, `pairOk()`, `rowsUsed()`; `relocate` keeps 6 and 14 together; empty rows are skipped when drawing. v0.23. Worked? Yes, 0 JS errors (6 Solo games, 2094 table checks: pair always together, rows never above ceil(cards/3)).

36. **AI gives up when doomed; opened-card cleanup (Queue #20, #21)** — `src/games/fae.js` (`candidatePlans` returns GIVEUP when `cannotFinish`), `index.html` (`drawCardView`: check-only lines with a reserved slot, dimmed done lines, full-card `.cvmark` crest watermark, steal crown as `.stealbadge` in the top-left corner). v0.24. Worked? Yes, 0 JS errors (3 Solo games: points number and watermark never moved, badge never touched line one).
