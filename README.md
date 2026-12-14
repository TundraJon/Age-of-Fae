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
| 2 | **Art pass B: clan art** | Crest, card frame and pattern for each of the 6 clans, flat and bold. Next after icons (Build Log #19). |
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

## Build Log

15. **AI personalities** — `src/games/fae.js` + inlined copy in `index.html`: Bold and Cautious now pick their target by rule (`pickTarget`, line odds via `lineOdds`, `covers`), Balanced unchanged; version 0.03. Worked? Yes, 0 JS errors; 16-game bot runs: Cautious beat Balanced 13-3, Balanced beat Bold 13-3, Cautious beat Bold 12-4; full Solo games at Bold and Cautious through the UI.
16. **Bold clan-first and 15% noise** — `src/games/fae.js` + inlined copy in `index.html`: Bold ranks by clan set value (Frost/Starlight tie to the clan with fewer cards) then card points; Bold and Cautious go for a different card 15% of target picks (`pickTarget` wraps `ruleTarget`); version 0.04. Worked? Yes, 0 JS errors; noise measured 14-15% over 3000 random states, one-legal-target crash fixed, 10 Bold vs Cautious games (Cautious 9-1), full Solo games at Bold and Cautious through the UI.
17. **Bold hardest-two test** — `src/games/fae.js` + inlined copy in `index.html`: Bold takes the first ranked card where the roll covers one of its two hardest lines (easy-line-only picks left to the 15% noise); version 0.05. Worked? Yes, 0 JS errors; 10 three-way games (Balanced 4, Bold 3, Cautious 3), full Solo games at Bold and Cautious through the UI.
18. **Bold finishes clans, calmer dice play** — `src/games/fae.js` + inlined copy in `index.html`: Bold ranks clans it holds 2+ cards of (or is one short of) first, fewest missing first; Bold preset noise 1.2 to 0.6 in the inlined `brain`; version 0.06. Worked? Yes, 0 JS errors; Bold picked the one-short card 84% of rolls (rest is the 15% noise), Cautious vs Bold 4-6, three-way Bold 4 / Cautious 3 / Balanced 3, full Solo games at Bold and Cautious through the UI.
19. **Art pass A: symbol icons** — `index.html`: flat bold SVG icons for Monarch, Moonbeam, Dragonfly and Sprite (`ICONS`, one source for inline use and dice faces), replacing the emoji on cards, lines, placed dice and all six die faces; steal badge sized for the new crown; version 0.07. Worked? Yes, 0 JS errors; screenshot of table and rolled dice checked, full Solo and Pass & Play games through the UI.
