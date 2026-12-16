# Age-of-Fae
Age of (genre here) 

## Build Queue

**Not yet authorized.** Needs "go ahead and build it". Target version column is required for every entry.

| # | Item | Target version | Spec |
|---|------|----------------|------|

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
| 25 | **Alternate themes (re-skins of the same 14 cards)** | Jon supplied four full themes, stored verbatim in `reference/alt-themes.md`: Theme 2 Sci-Fi / Fleet Command, Theme 3 Cyberpunk Heist, Theme 4 Pirate Raids, Theme 5 Fantasy Siege (Theme 1 is the current Fae game). Each maps the same 14 cards and 6 clans (Oda 4, Tokugawa 3, Chosokabe 2, Uesugi 2, Mori 2, Shimazu 1) and the same dice (Infantry 1-3, Archery, Cavalry, Daimyo) to new names. **Decided by Jon:** the theme is picked in the menu (one app, a theme setting that is saved with the other settings). Each theme needs its own six clan crests, four symbol icons, card names, clan names and colours (confirmed). **Order (decided by Jon):** finish the game details first (the other Planner items), then start the themes, since they are cosmetic. **Structure (decided by Jon):** each theme is a set of separate files in this repo (e.g. `themes/<name>/` with its names, colours and icons), inlined into the single `index.html` at build time like `fae.js` is today, so the app stays one offline file (no runtime fetching from any repository). **Saves (decided by Jon):** one saved game per theme, however many themes exist. The menu shows a Resume button for each saved theme, labelled with the theme name (e.g. "Resume game (Pirate Raids)"), each with its own trash button and delete confirmation. Starting a new game in a theme replaces only that theme's save. This replaces today's single save slot (`fae:` key); the existing save should be migrated to the Fae theme. A saved game keeps the theme it was started in (decided by Jon), so changing the menu theme never alters a game in progress. Still open: the art for each theme. Rules code does not change; only names, icons and colours. Not authorized, design first. *(Added by Claude.)* |

## Build Log








33. **Give up beside the main button** — `src/games/fae.js` (`cannotFinish` also true after a roll where nothing fits and any sacrifice leaves too few dice) + inlined copy and dock in `index.html`: Give up is a 20% button left of Roll/Sacrifice (80%), never instead of it; version 0.21. Worked? Yes, 0 JS errors; 400 random games, Give up legal exactly by the rule and every sacrifice from a flagged state is unfinishable; split dock measured 20%/44px with steady height; full Solo and Pass & Play games pass.

34. **Random AI style (🎲) and Solo max 4 players (Queue #17, #18)** — `index.html`: fourth AI-level button 🎲 (aria-label Random; `RANDOM_STYLE`, `segment()` takes an optional aria label) gives each AI its own random style at game start, stored in the seat so Resume replays it, hidden until play; `MAX_SOLO = 4` caps the Solo stepper and an older 5-player setting loads as 4 (Pass & Play and saved 5-seat games untouched); version 0.22. Worked? Yes, 0 JS errors; all three styles appeared over 8 starts, Resume kept the styles, fixed Bold still gives Bold AIs, plus disabled at 4, full Solo game passes.

35. **Centre compresses as cards leave (Queue #20)** — `index.html`: `compact()`, `pairOk()`, `rowsUsed()`; `relocate` keeps 6 and 14 together; empty rows are skipped when drawing. v0.23. Worked? Yes, 0 JS errors (6 Solo games, 2094 table checks: pair always together, rows never above ceil(cards/3)).

36. **AI gives up when doomed; opened-card cleanup (Queue #20, #21)** — `src/games/fae.js` (`candidatePlans` returns GIVEUP when `cannotFinish`), `index.html` (`drawCardView`: check-only lines with a reserved slot, dimmed done lines, full-card `.cvmark` crest watermark, steal crown as `.stealbadge` in the top-left corner). v0.24. Worked? Yes, 0 JS errors (3 Solo games: points number and watermark never moved, badge never touched line one).

37. **Custom symbol icons + steal crown size (Planner #24, Queue #23)** — `index.html`: `ART` (Monarch, Moonbeam, Dragonfly, Sprite from `reference/dice-*-simple.svg`), `SPRITE_LOOKS` (Sprite 1 black/blue/tan, 2 pink/purple/medium-brown, 3 blonde/green/light), `artUri`, `.symimg` (lines, tiles, card, dice faces); steal badge crown 1.7rem. v0.25. Worked? Yes, 0 JS errors (Solo game, steal flow, table and dice screenshots).
