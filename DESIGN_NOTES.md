# Fae Courts (Age of War Reskin) - Project Notes

Handoff file for starting a new Code session. Everything below was decided in planning. **Nothing has been built yet.**

## Working Rules (Jon's preferences)

- Jon Butcher, Orlando FL (Eastern). Builds HTML-based phone apps and RPG/board/dice games.
- Be direct, casual, under 200 words unless asked for more. No filler openers.
- Restate what Jon asked so he can confirm understanding.
- **Do NOT build anything without explicit permission.** If a question is asked, wait for the answer before building. Build credits are precious.
- Do not clean up, optimize, modernize, reformat or "improve" anything unasked. Never add or remove features unasked. Never touch unrelated code.
- Push back on problems. Give a real recommendation instead of "it depends".
- Schedule constraints: no meetings before 9 AM, no work past 10 PM. Sun and Fri are travel/dev days, Mon dress rehearsal, Wed brainstorming/app review.

## Project Goal

A dice-rolling, card-capturing game, played on a virtual table.

1. **Phase 1:** phone app (HTML + `style.css` + `app.js`, OS-independent).
2. **Phase 2:** pocket-sized printable physical version.

**Decision: start as an EXACT 1:1 clone of Reiner Knizia's *Age of War* mechanics and card set, Fae-themed.** Jon knows the original well. A redesign of the cards happens in a later "build planner" step.

**IP warning:** the exact card set, clans, points and battle lines are Knizia's. Fine for a private prototype. Before selling on Google Play or pitching to publishers, the card set must be redesigned.

## Modes (both required)

- Solo vs AI
- Pass-and-play

Jon already has a dice game with AI players, pass-and-play, solo and dice-rolling code. He will upload the relevant parts. The new work is card data + rules engine + UI, hooked into that code.

- **AI is allowed to attack opponents' unlocked cards** (including the extra Monarch steal line).
- The AI's target selection will likely need rewriting for card choice. Flag this when reviewing his code.

## Theme: Fae and Fairy Courts

### Dice (7 dice, identical faces)

| Face | Count | Probability | Fae name | Original |
|---|---|---|---|---|
| Infantry 1 | 1 | 16.7% | Sprite (1) | 1 slash |
| Infantry 2 | 1 | 16.7% | Sprite (2) | 2 slashes |
| Infantry 3 | 1 | 16.7% | Sprite (3) | 3 slashes |
| Archery | 1 | 16.7% | Moonbeam | Archery |
| Cavalry | 1 | 16.7% | Dragonfly | Cavalry |
| Daimyo | 1 | 16.7% | Fae Monarch | Daimyo |

- **Digital dice faces: Sprite icon WITH the number (1, 2 or 3).** Moonbeam, Dragonfly and Monarch show their icon only.
- **Physical pocket version idea:** use plain d6s. 1-3 = Sprite (value 1-3, matches the pips), 4 = Moonbeam, 5 = Dragonfly, 6 = Monarch. Identical odds, no custom dice cost. Print the key on the box lid or a card.

## Rules

### Setup
1. Shuffle all 14 cards and lay them face-up in the center.
2. Give all 7 dice to the starting player.

### Turn
On your turn, try to conquer ONE face-up card, either from the center or an **unlocked** card in front of an opponent.

1. **Roll** all 7 dice.
2. **Choose a target** and commit to it for the rest of the turn.
3. **Fill ONE battle line per roll**, even if the roll could fill several.
   - **Symbol line** (e.g. Moonbeam + Dragonfly, Monarch + Monarch): place matching dice on it.
   - **Numbered Sprite line** (e.g. "8 Sprites"): place one or more Sprite dice whose combined value is **greater than or equal to** the number.
4. **Reroll or sacrifice:**
   - If you filled a line, pick up the remaining unplaced dice and reroll them.
   - If you cannot (or choose not to) fill a remaining line, you MUST sacrifice 1 unplaced die (out of play for the rest of the turn) and reroll the rest.
5. **Capture:** the moment every line on the card is filled, the turn ends. Take the card face-up in front of you.
6. **Bust:** if you cannot fill a line and have no dice left, the turn ends with no capture. Pass the dice clockwise.

### Stealing
Every card in a multi-card clan has a standalone Monarch box in the top-left corner.
- Ignored when attacking a card in the center.
- When taking a face-up card from another player, you must ALSO fill that extra [Monarch] line, on top of all printed lines.
- The 1-card clan (The Eternal Glade) has no such box because capturing it locks it immediately.

### Locking clans
- Collecting ALL cards of one clan immediately groups them and flips the set face-down.
- Face-down (locked) sets cannot be stolen for the rest of the game.
- A 1-card clan locks the instant it is captured.

### End and scoring
- Game ends immediately when the last card in the center is claimed.
- Score = printed points on all face-up cards + the value of each completed face-down clan. A completed clan's set value REPLACES its cards' individual points.
- **Clan set values (verified by Jon): Sunlit 10 (cards total 7, +3), Frost 8 (6, +2), Thistle 4 (3, +1), Starlight 8 (7, +1), Shadowbriar 5 (4, +1), High Fae Throne 3 (3, locks only, +0). All six = 38 max. Build as one editable table.**
- Highest total wins.
- Tiebreakers: 1) most total cards captured, 2) most completed clan sets, 3) shared victory.

## The 14 Fae Cards (authoritative)

Notation: `[Monarch]` = Fae Monarch, `[Moonbeam]` = Archery equivalent, `[Dragonfly]` = Cavalry equivalent, `N Sprites` = Sprite dice summing to at least N. Lines are listed top to bottom. `+` means both symbols must be on the same line. Cards 1-13 also carry the steal-only top-left Monarch box.

### Clan 1: Sunlit Court (4 cards, Oda, yellow)
1. **Dewdrop Glade** (1 pt): [Monarch] | [Moonbeam] | [Dragonfly]
2. **Amber Spire** (2 pts): [Moonbeam] | [Moonbeam] | 7 Sprites
3. **Gossamer Meadow** (1 pt): 10 Sprites
4. **Summer Crown Keep** (3 pts): [Moonbeam] | [Dragonfly]+[Dragonfly] | 5 Sprites

### Clan 2: Frost Court (3 cards, Tokugawa, tan/gold)
5. **Crystal Hollow** (3 pts): [Moonbeam]+[Dragonfly] | [Moonbeam]+[Dragonfly] | 3 Sprites
6. **Rimewatch** (2 pts): [Monarch] | [Moonbeam] | [Dragonfly] | 3 Sprites
7. **Icicle Crag** (1 pt): [Monarch] | [Moonbeam]+[Moonbeam]

### Clan 3: Thistle Court (2 cards, Chosokabe, slate blue)
8. **Bramble Fort** (2 pts): [Monarch] | 4 Sprites | 4 Sprites
9. **Nettlewatch** (1 pt): [Monarch]+[Monarch] | [Dragonfly]

### Clan 4: Starlight Court (2 cards, Uesugi, plum/purple)
10. **Astral Sanctuary** (4 pts): [Moonbeam]+[Moonbeam] | [Dragonfly]+[Dragonfly]
11. **Moonwell Bastion** (3 pts): [Monarch] | [Moonbeam]+[Dragonfly] | 6 Sprites

### Clan 5: Shadowbriar Court (2 cards, Mori, red)
12. **Nightshade Fen** (2 pts): [Monarch] | 8 Sprites
13. **Mothwing Hold** (2 pts): [Dragonfly]+[Dragonfly] | 5 Sprites | 2 Sprites

### Clan 6: High Fae Throne (1 card, Shimazu, green)
14. **The Eternal Glade** (3 pts): [Monarch]+[Monarch] | [Moonbeam] | [Dragonfly] | 4 Sprites

Totals check: 4 + 3 + 2 + 2 + 2 + 1 = 14 cards.

## Original Card Mapping (for reference and later redesign)

Oda: Gifu, Matsumoto, Odani, Azuchi. Tokugawa: Edo, Kiyosu, Inuyama. Chosokabe: Matsuyama, Marugame. Uesugi: Kasugayama, Kitanosho. Mori: Gassantoda, Takahashi. Shimazu: Kumamoto. The Fae card numbers 1-14 map in the same order.

## Implementation Plan (not started, awaiting Jon's go)

1. **Card data:** the 14 cards as a data structure (id, name, clan, points, lines, has-steal-box).
2. **Rules engine:** one line per roll, sum-based Sprite lines, sacrifice and reroll, bust, steal with extra Monarch line, clan locking, end condition, scoring with configurable clan bonus, tiebreakers.
3. **Integrate** with Jon's existing dice, AI, pass-and-play and solo code.
4. **Fae UI and art pass.**
5. **Later:** pocket-sized print layout (card sizes, tin/pouch, d6 key card) after the phone version works.
6. **Later:** card redesign step before any commercial release.

## Open Items

- [ ] Jon uploads the relevant existing game code (dice rolling/rendering, turn and player management, AI decisions). Only the relevant parts.
- [x] Clan set values verified (see Scoring). Jon also keeps `moods.js` and avatars from Diceverse. (They were built for Diceverse but truly come from a separate Avatar builder app.)
- [ ] Jon gives explicit go-ahead before any build.
- [ ] Later: printable sizing, then card redesign for IP safety.

## Notes on Source Docs

- First uploaded design bible (13-card "template" version) was NOT accurate to the real game. Ignore it.
- The second upload (`Age_of_War_Reskin_Design_Bible_1.pdf`) matches the physical cards and is the authoritative source. It also contains Sci-Fi, Cyberpunk, Pirate and Fantasy Siege reskins of the same 14 cards, usable later. Fae was chosen first.

- **Original card set removed (v0.51, Jon's call).** The 4/3/2/2/2/1 layout and its data are gone; the 3/3/3/2/2/1 set (formerly "set A") is the only set and lives in `src/games/fae-data.js`. Older notes above that mention the original set or set A are history.
