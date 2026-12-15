# Age-of-Fae
Age of (genre here) 

## Build Queue

**Not yet authorized.** Needs "go ahead and build it". Target version column is required for every entry.

| # | Item | Target version | Spec |
|---|------|----------------|------|
| 20 | **AI gives up the moment the card is lost** | v0.24 | Bots currently never see `GIVEUP`, so a doomed bot sacrifices a die and keeps re-rolling to the bust (Jon watched: 4 dice, needs a crown + 7 Sprites, rolled neither, then wasted ~10 s of sacrifices and rolls). Fix: when `cannotFinish(state)` is true on the bot's turn, `botAction` returns `GIVEUP` immediately (stops filtering it in `candidatePlans`/`botAction`). Same outcome as the bust, minus the dead time. Rules and non-doomed play unchanged. Replaces the Planner idea of the same name. *(Added by Claude. Change before authorizing if wanted.)* |
| 21 | **Opened-card cleanup: check-only lines, greyed done lines, fixed points, full-card crest, steal crown in the corner** | v0.24 | In the opened card (`drawCardView`): (a) a completed line shows only the ✓ (left of the line), no dice icons, so a 7-Sprite line isn't a pile of dice; (b) the big points number never moves when a ✓ appears; (c) the clan crest becomes a faint watermark across the whole card (centred, behind the lines), fixed in place, not just behind the points; stays `pointer-events:none`. Lines are not resized by (a), so nothing shifts. (d) Completed lines are slightly greyed out (reduced opacity, still readable) so it's obvious they no longer need filling. (e) Steal crown (was #22): When opening a card to steal it from another player, the crown marker moves to the card's top-left corner (a badge on the card itself) instead of sitting beside line one, so it no longer looks like line one is part of the steal or needs one roll. Line one renders like any other line. **Jon's rule:** clear space between the crown and line one, so it's obvious the steal is a separate option, not part of line one. *(Added by Claude. Change before authorizing if wanted.)* |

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








31. **Fairy icon: legs gap cleared, wings 30%** — `index.html`: the gap between her legs is cut out of the solid silhouette (it was showing as a blue strip once the white path went), wing opacity 55% to 30%; version 0.19. Worked? Yes, 0 JS errors; checked at 300px and icon size (screenshots).

32. **Fairy icon touch-ups** — `index.html` + `reference/fairy-small.svg`: hair streak made hair brown, shoulder patch dress blue, 3 skin bumps removed (2 on the left arm vanish into the wing, the right-hand one takes the sleeve colour), blue line down the right leg made brown, shoes the same red, flesh on the right shoe red, shoe-top brown line completed; reference also gets the white sliver removed and legs gap cut (original wing colours kept); version 0.20. Worked? Yes, 0 JS errors; checked zoomed crops and at icon size.

33. **Give up beside the main button** — `src/games/fae.js` (`cannotFinish` also true after a roll where nothing fits and any sacrifice leaves too few dice) + inlined copy and dock in `index.html`: Give up is a 20% button left of Roll/Sacrifice (80%), never instead of it; version 0.21. Worked? Yes, 0 JS errors; 400 random games, Give up legal exactly by the rule and every sacrifice from a flagged state is unfinishable; split dock measured 20%/44px with steady height; full Solo and Pass & Play games pass.

34. **Random AI style (🎲) and Solo max 4 players (Queue #17, #18)** — `index.html`: fourth AI-level button 🎲 (aria-label Random; `RANDOM_STYLE`, `segment()` takes an optional aria label) gives each AI its own random style at game start, stored in the seat so Resume replays it, hidden until play; `MAX_SOLO = 4` caps the Solo stepper and an older 5-player setting loads as 4 (Pass & Play and saved 5-seat games untouched); version 0.22. Worked? Yes, 0 JS errors; all three styles appeared over 8 starts, Resume kept the styles, fixed Bold still gives Bold AIs, plus disabled at 4, full Solo game passes.

35. **Centre compresses as cards leave (Queue #20)** — `index.html`: `compact()`, `pairOk()`, `rowsUsed()`; `relocate` keeps 6 and 14 together; empty rows are skipped when drawing. v0.23. Worked? Yes, 0 JS errors (6 Solo games, 2094 table checks: pair always together, rows never above ceil(cards/3)).
