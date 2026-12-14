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

1. **Bare index.html skeleton** — `index.html` (doctype, viewport meta, title, empty body). Worked? Yes, 0 JS errors.
2. **Card data** — `src/games/fae-data.js` (`CLANS` table, `CARDS`, `validateCards`). Worked? Yes, 0 JS errors; 14 cards, clan pts 7/6/3/7/4/3, set max 38.
3. **Rules module `fae.js`** — `src/games/fae.js` (setup/legalActions/apply/score/result), `src/blocks/dice-pool.js` copied in as its dependency. Worked? Yes, 0 JS errors; 300 random 3-seat games all finish, 14 cards conserved.
4. **Diceverse modules inlined** — `index.html` single `<script type="module">`: rng, dice-pool, scheduler, engine, save, ai/roster + avatars (roster dependencies), shell/roster. Imports/exports stripped. Worked? Yes, 0 JS errors; inlined engine ran and replayed a full Fae game.
5. **Engine `sameAction`** — `index.html` inlined engine now compares `card` and `line`. Worked? Yes, 0 JS errors; bad card/line rejected, full game replays.
6. **Bot** — `fae.js` hooks (`candidatePlans`, `rollout`, `turnValue`, `botHints`, seat `turns`); `brain.js` inlined in `index.html`; all three presets. Worked? Yes, 0 JS errors; balanced bot beat random 19-1, ~53 ms avg per decision.
7. **6a Shell and setup** — `index.html`: fae rules inlined as one namespace, setup screen (mode, players, AI level), start / resume / autosave, placeholder game screen, base CSS. Storage keys prefixed `fae:`. Worked? Yes, 0 JS errors; start, reload, resume, mid-game replay, corrupt-save fallback all checked at 360 px.
8. **6a2 Players and Avatar Builder** — `index.html`: Settings sheet (name, Avatar Builder, favorite color), full-screen Players screen (check, drag/keyboard reorder, add, delete with confirm, roll for first), Pass & Play seats from the stored roster. Ported from the Diceverse excerpt; added `openSheet`, `flatDieSvg`, `reduced`. Worked? Yes, 0 JS errors; checked at 360 px incl. drag reorder, 5-player cap, persistence.
9. **Color fix** — `index.html`: Settings only greys out taken colours in Pass & Play; menu line now runs `fixColorClashes` so a colour picked in Solo vs AI cannot clash in Pass & Play. Worked? Yes, 0 JS errors; green pickable vs AI, no duplicate colours in Pass & Play.
10. **6b Table view** — `index.html`: 14 card tiles (lines, points, clan colour, steal badge), per-player piles with locked sets face-down, score chips, turn line; `drawGame()` redraws from state for 6c. Emoji/SVG symbols are placeholders. Worked? Yes, 0 JS errors; every card checked against the data, mid-game save with a locked clan checked, no overflow at 360/320 px.
11. **6c Turn flow** — `index.html`: `dice.js` inlined (3D dice, Sprite faces 1/2/3, dragonfly picture face), turn panel (roll, tap target in centre or an opponent pile, tap dice then line with Sprite trimming, tap a line alone to auto-pick, sacrifice), result-dependent UI waits for the dice to settle. Worked? Yes, 0 JS errors; a full 2-player game played through the UI to the end with scores matching a replay of the saved log at every checkpoint; trim, steal extra line, sacrifice and no-fit messages checked.
12. **6d AI driver, pass cover, results** — `index.html`: AI turns via `brain.js` with thinking delay and throw direction, "Pass the phone" cover, game-over sheet with standings, breakdown and tiebreaker text, New game / Menu. Worked? Yes, 0 JS errors; full Solo vs AI and Pass & Play games played to the results.
13. **Version number** — `index.html`: `APP_VERSION` constant (0.01) shown beside the title on the menu and game headers. Bump 0.01 each build. Worked? Yes, 0 JS errors.
14. **Version format** — `index.html`: shown as (v0.02) in parentheses; version bumped to 0.02. Worked? Yes, 0 JS errors.
