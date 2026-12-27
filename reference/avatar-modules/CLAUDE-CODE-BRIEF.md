# Diceverse avatar integration brief (for Claude Code)

Copy these files into the repo as-is; do not redraw or refactor the art:
`avatar-core.js`, `avatar-picker.js`, `avatar-picker.css`,
`avatar-animation.js`, `avatar-png.js` (optional), and read `README.md`
in this folder first — it is the API contract.

## Wiring checklist

1. **Seat storage**: store the parts object (README "Stored shape").
   Delete the emoji face string and `personFace()`. No migration from
   old `look` saves — they open as unchosen (`age`/`style` `"none"`,
   `favorite: "none"`).
2. **Taken Favorites**: build the list from other seats' real
   `favorite` values only; unchosen seats consume nothing. Pass it to
   `cleanAvatar`, `avatarSVG`/`avatarTinySVG`, and the picker.
3. **In-game (~15px)**: `avatarTinySVG(player)` — static head tile,
   Favorite background (black when unchosen). Never animate it.
4. **Builder / pass-phone (large)**: `avatarSVG(player)` +
   one `createAvatarAnimator()`, `animator.attach(svgEl)` per bust;
   detach on teardown.
5. **Edit screen**: `createAvatarPicker(el, {player, takenFavorites,
   onChange, onPreview})` + `avatar-picker.css`. Host owns saving in
   `onChange`; `onPreview: svg => animator.attach(svg)` animates the
   preview. Call `picker.destroy()` on teardown.
6. **Parsers** (e.g. Fae Trail fairy): read `tone`/`hair`/`hairColor`
   from the parts object. Remove all emoji-string parsing.
7. **PNG** (optional): `downloadAvatarPNG(player)` from
   `avatar-png.js`, only where the game offers export.
8. **Do not** reintroduce: emoji looks, mini-avatar buttons, glasses,
   fun hair colours, separate shirt/beard colour pickers, Age/Gender
   in the randomizer. Beard menu order: None, Full, Long, Walrus,
   Handlebar, Goatee. Control label is "Gender".

## Verify after wiring

- Unchosen seat: blue person, black tile, no Favorite consumed;
  editing hair does not claim a Favorite.
- Taken Favorites slashed in picker, never landed on by Randomize.
- Export → Import round-trip; bad code changes nothing.
- 15px tiles readable; large bust blinks/glances, never blink mid-glance.
