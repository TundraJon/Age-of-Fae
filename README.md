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

## Build Log

18. **Bold finishes clans, calmer dice play** — `src/games/fae.js` + inlined copy in `index.html`: Bold ranks clans it holds 2+ cards of (or is one short of) first, fewest missing first; Bold preset noise 1.2 to 0.6 in the inlined `brain`; version 0.06. Worked? Yes, 0 JS errors; Bold picked the one-short card 84% of rolls (rest is the 15% noise), Cautious vs Bold 4-6, three-way Bold 4 / Cautious 3 / Balanced 3, full Solo games at Bold and Cautious through the UI.
19. **Art pass A: symbol icons** — `index.html`: flat bold SVG icons for Monarch, Moonbeam, Dragonfly and Sprite (`ICONS`, one source for inline use and dice faces), replacing the emoji on cards, lines, placed dice and all six die faces; steal badge sized for the new crown; version 0.07. Worked? Yes, 0 JS errors; screenshot of table and rolled dice checked, full Solo and Pass & Play games through the UI.
20. **Art pass B: clan art** — `index.html`: a flat bold crest per clan (`CLAN_CRESTS`: sun, ice crystal, thistle, star, briar, throne), shown in the clan label, pile chips and locked sets, plus a faint watermark crest and an inner frame ring on every card; version 0.08. Worked? Yes, 0 JS errors; screenshots of all six crests, the card grid, piles and a locked set checked, full Solo and Pass & Play games through the UI.
21. **Table layout: bottom dock and info tiles** — `index.html`: the 7 dice sit in one row in a fixed dock at the bottom with Roll / Sacrifice above them; centre cards are 3-column info tiles (clan outline, crest and points left, lines in a column right); tapping a tile opens the full card above the dock (X puts it back), and the first line filled or die sacrificed on it makes it the turn's target (`inspectId`, `sheetEl`, `drawDock`, `tileEl`); top of the game screen tightened; version 0.09. Worked? Yes, 0 JS errors; full Solo games (Balanced, Cautious, Bold) and a Pass & Play game through the new flow, X and steal sheet (extra Monarch line) exercised. All 14 tiles fit on one screen from about 800 px tall; shorter phones scroll a little.
22. **Portrait card view, How to play, no on-screen instructions** — `index.html`: the opened card is a portrait card (name banner, big points, clan tab with size boxes, crest art left, lines right, steal line left of line 1) over a dimmed table with a window-level X at the top-right (`drawCardView`, `.cardlayer`; renamed from `.sheet`, which clashed with the settings sheet); the instruction line under the scores is gone (status only); menu gets a generic How to play sheet (`HOW_TO_PLAY`); version 0.10. Worked? Yes, 0 JS errors; full Solo game with open, X, line, sacrifice and steal card (steal line on row one) checked, screenshots of card and How to play.
