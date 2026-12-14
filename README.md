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

_Empty — nothing here yet._

## Build Log

12. **6d AI driver, pass cover, results** — `index.html`: AI turns via `brain.js` with thinking delay and throw direction, "Pass the phone" cover, game-over sheet with standings, breakdown and tiebreaker text, New game / Menu. Worked? Yes, 0 JS errors; full Solo vs AI and Pass & Play games played to the results.
13. **Version number** — `index.html`: `APP_VERSION` constant (0.01) shown beside the title on the menu and game headers. Bump 0.01 each build. Worked? Yes, 0 JS errors.
14. **Version format** — `index.html`: shown as (v0.02) in parentheses; version bumped to 0.02. Worked? Yes, 0 JS errors.
15. **AI personalities** — `src/games/fae.js` + inlined copy in `index.html`: Bold and Cautious now pick their target by rule (`pickTarget`, line odds via `lineOdds`, `covers`), Balanced unchanged; version 0.03. Worked? Yes, 0 JS errors; 16-game bot runs: Cautious beat Balanced 13-3, Balanced beat Bold 13-3, Cautious beat Bold 12-4; full Solo games at Bold and Cautious through the UI.
16. **Bold clan-first and 15% noise** — `src/games/fae.js` + inlined copy in `index.html`: Bold ranks by clan set value (Frost/Starlight tie to the clan with fewer cards) then card points; Bold and Cautious go for a different card 15% of target picks (`pickTarget` wraps `ruleTarget`); version 0.04. Worked? Yes, 0 JS errors; noise measured 14-15% over 3000 random states, one-legal-target crash fixed, 10 Bold vs Cautious games (Cautious 9-1), full Solo games at Bold and Cautious through the UI.
