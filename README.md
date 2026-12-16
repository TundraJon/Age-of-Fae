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
| 4 | **Dice roll sound** | Short roll sound, with a mute toggle in Settings. **Source found (HeroDice repo, `TundraJon/HeroDice`, `sounds/`):** `dice_roll1..6.mp3` (one per dice count, 6 reused above 6; roll1 22 KB, roll2-6 24 KB each), `dice_shake.mp3` (24 KB, plays on pressing ROLL before the dice change), `dice_reset.mp3` (9 KB). HeroDice plays them with `new Audio()` per call (so sounds overlap), swallows autoplay/offline failures with a `.catch`, and keeps a master `sound` flag saved with the settings. **Jon's correction:** HeroDice is offline too, via its service worker (`sw.js`, network-first with a saved copy), which saves the sound files at install time and re-saves them when the version changes; the same can be done here, so the mp3s stay as separate files in `sounds/` (no base64 in `index.html`). Age of Fae has no `sw.js` or manifest yet, so this adds `sw.js` (adapted from HeroDice: cache name `ageoffae-cache-v1`, sounds pre-cached, never given a `?v=`), a registration call in `index.html`, and the `sounds/` folder. Sounds: shake on pressing ROLL, `dice_roll` by dice count (1-6, 7 uses the 6 file) when the dice land. Open: AI rolls sound too (my pick: yes), whether to use `dice_reset` anywhere (my pick: no), mute toggle in the menu settings (my pick: yes, saved with the other settings). Not authorized. *(Added by Claude.)* |
| 5 | **Tap-and-hold icon tooltip** | Names each symbol (Monarch, Moonbeam, Dragonfly, Sprite) for new players. |
| 6 | **High-contrast icon mode** | Settings toggle for thicker outlines and stronger fills. |
| 8 | **Text size option in Settings** | The CSS already scales with `html[data-text]`; only the setting is missing. |
| 9 | **Bot moods and chatter** | Reuse the Diceverse mood lines for the AI seats (`moods.js` kept from Diceverse, Jon confirmed). |
| 13 | **AI level names** | Levels are now personalities (Balanced, Bold, Cautious), not strength tiers; consider relabeling the setup menu. |
| 14 | **Pocket print layout** | Printable card set with the d6 key (1-3 Sprite, 4 Moonbeam, 5 Dragonfly, 6 Monarch).  |
| 16 | **SVG number font** | Custom styled numerals (points on the opened card, tile points, scores). Design talk first. |
| 19 | **Card redesign before any sale (IP)** | The exact card set, clans, points and battle lines are Knizia's: fine for a private prototype, must be redesigned before selling on Google Play (see `DESIGN_NOTES.md`). Was listed in the old Queue's step 7. |
| 25 | **Alternate themes (re-skins of the same 14 cards)** | Jon supplied four full themes, stored verbatim in `reference/alt-themes.md`: Theme 2 Sci-Fi / Fleet Command, Theme 3 Cyberpunk Heist, Theme 4 Pirate Raids, Theme 5 Fantasy Siege (Theme 1 is the current Fae game). Each maps the same 14 cards and 6 clans (Oda 4, Tokugawa 3, Chosokabe 2, Uesugi 2, Mori 2, Shimazu 1) and the same dice (Infantry 1-3, Archery, Cavalry, Daimyo) to new names. **Decided by Jon:** the theme is picked in the menu (one app, a theme setting that is saved with the other settings). Each theme needs its own six clan crests, four symbol icons, card names, clan names and colours (confirmed). **Order (decided by Jon):** finish the game details first (the other Planner items), then start the themes, since they are cosmetic. **Structure (decided by Jon):** each theme is a set of separate files in this repo (e.g. `themes/<name>/` with its names, colours and icons), inlined into the single `index.html` at build time like `fae.js` is today, so the app stays one offline file (no runtime fetching from any repository). **Saves (decided by Jon):** one saved game per theme, however many themes exist. The menu shows a Resume button for each saved theme, labelled with the theme name (e.g. "Resume game (Pirate Raids)"), each with its own trash button and delete confirmation. Starting a new game in a theme replaces only that theme's save. This replaces today's single save slot (`fae:` key); the existing save should be migrated to the Fae theme. A saved game keeps the theme it was started in (decided by Jon), so changing the menu theme never alters a game in progress. Still open: the art for each theme. Rules code does not change; only names, icons and colours. Not authorized, design first. *(Added by Claude.)* |

## Build Log








35. **Centre compresses as cards leave (Queue #20)** — `index.html`: `compact()`, `pairOk()`, `rowsUsed()`; `relocate` keeps 6 and 14 together; empty rows are skipped when drawing. v0.23. Worked? Yes, 0 JS errors (6 Solo games, 2094 table checks: pair always together, rows never above ceil(cards/3)).

36. **AI gives up when doomed; opened-card cleanup (Queue #20, #21)** — `src/games/fae.js` (`candidatePlans` returns GIVEUP when `cannotFinish`), `index.html` (`drawCardView`: check-only lines with a reserved slot, dimmed done lines, full-card `.cvmark` crest watermark, steal crown as `.stealbadge` in the top-left corner). v0.24. Worked? Yes, 0 JS errors (3 Solo games: points number and watermark never moved, badge never touched line one).

37. **Custom symbol icons + steal crown size (Planner #24, Queue #23)** — `index.html`: `ART` (Monarch, Moonbeam, Dragonfly, Sprite from `reference/dice-*-simple.svg`), `SPRITE_LOOKS` (Sprite 1 black/blue/tan, 2 pink/purple/medium-brown, 3 blonde/green/light), `artUri`, `.symimg` (lines, tiles, card, dice faces); steal badge crown 1.7rem. v0.25. Worked? Yes, 0 JS errors (Solo game, steal flow, table and dice screenshots).

38. **"1 card" grammar (Planner #11)** — `index.html`: the score chip and the results line say "1 card", not "1 cards". v0.26. Worked? Yes, 0 JS errors (2 Solo games; "1 card" shown 25 times, "1 cards" never).

39. **Clan size boxes fill (Planner #15)** — `index.html` (`drawCardView`, `.cvsize i.on`): the boxes under the clan tab fill for the clan's cards the player to move already holds; empty ones are outlined. v0.27. Worked? Yes, 0 JS errors (Solo game, up to N boxes always, same 16px size, screenshot checked).

*Declined by Jon: #10 highlight fillable lines, #12 Bold fallback rule.*
