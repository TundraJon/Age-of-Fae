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
| 5 | **Tap-and-hold icon tooltip** | Names each symbol (Monarch, Moonbeam, Dragonfly, Sprite) for new players. |
| 6 | **High-contrast icon mode** | Settings toggle for thicker outlines and stronger fills. |
| 8 | **Text size option in Settings** | The CSS already scales with `html[data-text]`; only the setting is missing. |
| 9 | **Bot moods and chatter** | Reuse the Diceverse mood lines for the AI seats (`moods.js` kept from Diceverse, Jon confirmed). |
| 13 | **AI level names** | Levels are now personalities (Balanced, Bold, Cautious), not strength tiers; consider relabeling the setup menu. |
| 14 | **Pocket print layout** | Printable card set with the d6 key (1-3 Sprite, 4 Moonbeam, 5 Dragonfly, 6 Monarch).  |
| 16 | **SVG number font** | Custom styled numerals (points on the opened card, tile points, scores). Design talk first. |
| 19 | **Card redesign before any sale (IP)** | The exact card set, clans, points and battle lines are Knizia's: fine for a private prototype, must be redesigned before selling on Google Play (see `DESIGN_NOTES.md`). Was listed in the old Queue's step 7. **Chosen: new set balanced by maths.** Balance model (Jon): per-line odds from the dice combos; card difficulty from its lines; clan difficulty from its cards (how many, how hard); set value must pay for that whole-clan difficulty. All factors in before any build. Baseline per-card one-turn capture (Balanced bot) ranged 27% to 92%. Not yet authorized. **Exact odds (optimal play, committed before the roll; steal in brackets):** c1 92 (79), c2 43 (23), c3 34 (24), c4 37 (20), c5 33 (18), c6 87 (64), c7 66 (51), c8 69 (35), c9 66 (57), c10 27 (21), c11 37 (14), c12 57 (32), c13 46 (28), c14 27. Value per expected attempt by clan: frost 1.40, thistle 1.34, shadowbriar 1.27, starlight 1.24, sunlit 1.10, throne 0.80. Matches the bot simulation within about 4 points. **Card score (statistician model):** odds p (already includes the line count, since each line costs a roll and a smaller dice pool) x value v, where v = card pts + (clan set value - clan card pts) / cards in clan. Index vs mean (1.28): c6 1.81, c8 1.34, c1 1.26, c12 1.11, c4 1.08, c11 1.00, c10 0.95, c5 0.93, c2 0.92, c13 0.89, c7 0.85, c9 0.77, c14 0.62, c3 0.46. Clan avg: frost 1.54, thistle 1.35, shadowbriar 1.29, starlight 1.25, sunlit 1.19, throne 0.80. Script not kept (scratch). **Design decisions so far (Jon):** keep 6 clans / 14 cards; fixed symbol roles for every theme (Sprite = common with number, Moonbeam + Dragonfly = the only pair that shares a line, Monarch = leader, stands alone, carries the steal line); themes only reskin names/art/colour, never lines. Redesign changes only clan sizes, set values, points and line shapes. Set must not feel like a pure Age of War reskin, so add ONE signature twist: **Glamour token.** Spend one token (once per turn) to roll one extra 8th die, choosing either the Sprite die (faces 1,1,2,2,3,3) or the Symbol die (faces Moonbeam x2, Dragonfly x2, Monarch x2); one token pays for either. **Earning rule (Jon):** a token on a bust with at most 1 line left unfilled (near miss), OR a first roll of 6+ Sprites (about 6% of turns). Cap 2 tokens (my default, change if wanted). **Token pricing (exact, scratch script):** one token adds +6 to +35 points of capture odds per card (hard cards gain most: c14 27>61, c3 34>68, c11 37>70; easy c1 92>98, c6 87>97); steals gain about +25 to +35 (c11 14>44). With the rule as written, near-miss bust fires on 45% of turns (every bust on 1-line cards counts) plus 6% from 6+ Sprites, so a token is held about 51% of turns: set-value per attempt rises from 0.8-1.4 to 1.3-1.8. TOO STRONG as written; earning rule must be tightened before set values are tuned. Decision to leave steals easier: Jon chose option 1. **Revised (Jon):** Glamour token only on a first roll of 6+ Sprites (about 6% of turns; extra 8th die, Sprite or Symbol, one token pays for either). Scoring twist wanted: first player in the game to complete any clan gets +1 (not yet specced; reading to confirm). **Draft set A (exact odds, first pass, not authorized):** Sunlit set 11: [D,D][B][M,M] 4pts 21% | [5][3][B,D] 2pts 49% | [B,D] 1pt 88% | [3][7][D] 2pts 55%. Frost set 9: [6][5][D] 3pts 41% | [5][D][B,B][B] 3pts 19% | [D][M] 1pt 98%. Thistle set 4: [M][D][5] 1pt 80% | [B][M,M] 2pts 66%. Starlight set 7: [M][D,D] 1pt 66% | [7][B][4] 3pts 31%. Shadowbriar set 6: [B,B][B,D] 3pts 37% | [M][B][7] 2pts 52%. Throne set 4: [5][3][M][B,D] 4pts 26%. Score range 0.70 to 1.65 (original 0.46 to 1.81). Known weak spots: frost 4-line-ish card at 19%, one 98% gift card. Not yet authorized. |
| 25 | **Alternate themes (re-skins of the same 14 cards)** | Jon supplied four full themes, stored verbatim in `reference/alt-themes.md`: Theme 2 Sci-Fi / Fleet Command, Theme 3 Cyberpunk Heist, Theme 4 Pirate Raids, Theme 5 Fantasy Siege (Theme 1 is the current Fae game). Each maps the same 14 cards and 6 clans (Oda 4, Tokugawa 3, Chosokabe 2, Uesugi 2, Mori 2, Shimazu 1) and the same dice (Infantry 1-3, Archery, Cavalry, Daimyo) to new names. **Decided by Jon:** the theme is picked in the menu (one app, a theme setting that is saved with the other settings). Each theme needs its own six clan crests, four symbol icons, card names, clan names and colours (confirmed). **Order (decided by Jon):** finish the game details first (the other Planner items), then start the themes, since they are cosmetic. **Structure (decided by Jon):** each theme is a set of separate files in this repo (e.g. `themes/<name>/` with its names, colours and icons), inlined into the single `index.html` at build time like `fae.js` is today, so the app stays one offline file (no runtime fetching from any repository). **Saves (decided by Jon):** one saved game per theme, however many themes exist. The menu shows a Resume button for each saved theme, labelled with the theme name (e.g. "Resume game (Pirate Raids)"), each with its own trash button and delete confirmation. Starting a new game in a theme replaces only that theme's save. This replaces today's single save slot (`fae:` key); the existing save should be migrated to the Fae theme. A saved game keeps the theme it was started in (decided by Jon), so changing the menu theme never alters a game in progress. Still open: the art for each theme. Rules code does not change; only names, icons and colours. Not authorized, design first. *(Added by Claude.)* |

## Build Log








36. **AI gives up when doomed; opened-card cleanup (Queue #20, #21)** — `src/games/fae.js` (`candidatePlans` returns GIVEUP when `cannotFinish`), `index.html` (`drawCardView`: check-only lines with a reserved slot, dimmed done lines, full-card `.cvmark` crest watermark, steal crown as `.stealbadge` in the top-left corner). v0.24. Worked? Yes, 0 JS errors (3 Solo games: points number and watermark never moved, badge never touched line one).

37. **Custom symbol icons + steal crown size (Planner #24, Queue #23)** — `index.html`: `ART` (Monarch, Moonbeam, Dragonfly, Sprite from `reference/dice-*-simple.svg`), `SPRITE_LOOKS` (Sprite 1 black/blue/tan, 2 pink/purple/medium-brown, 3 blonde/green/light), `artUri`, `.symimg` (lines, tiles, card, dice faces); steal badge crown 1.7rem. v0.25. Worked? Yes, 0 JS errors (Solo game, steal flow, table and dice screenshots).

38. **"1 card" grammar (Planner #11)** — `index.html`: the score chip and the results line say "1 card", not "1 cards". v0.26. Worked? Yes, 0 JS errors (2 Solo games; "1 card" shown 25 times, "1 cards" never).

39. **Clan size boxes fill (Planner #15)** — `index.html` (`drawCardView`, `.cvsize i.on`): the boxes under the clan tab fill for the clan's cards the player to move already holds; empty ones are outlined. v0.27. Worked? Yes, 0 JS errors (Solo game, up to N boxes always, same 16px size, screenshot checked).

40. **Dice sounds, offline via service worker (Planner #4)** — `sounds/` (shake + roll1-6 from HeroDice), `sw.js` (adapted from HeroDice, cache `ageoffae-cache-v1`), `index.html` (`playSound`, `sfxShake`/`sfxRoll` in `run()`, Sound On/Off in Settings saved as `settings.sound`, service-worker registration). v0.28. Worked? Yes, 0 JS errors (served over http: sounds and page cached, shake then roll6 one second later for 7 dice, silent when off, setting saved; Solo game).

*Declined by Jon: #10 highlight fillable lines, #12 Bold fallback rule.*
