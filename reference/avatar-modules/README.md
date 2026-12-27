# Diceverse avatar modules — Stage 8 slim extraction

Built 2026-12-26 from the approved lab (`emoji-svg-avatar-stage-1`).
Art was extracted verbatim (hair/beard generators, base and face geometry);
nothing was redrawn. PNG export is an **optional module** (`avatar-png.js`,
Jon approved 2026-12-26) — load it only where a game offers it.
Not yet integrated into Diceverse — that needs the repo and Jon's go-ahead.

## Files

| File | Load when | Contents |
|---|---|---|
| `avatar-core.js` | always | `cleanAvatar`, `avatarSVG` (bust), `avatarTinySVG` (15px head tile), DV1 `encodeAvatar`/`parseAvatarCode`, palettes, switching helpers |
| `avatar-picker.js` + `avatar-picker.css` | edit screens only | tabbed picker, locks, true-random, Export/Import clipboard UI |
| `avatar-animation.js` | screens with large avatars | one shared blink/glance/smirk scheduler for all seats |
| `avatar-png.js` | only where PNG export is offered | `downloadAvatarPNG` / `avatarPNGBlob` (neutral bust, transparent) |
| `measure.py` | — | raw/minified/gzip/brotli sizes (needs `bun`, optional `brotli`) |

## Sizes (measured 2026-12-26, `python3 measure.py`)

| module | raw | minified | gzip-9 | brotli-11 |
|---|---:|---:|---:|---:|
| avatar-core.js | 49,706 | 32,533 | 10,924 | 9,547 |
| avatar-picker.js | 17,518 | 9,956 | 3,829 | 3,378 |
| avatar-animation.js | 10,268 | 5,837 | 2,304 | 2,098 |
| avatar-picker.css | 6,486 | 6,237 | 1,836 | 1,556 |
| avatar-png.js (optional) | 2,022 | 1,292 | 733 | 609 |
| **total** | **86,000** | **55,855** | **19,626** | **17,188** |

Versus plan projections: core minified 32.3 KB (projected 25–35 KB),
core gzip 10.9 KB (projected 8–12 KB), animation 5.8 KB minified
(projected 6–9 KB). Picker minified excludes core (imported, not bundled).
In-game seat screens need only core (+ animation on large screens):
~13.2 KB gzip. The picker adds ~5.7 KB gzip on edit screens only;
PNG export adds 733 B gzip only where offered.

## Stored shape

Seats store the parts object — **no emoji string, no migration from the
old `look` format** (old saves open as unchosen):

```js
{ name,                       // ≤12 chars, outside the avatar proper in Diceverse
  age: "adult"|"child"|"none",
  style: "male"|"female"|"none",   // "gender" accepted as input alias
  tone: 0..5,
  hair: "bald"|"crew"|"short"|"wavy"|"long"|"curl-s"|"curl-m"|"curl-l"
       |"curl"|"tuft"|"bun"|"space-buns",
  hairColor: "black"|"brown"|"blond"|"red"|"grey"|"white",
  beard: "none"|"full"|"long"|"walrus"|"handlebar"|"goatee",
  favorite: "none"|"blue"|"green"|"red"|"amber"|"purple"|"cyan"|"pink"|"white" }
```

Decisions baked in (flagged for Jon):
- Canonical beard value is **`walrus`** (lab internal was `moustache`);
  `cleanAvatar` and DV1 import accept legacy `moustache` and normalize.
- Unchosen (`age`/`style` `"none"`) renders the all-blue bald person
  (skin `#4a7dff`, shirt `#2f5fd0` — lab Stage-1 blues; tunable) and always
  has `favorite: "none"`: it consumes no Favorite, whatever was stored or
  passed as taken. Hosts building `takenFavorites` from seats should include
  only real Favorites; `"none"`/invalid entries are ignored everywhere.
- `favorite: "none"` is also preserved on a chosen-age/style draft (picker
  editing before a Favorite is picked): black shirt / black tiny-tile
  background, consumes nothing, and cannot be DV1-encoded. Any other
  invalid or taken Favorite on a chosen avatar falls back to the first
  untaken Favorite, as before.
- Shirt colour = Favorite; beard colour = hair colour; brows follow hair.
- Parsers (e.g. Fae Trail fairy) read `tone`/`hair`/`hairColor` directly
  from the object; `personFace()` and the emoji string come out.

## Core API

```js
import { cleanAvatar, avatarSVG, avatarTinySVG,
         encodeAvatar, parseAvatarCode, withAge, withGender }
  from "./avatar-core.js";

const taken = ["green", "purple"];        // Favorites held by other players
const player = cleanAvatar(saved, taken); // validate/normalize; invalid -> unchosen/defaults
seat.innerHTML = avatarTinySVG(player, { takenFavorites: taken }); // ~15px in-game tile
passScreen.innerHTML = avatarSVG(player, { takenFavorites: taken }); // large bust
const code = encodeAvatar(player);        // DV1|name|favorite|age|gender|tone|hair|hairColor|beard
const res = parseAvatarCode(code, taken); // {ok, player, favoriteTaken} | {ok:false, error}
```

- `avatarSVG(player, {size, label, takenFavorites})` — neutral expression,
  classes only, **no ids** (safe to inline per seat). `label: null` hides
  from screen readers.
- `avatarTinySVG(player, {size = 15, ...})` — head/hair crop
  (`viewBox 27 3 186 186`) on the Favorite-colour background (black when
  unchosen / `favorite: "none"`, so Blueman isn't blue-on-blue) with the thin
  dark silhouette outline (white-on-white / blond-on-amber fix). Static;
  do not animate at this size.
- `withAge(player, age)` / `withGender(player, style)` — keep-what-you-can
  switching (Curl maps S/M/L↔Curl↔M, Crew fallback for Tuft/Bun→child,
  Tuft/Bun/Space Buns/beard drop when invalid, Bald stays Bald).
- DV1 parse is strict (canonical URI-encoded name ≤12, valid combos only);
  a bad code changes nothing. Legacy beard `moustache` imports as `walrus`.
  `encodeAvatar` throws for unchosen / `favorite: "none"` (no code yet);
  a DV1 code with favorite `none` is rejected on parse.

## Picker API

```js
import { createAvatarPicker } from "./avatar-picker.js";
// + <link rel="stylesheet" href="avatar-picker.css">
const picker = createAvatarPicker(el, {
  player, takenFavorites: taken,
  onChange: p => save(p),                 // host owns/saves state
  onPreview: (svg, p) => animator.attach(svg), // optional animation hook
});
picker.getPlayer(); picker.setPlayer(next); picker.getLocks(); picker.destroy();
```

Tabs (Skin/Hair/Hair color/Beard/Favorite color) with per-category locks;
Beard tab adult-male only; colour rows are nameless, one line, taken
Favorites slashed/disabled; Age/**Gender** segmented controls; name ≤12.
Editing an unchosen seat starts from adult/male draft defaults with
`favorite: "none"` (black "no Favorite chosen yet" note, no swatch
selected); opening the picker or editing other parts never silently takes
a Favorite — picking an untaken Favorite claims it. Randomize is
true-random from all valid options **including the current pick**,
Favorite only among untaken (rerolling it assigns one to a `"none"` draft;
locking it leaves `"none"`), Age/Gender/name never rerolled, all-locked is
a no-op. Export copies the DV1 code (with `favorite: "none"` it asks for a
Favorite first instead); Import reads the clipboard with paste fallback and
**overwrites locked values** (locks guard only the randomizer — Jon's
call). A taken imported Favorite keeps the current Favorite and says so;
if the current player has none yet, the first untaken Favorite is used. Theme via `--dv-*` CSS variables.
Pure helpers `randomizePlayer` / `applyImport` are exported for testing.

## Animation API

```js
import { createAvatarAnimator } from "./avatar-animation.js";
const animator = createAvatarAnimator();
const detach = animator.attach(svgEl);  // svg from avatarSVG()
```

One scheduler drives every attached seat with per-seat state. Centre hold
12–28s; 85% quick glance 0.7–1.2s, 15% thinking glance 2.5–4s tilt up;
eyes, trailing eyelid and smirk are locked to the one glance amount;
blink 2.5–5.5s with 12% double, deferred out of glances, 35% blink on
return; pauses while the document is hidden (timers banked);
`prefers-reduced-motion` holds a neutral still face. Adult female keeps
her stationary liner and never shows the temporary eyelid. Attach only
to large avatars (builder/pass screen), never the 15px tile.

## PNG API (optional)

```js
import { downloadAvatarPNG, avatarPNGBlob } from "./avatar-png.js";
await downloadAvatarPNG(player);                    // avatar-<name-slug>.png, 512×512
await downloadAvatarPNG(player, { size: 256, filename: "me.png" });
const blob = await avatarPNGBlob(player, { size: 512 }); // for share/upload flows
```

Neutral bust on transparent background (`avatarSVG` is never
mid-glance). Unchosen Blueman exports fine, as in the lab. Bad size or
a canvas failure rejects with a clear `Error`; `canvas.toBlob` is used
with a dataURL fallback for older browsers.

## Verification (2026-12-26)

- Golden: lab hair/beard generators evaluated directly and compared
  byte-for-byte inside core output across **616 combinations**
  (4 bases × valid hair × beard × 4 hair colours × tones 0/5), bust and
  tiny tile each; base+face geometry token sequence matches the lab
  (female brow swap accounted); liner adult-female-only; no ids anywhere.
  Zero diffs. (One real bug caught and fixed: skin recolour regex.)
- Codec/clean/switching: DV1 round-trip incl. `Jon | Jr`, legacy
  `moustache`, 9 invalid codes rejected, switching rules above.
- Picker: 2,000-roll randomizer check (locks hold, taken Favorites never
  land, valid combos), all-locked null, import-overwrites-locks and
  taken-Favorite handling; DOM-stub drive of the real picker (Gender
  switch drops beard/tab, Space Buns, lock+randomize, clipboard import).
  No real-browser visual check was available overnight — first visual
  eyeball is Jon's, in a game shell or a quick host page.
- PNG: Node DOM-stub drive (headless Chrome is policy-blocked on this
  VM) — chosen + unchosen export, slug filename, custom filename,
  dataURL fallback, bad-size rejection; PNG signature/IHDR/alpha
  checked on the bytes through the stub. Real-canvas rasterization is
  the same path the lab verified at 512×512 transparent.
- Animation: fake-clock simulation, 600s × 3 seats — 81 glances,
  13.6% thinking, zero blink/glance overlaps; hidden pause/resume and
  reduced-motion neutral verified.

## Open decisions for Jon

1. Size budget sign-off (numbers above) — core is the bulk; further
   shrinking means compressing path encoding, not touching approved art.
2. Canonical `walrus` storage value and all-blue unchosen shades (above).
3. Diceverse integration itself: repo access, seat storage migration
   (old saves → unchosen), parser updates, taken-Favorite source,
   bundling/module conventions of each game.
4. Whether the picker preview animation hook (`onPreview`) matches how
   each game wants to attach the scheduler.
