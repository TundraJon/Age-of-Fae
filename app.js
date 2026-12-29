'use strict'; // classic script (not type=module) so the page also opens from a file; strict mode matches how it ran before
// Version shown next to the title. Bump by 0.01 on every build (one place, read by the menu and game headers).
const APP_VERSION = '0.50';

// ==== from shared module core/rng.js (commit 5f5e525) ====
// Seeded RNGs. Every random draw in the game goes through one of these.
//
//  - Array seed of four uint32 values -> sfc32 (128-bit state, public-domain generator).
//    Dice use rejection sampling so every face is exactly equally likely.
//  - Single number seed -> legacy mulberry32. Kept ONLY so old saves (version 1) replay
//    exactly as before, and for the bot's throwaway simulations. Not used for new games' dice.
//
// Neither generator is cryptographically secure; they are deterministic given the seed,
// which is what makes autosave, resume, replay and testing work.

const TWO32 = 4294967296;

function createLegacy(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / TWO32;
  };
  return {
    next,
    uint32: () => Math.floor(next() * TWO32),
    die: (sides = 6) => Math.floor(next() * sides) + 1, // unchanged on purpose: old saves must replay identically
    gauss: () => gauss(next),
  };
}

function createSfc32(seed) {
  if (seed.length !== 4 || !seed.every((v) => Number.isFinite(v))) throw new Error('Invalid seed');
  let a = seed[0] | 0, b = seed[1] | 0, c = seed[2] | 0, d = seed[3] | 0;
  const uint32 = () => {
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) | 0;
    return t >>> 0;
  };
  for (let i = 0; i < 12; i++) uint32(); // warm-up
  const next = () => uint32() / TWO32;
  return {
    next,
    uint32,
    // Exactly fair integer in [1, sides] by rejection sampling.
    die(sides = 6) {
      const limit = Math.floor(TWO32 / sides) * sides;
      let u;
      do { u = uint32(); } while (u >= limit);
      return (u % sides) + 1;
    },
    gauss: () => gauss(next),
  };
}

function gauss(next) {
  const u = Math.max(next(), 1e-12);
  const v = next();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function createRng(seed) {
  return Array.isArray(seed) ? createSfc32(seed) : createLegacy(seed);
}

// A fresh game seed: four uint32 values from the browser's secure generator.
function newSeed() {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    return Array.from(crypto.getRandomValues(new Uint32Array(4)));
  }
  // Fallback when no secure generator exists. This is the ONLY place Math.random may appear;
  // rules code must never call it.
  const t = typeof performance !== 'undefined' ? Math.floor(performance.now() * 1000) : 0;
  let x = (Date.now() ^ t ^ Math.floor(Math.random() * TWO32)) >>> 0;
  const out = [];
  for (let i = 0; i < 4; i++) {
    x = (x + 0x9e3779b9) >>> 0;
    let z = x;
    z = Math.imul(z ^ (z >>> 16), 0x85ebca6b);
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35);
    out.push((z ^ (z >>> 16)) >>> 0);
  }
  return out;
}

// ==== from shared module blocks/dice-pool.js (commit 5f5e525) ====
// Dice pool block: pure helpers for a set of dice.
function createPool(count, sides = 6) {
  return Array.from({ length: count }, (_, i) => ({ id: i, value: null, sides, state: 'free' }));
}

// Roll every die in the pool that is free (or the listed ids). Returns a new pool.
function rollPool(pool, rng, ids = null) {
  return pool.map((d) =>
    (ids ? ids.includes(d.id) : d.state === 'free') ? { ...d, value: rng.die(d.sides) } : { ...d }
  );
}

const values = (pool) => pool.map((d) => d.value);

// ==== from shared module core/scheduler.js (commit 5f5e525) ====
// One scheduler owns every delay in the app so cancelAll() can kill stale callbacks
// on restart, quit-to-menu, and game over.
// scale multiplies every delay: 1 = normal, 0 = as fast as the event loop allows (testing only).
function createScheduler({ scale = 1 } = {}) {
  const pending = new Set();
  let generation = 0;
  return {
    after(ms, fn) {
      const gen = generation;
      const id = setTimeout(() => {
        pending.delete(id);
        if (gen !== generation) return;
        fn();
      }, ms * scale);
      pending.add(id);
      return id;
    },
    cancelAll() {
      generation++;
      pending.forEach(clearTimeout);
      pending.clear();
    },
    get size() {
      return pending.size;
    },
  };
}

// ==== from shared module core/engine.js (commit 5f5e525) ====
// Session wrapper: owns seed, RNG, state and the action log. Rules modules stay pure.

const clone = (v) => JSON.parse(JSON.stringify(v));

// Actions may carry payloads (`ids` for Farkle SET_ASIDE and Yacht ROLL, `category` for Yacht SCORE, `cols` for Cliffhanger CHOOSE, `tile` for Pirate Plunder CLAIM, `space` and `face` or `total` for a Liar's Dice BID, `row` and `n` for a Treasure Trails MARK, `card` and `line` for Fae Courts CHOOSE and PLACE); compare them all.
const sortedIds = (a) => (a.ids ? a.ids.slice().sort((x, y) => x - y) : null);
const sortedCols = (a) => (a.cols ? a.cols.slice().sort((x, y) => x - y) : null); // Cliffhanger CHOOSE {cols}
const sameAction = (a, b) => a.type === b.type && a.card === b.card && a.line === b.line && a.category === b.category && a.tile === b.tile && a.space === b.space && a.face === b.face && a.total === b.total && a.row === b.row && a.n === b.n && JSON.stringify(sortedIds(a)) === JSON.stringify(sortedIds(b)) && JSON.stringify(sortedCols(a)) === JSON.stringify(sortedCols(b));

function createSession(game, options, seed) {
  const rng = createRng(seed);
  let state = game.setup(options, rng);
  const log = [];
  return {
    game,
    seed,
    options,
    log,
    get state() {
      return state;
    },
    observe(seat) {
      return clone(game.observe(state, seat));
    },
    legalActions(seat) {
      return game.legalActions(state, seat);
    },
    dispatch(action) {
      const legal = game.legalActions(state, state.current);
      if (!legal.some((a) => sameAction(a, action))) {
        throw new Error(`Illegal action ${action.type}`);
      }
      const out = game.apply(state, action, rng);
      state = out.state;
      log.push(clone(action)); // full action, so payloads replay exactly
      return out.events;
    },
    isOver() {
      return game.isOver(state);
    },
    result() {
      return game.result(state);
    },
    save() {
      // Array seed -> version 2 (sfc32). Numeric seed -> version 1 (legacy generator, resumed old save).
      return { version: Array.isArray(seed) ? 2 : 1, seed, options, log: log.slice() };
    },
  };
}

// Rebuild a session by replaying a saved action log. Returns null if replay fails.
function replaySession(game, saved) {
  try {
    if (!saved || !Array.isArray(saved.log)) return null;
    const v1 = saved.version === 1 && typeof saved.seed === 'number' && Number.isFinite(saved.seed);
    const v2 = saved.version === 2 && Array.isArray(saved.seed) && saved.seed.length === 4 && saved.seed.every(Number.isInteger);
    if (!v1 && !v2) return null;
    const s = createSession(game, saved.options, saved.seed);
    for (const a of saved.log) {
      if (s.isOver()) return null;
      s.dispatch(a);
    }
    return s;
  } catch {
    return null;
  }
}

// ==== from shared module shell/save.js (commit 5f5e525); storage keys prefixed fae: so they cannot clash with other apps on the same github.io origin ====
// localStorage helpers. Every access is wrapped: storage may be missing or blocked.
const saveKey = (id) => `fae:${id}:save`;
const SETTINGS_KEY = 'fae:settings';

function read(key) {
  try { return window.localStorage.getItem(key); } catch { return null; }
}
function write(key, value) {
  try { window.localStorage.setItem(key, value); return true; } catch { return false; }
}
function remove(key) {
  try { window.localStorage.removeItem(key); } catch { /* ignore */ }
}

const storageAvailable = () => {
  try { window.localStorage.setItem('fae:probe', '1'); window.localStorage.removeItem('fae:probe'); return true; }
  catch { return false; }
};

function loadSave(id) {
  const raw = read(saveKey(id));
  if (!raw) return null;
  try {
    const v = JSON.parse(raw);
    const v1 = v && v.version === 1 && typeof v.seed === 'number' && Number.isFinite(v.seed);
    const v2 = v && v.version === 2 && Array.isArray(v.seed) && v.seed.length === 4 && v.seed.every(Number.isInteger);
    if ((v1 || v2) && Array.isArray(v.log)) return v;
    remove(saveKey(id));
    return null;
  } catch { remove(saveKey(id)); return null; }
}
const writeSave = (id, saved) => write(saveKey(id), JSON.stringify(saved));
const clearSave = (id) => remove(saveKey(id));

function loadSettings() {
  const raw = read(SETTINGS_KEY);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}
const writeSettings = (s) => write(SETTINGS_KEY, JSON.stringify(s));

// Solo personal best per game and rule set (Pig keeps its original key format).
const bestKey = (id, soloKey) => `fae:${id}:best:${soloKey}`;
function loadBest(id, soloKey) {
  const raw = read(bestKey(id, soloKey));
  if (raw === null) return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : null; // 0 is a valid best (a shut box)
}
// dir 'low': fewer is better (turns); 'high': more is better (score).
function updateBest(id, soloKey, value, dir = 'low') {
  const prev = loadBest(id, soloKey);
  if (prev === null || (dir === 'high' ? value > prev : value < prev)) { write(bestKey(id, soloKey), String(value)); return true; }
  return false;
}

// ==== from shared module ai/roster.js (commit 5f5e525) ====
// The AI roster: seven opponents, each with a normal face, a thinking line and six moods (an emoji and spoken lines). Besides the moods a bot may have
// three more line groups (no emoji): DEFAULT = openers (said at the start of its turn), HANDOFF (said as the dice pass to a human) and GREETING (said once, on its first turn).
// Pure data plus one pure helper; nothing here touches the rules, the bot's decisions or the game RNG.
// Only Pip, Chance, Nat and Snake change face with their mood; Dottie, Alea and Deuce keep one face (their moods omit
// `emoji`) and only their lines change.
const MOODS = ['THINKING', 'DEFAULT', 'WINNING', 'NERVOUS', 'SHOCKED', 'RELIEVED'];

const AI_ROSTER = {
  pip: {
    id: "pip",
    name: "Pip",
    defaultEmoji: "🙂",
    thinkingText: "Pip is thinking...",
    moods: {
      THINKING: { emoji: "🤔", text: [
        "Pip is thinking...",
      ] },
      DEFAULT: { emoji: "🙂", text: [
        "Let's roll!",
        "Here goes nothing!",
        "Fingers crossed!",
      ] },
      HANDOFF: { text: [
        "Your turn!",
        "All yours!",
        "Your go, friend!",
      ] },
      WINNING: { emoji: "😎", text: [
        "Just as planned!",
        "Boom!",
      ] },
      NERVOUS: { emoji: "😰", text: [
        "Uh oh...",
        "Sweating a little here!",
      ] },
      SHOCKED: { emoji: "😲", text: [
        "No way!",
        "Are you kidding me?!",
      ] },
      RELIEVED: { emoji: "😮‍💨", fallback: '\u{1F60C}', text: [
        "Whew, close one!",
        "Dodged a bullet.",
      ] },
    },
  },
  dottie: {
    id: "dottie",
    name: "Dottie",
    defaultEmoji: "🤖",
    thinkingText: "Dottie is computing...",
    moods: {
      THINKING: { text: [
        "Dottie is computing...",
      ] },
      DEFAULT: { text: [
        "Beep boop. Ready.",
        "Rolling protocol engaged.",
      ] },
      WINNING: { text: [
        "Optimal outcome.",
        "Processing victory.",
      ] },
      NERVOUS: { text: [
        "Error margin rising...",
        "Recalculating odds.",
      ] },
      SHOCKED: { text: [
        "Does not compute!",
        "System error!",
      ] },
      RELIEVED: { text: [
        "Crisis averted.",
        "Cooling fans engaged.",
      ] },
    },
  },
  chance: {
    id: "chance",
    name: "Chance",
    defaultEmoji: "🖐️",
    thinkingText: "Chance is shaking the dice...",
    moods: {
      THINKING: { emoji: "✊", text: [
        "Chance is shaking the dice...",
      ] },
      DEFAULT: { emoji: "🖐️", text: [
        "High five the dice!",
        "Let 'em fly!",
      ] },
      WINNING: { emoji: "🙌", text: [
        "Lady Luck smiles!",
        "Pure magic!",
      ] },
      NERVOUS: { emoji: "🙏", text: [
        "Time for a miracle roll...",
        "All in!",
      ] },
      SHOCKED: { emoji: "✋", text: [
        "Luck just ran out...",
        "Cold dice!",
      ] },
      RELIEVED: { emoji: "👍", text: [
        "Fate had my back!",
        "Never doubted it.",
      ] },
    },
  },
  nat: {
    id: "nat",
    name: "Nat",
    defaultEmoji: "🎲",
    thinkingText: "Nat is rolling for initiative...",
    moods: {
      THINKING: { emoji: "🔮", text: [
        "Nat is rolling for initiative...",
        "Nat is consulting the strategy guide...",
        "Nat is calculating the skill check DC...",
        "Nat is weighing bonus actions...",
        "Nat is reading the probability charts...",
      ] },
      DEFAULT: { emoji: "🎲", text: [
        "Rolling for initiative!",
        "Let's see what the dice gods decree.",
        "Readying my action!",
        "Time to roll the bones!",
        "Let's check my luck modifier.",
        "May the odds be in my favor.",
        "Taking my action phase.",
        "I get to add my Strength modifier, right?",
      ] },
      WINNING: { emoji: "🎯", text: [
        "NAT 20! Critical Hit!",
        "Maximum damage rolled!",
        "That Strength modifier didn't let me down!",
        "Ho! Ha ha! Guard! Turn! Parry! Dodge! Spin! Ha! Thrust!",
        "That's a legendary action right there!",
        "BOOM! And that's how it's done!",
        "A roll fit for the bardic tales!",
        "Clean hit! Add that to the tally!",
        "The dice gods have blessed this roll!",
        "YES! Cleave them baddies!",
      ] },
      NERVOUS: { emoji: "🛡️", text: [
        "Big bucks, no whammy's...",
        "I get a bonus for Range, Hidden, Surprise and 'Bardic Inspiration', right?",
        "Down to my last death save!",
        "This roll determines everything!",
        "Tense moment at the tabletop...",
        "Need a high DC check to survive this!",
        "Sweating this saving throw!",
        "I'd like to buy a 7, please.",
      ] },
      SHOCKED: { emoji: "💀", text: [
        "Nat 1... Critical failure!",
        "Total fumble! The dice betray me!",
        "Natural 1... well, that's tragic.",
        "Do I get a 'Reaction' saving throw?",
        "'Roll a 1 phase' strikes again!",
        "Trap sprung! Back to the tavern for me.",
        "Where's that 'dice jail'?",
        "Cursed dice! This is why I don't borrow dice.",
        "That roll was a TPK!",
      ] },
      RELIEVED: { emoji: "🏆", text: [
        "Passed the saving throw by 1!",
        "Whew, barely beat the DC!",
        "Survived with 1 HP remaining!",
        "Ho! Ha ha! Guard! Turn! Parry! Dodge! Spin! Ha! Thrust!",
        "A clutch save right at the end!",
        "The party survives another round!",
        "Barely made it past that trap!",
        "Good thing I upgraded my armor!",
        "Phew! Kept the campaign alive.",
        "A narrow escape from the abyss!",
      ] },
    },
  },
  alea: {
    id: "alea",
    name: "Alea",
    defaultEmoji: "🏛️",
    thinkingText: "Alea is pondering fate...",
    moods: {
      THINKING: { text: [
        "Alea is pondering fate...",
        "Consulting the ancient scrolls...",
        "Weighing the decrees of fortune...",
        "Contemplating the geometry of chance...",
        "Reading the omens...",
        "Alea considers all outcomes...",
        "Calculating the path to victory...",
        "Seeking wisdom from the gods of luck...",
        "Deliberating with classic composure...",
        "Synthesizing probability and destiny...",
      ] },
      DEFAULT: { text: [
        "The die is cast!",
        "Fortune favors the bold.",
        "Let us consult the oracle of chance.",
        "Every roll is written in the stars.",
        "Stepping into the arena of fate.",
        "Wisdom guides the hand, but luck guides the die.",
        "The wheel of fortune turns.",
        "Let us play as the ancients did.",
        "Time to make my decree.",
        "A steady mind for an unpredictable roll.",
      ] },
      WINNING: { text: [
        "By Jupiter's thunderbolts!",
        "A triumph fit for an emperor!",
        "The gods themselves smile upon this roll!",
        "A divine intervention!",
        "Veni, vidi, vici—I came, I saw, I conquered!",
        "Fortune crowns the victorious!",
        "A majestic turn for the history books!",
        "Perfection dictated by destiny!",
        "Ascending to the pantheon of high scores!",
        "An absolute masterpiece of chance!",
      ] },
      NERVOUS: { text: [
        "Standing at the edge of the Rubicon...",
        "The scales of fortune tip precariously!",
        "A pivotal moment in the campaign...",
        "Tense times in the arena...",
        "Fate hangs by a single thread.",
        "Walking a dangerous tightrope.",
        "May the heavens protect this roll...",
        "High stakes demand immense courage.",
        "Testing the limits of my destiny.",
        "A trial by fire!",
      ] },
      SHOCKED: { text: [
        "Fortune is a fickle mistress...",
        "Even Rome fell in a day.",
        "A tragic twist of fate!",
        "The omens were misunderstood...",
        "Alas, hubris catches up with us all.",
        "Defeated by the chaos of the dice.",
        "A ruinous turn...",
        "The gods have turned their backs!",
        "A bitter pill prescribed by destiny.",
        "Et tu, dice?",
      ] },
      RELIEVED: { text: [
        "Saved by the grace of Fortuna!",
        "The storm passes without destruction.",
        "A narrow salvation!",
        "Fate spares me once more.",
        "Dodged the wrath of the gods!",
        "Restoring order from the brink of chaos.",
        "A merciful turn.",
        "Living to fight another era.",
        "The omens aligned just in time.",
        "Whew... disaster averted.",
      ] },
    },
  },
  snake: {
    id: "snake",
    name: "Snake",
    defaultEmoji: "👁️",
    thinkingText: "Snake is pondering...",
    moods: {
      THINKING: { emoji: "🧠", text: [
        "Snake is pondering...",
      ] },
      DEFAULT: { emoji: "👁️", text: [
        "I see everything.",
        "Observing.",
        "Noted. Proceeding.",
      ] },
      HANDOFF: { text: [
        "Your move.",
        "Make it count.",
        "The board is yours.",
      ] },
      WINNING: { emoji: "👁️‍🗨️", text: [
        "Calculated.",
        "Predictable outcome.",
      ] },
      NERVOUS: { emoji: "👀", text: [
        "Proceeding carefully...",
        "Not over yet.",
      ] },
      SHOCKED: { emoji: "👄", text: [
        "A miscalculation...",
        "Hmph.",
      ] },
      RELIEVED: { emoji: "💓", text: [
        "Within expected margins.",
        "Contingency held.",
        "Risk absorbed.",
      ] },
    },
  },
  deuce: {
    id: "deuce",
    name: "Deuce",
    defaultEmoji: "👽",
    thinkingText: "Deuce is scanning...",
    moods: {
      THINKING: { text: [
        "Deuce is scanning...",
      ] },
      GREETING: { text: [
        "Greetings, human.",
      ] },
      DEFAULT: { text: [
        "Initiating roll sequence.",
        "Engaging roll thrusters!",
        "Preparing to roll, earthling.",
      ] },
      HANDOFF: { text: [
        "Take your turn, earthling.",
        "The dice are yours, human.",
        "Your orbit now.",
      ] },
      WINNING: { text: [
        "Out of this world!",
        "Interstellar!",
      ] },
      NERVOUS: { text: [
        "Turbulence ahead...",
        "Gravity is pulling.",
      ] },
      SHOCKED: { text: [
        "Impossible!",
        "Beam me up...",
      ] },
      RELIEVED: { text: [
        "Escape velocity!",
        "Home safe.",
      ] },
    },
  },
};

const ROSTER_ORDER = ['pip', 'dottie', 'chance', 'nat', 'alea', 'snake', 'deuce'];

// Draw `count` different opponents at random. `words` are random uint32 values from the caller (the browser's secure
// generator); a Fisher-Yates shuffle over the roster ids with a rejection-free modulo is plenty for a cosmetic draw.
function drawOpponents(count, words) {
  const ids = ROSTER_ORDER.slice();
  for (let i = ids.length - 1; i > 0; i--) {
    const j = words[ids.length - 1 - i] % (i + 1);
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids.slice(0, count);
}

// A shuffled deck per bot and mood: every line is dealt once before any repeats, then the deck is reshuffled (never
// starting with the line just dealt). `decks` is a plain object the caller keeps (not saved); `rand()` returns a random
// uint32. A one-line list simply gives that line every time.
function dealLine(decks, botId, mood, rand) {
  const lines = (AI_ROSTER[botId] && AI_ROSTER[botId].moods[mood] && AI_ROSTER[botId].moods[mood].text) || [];
  if (!lines.length) return '';
  const key = `${botId}:${mood}`;
  const d = decks[key] || (decks[key] = { cards: [], last: null });
  if (!d.cards.length) {
    d.cards = lines.slice();
    for (let i = d.cards.length - 1; i > 0; i--) {
      const j = rand() % (i + 1);
      [d.cards[i], d.cards[j]] = [d.cards[j], d.cards[i]];
    }
    // the card dealt next is the last one in the array: keep it different from the line dealt just before
    if (d.cards.length > 1 && d.cards[d.cards.length - 1] === d.last) {
      const k = rand() % (d.cards.length - 1);
      [d.cards[k], d.cards[d.cards.length - 1]] = [d.cards[d.cards.length - 1], d.cards[k]];
    }
  }
  d.last = d.cards.pop();
  return d.last;
}

// ==== Avatar modules (reference/avatar-modules, inlined unchanged; each is wrapped so its names stay private) ====
const AVCore = (() => {
// Avatar core — Stage 8 slim extraction (2026-12-26).
// Parameterized renderer + validation + DV1 codec. No DOM, no ids, no PNG.
// Art extracted verbatim from lab space emoji-svg-avatar-stage-1; do not redraw here.
const SKIN_TONES=["#f7d56a","#f6d3b9","#e4b58f","#c4885a","#8f5a3a","#5b3a29"];
const HAIR_COLORS={black:"#26221f",brown:"#6b4423",blond:"#e8c872",red:"#b5522a",grey:"#9aa0a6",white:"#f5f5f2"};
const FAVORITES={blue:"#3b82f6",green:"#22a55b",red:"#e5484d",amber:"#f59e0b",purple:"#a855f7",cyan:"#06b6d4",pink:"#ec4899",white:"#e5e7eb"};
const HAIR_LABELS={bald:"Bald",crew:"Crew",short:"Short",wavy:"Wavy",long:"Long","curl-s":"Curl (S)","curl-m":"Curl (M)","curl-l":"Curl (L)",curl:"Curl",tuft:"Tuft",bun:"Bun","space-buns":"Space Buns"};
const BEARD_ORDER=["none","full","long","walrus","handlebar","goatee"];
const BEARD_LABELS={none:"None",full:"Full",long:"Long",walrus:"Walrus",handlebar:"Handlebar",goatee:"Goatee"};
const HAIR_METRICS={top:31,hw:55};
function hairOptions(age,style){
  if(age==="adult"){const l=["bald","crew","short","wavy","long","curl-s","curl-m","curl-l"];
    l.push(...(style==="male"?["tuft"]:["bun","space-buns"]));return l;}
  const l=["bald","crew","short","wavy","long","curl"];
  if(style==="female")l.push("space-buns");return l;
}
function hairForAge(hair,age,style){
  if(hairOptions(age,style).includes(hair))return hair;
  if(age==="child"&&["curl-s","curl-m","curl-l"].includes(hair))return "curl";
  if(age==="adult"&&hair==="curl")return "curl-m";
  return "crew";
}
// Normalize any input into a storable player/avatar object. Invalid age/style
// -> unchosen (none/none, all-blue person). Legacy beard "moustache" -> "walrus".
// takenFavorites: iterable of Favorite values taken by other players ("none"
// and invalid entries are ignored -- unchosen seats consume no Favorite).
// Unchosen always has favorite "none". An explicit "none" is also preserved
// on a chosen-age/style draft (picker editing before a Favorite is picked;
// displays black, consumes nothing). Any other invalid or taken favorite
// on a chosen avatar falls back to the first untaken Favorite.
function cleanAvatar(input={},takenFavorites=[]){
  const taken=new Set([...(takenFavorites||[])].filter(f=>FAVORITES[f]));
  let age=["adult","child"].includes(input.age)?input.age:"none";
  let style=["male","female"].includes(input.style)?input.style:
    (["male","female"].includes(input.gender)?input.gender:"none");
  if(age==="none"||style==="none"){age="none";style="none";}
  const tone=Number.isInteger(input.tone)&&input.tone>=0&&input.tone<=5?input.tone:0;
  let hair=age==="none"?"bald":(hairOptions(age,style).includes(input.hair)?input.hair:"bald");
  const hairColor=HAIR_COLORS[input.hairColor]?input.hairColor:"brown";
  let beard=input.beard==="moustache"?"walrus":input.beard;
  if(!(age==="adult"&&style==="male")||!BEARD_ORDER.includes(beard))beard="none";
  let favorite=age==="none"||input.favorite==="none"?"none":
    (FAVORITES[input.favorite]?input.favorite:null);
  if(favorite!=="none"&&(!favorite||taken.has(favorite)))
    favorite=Object.keys(FAVORITES).find(f=>!taken.has(f))||"none";
  const name=typeof input.name==="string"?Array.from(input.name.trim()).slice(0,12).join(""):"";
  return {name,age,style,tone,hair,hairColor,beard,favorite};
}
// Age switch keeps what it can (Curl maps, Crew fallback, beard drops).
function withAge(player,age,takenFavorites){
  const p=cleanAvatar(player,takenFavorites);
  if(!["adult","child"].includes(age)||p.age==="none")return cleanAvatar({...p,age},takenFavorites);
  return cleanAvatar({...p,age,hair:hairForAge(p.hair,age,p.style),beard:"none"},takenFavorites);
}
// Gender switch keeps what it can; Tuft/Bun/Space Buns/beard drop when invalid.
function withGender(player,style,takenFavorites){
  const p=cleanAvatar(player,takenFavorites);
  if(!["male","female"].includes(style))return p;
  const hair=hairOptions(p.age==="none"?"adult":p.age,style).includes(p.hair)?p.hair:"bald";
  return cleanAvatar({...p,style,age:p.age==="none"?"adult":p.age,hair,
    beard:style==="female"?"none":p.beard},takenFavorites);
}
function shade(hex,amt){const n=parseInt(hex.slice(1),16);
  let r=(n>>16)&255,g=(n>>8)&255,b=n&255;const t=amt<0?0:255,p=Math.abs(amt);
  r=Math.round(r+(t-r)*p);g=Math.round(g+(t-g)*p);b=Math.round(b+(t-b)*p);
  return "#"+((1<<24)+(r<<16)+(g<<8)+b).toString(16).slice(1);}
function lum(hex){const n=parseInt(hex.slice(1),16);
  return (0.299*((n>>16)&255)+0.587*((n>>8)&255)+0.114*(n&255))/255;}
function num(v){return Math.round(v*10)/10;}
function smoothClosed(pts){let d="M"+num(pts[0][0])+" "+num(pts[0][1]);
  for(let i=0;i<pts.length;i++){const p0=pts[(i-1+pts.length)%pts.length],p1=pts[i],
    p2=pts[(i+1)%pts.length],p3=pts[(i+2)%pts.length];
    d+="C"+num(p1[0]+(p2[0]-p0[0])/6)+" "+num(p1[1]+(p2[1]-p0[1])/6)+
       " "+num(p2[0]-(p3[0]-p1[0])/6)+" "+num(p2[1]-(p3[1]-p1[1])/6)+
       " "+num(p2[0])+" "+num(p2[1]);}
  return d+"Z";}
const BASES={"adult-male": "<path class=\"shirt-fill\" d=\"M4 240 C6 216 16 202 40 193 C64 184 88 179 102 178 L138 178 C152 179 176 184 200 193 C224 202 234 216 236 240 Z\" fill=\"#e5484d\"/>\n          <path class=\"dv-neck skin-shadow\" d=\"M99 132 L99 176 C99 189 141 189 141 176 L141 132 C133 146 107 146 99 132 Z\" fill=\"#d9b84f\"/>\n          <path class=\"shirt-shadow\" d=\"M91 178 C103 194 137 194 149 178 L149 189 C137 203 103 203 91 189 Z\" fill=\"#c23a3f\"/>\n          <g transform=\"translate(120 84) scale(1.06) translate(-120 -84)\">\n          <ellipse class=\"skin-fill\" cx=\"68\" cy=\"112\" rx=\"10\" ry=\"14\" fill=\"#f7d56a\"/>\n          <ellipse class=\"skin-fill\" cx=\"172\" cy=\"112\" rx=\"10\" ry=\"14\" fill=\"#f7d56a\"/>\n          <ellipse class=\"skin-shadow\" cx=\"69\" cy=\"113\" rx=\"4.5\" ry=\"7.5\" fill=\"#d9b84f\"/>\n          <ellipse class=\"skin-shadow\" cx=\"171\" cy=\"113\" rx=\"4.5\" ry=\"7.5\" fill=\"#d9b84f\"/>\n          <path class=\"skin-fill\" d=\"M120 30 C145 30 163 43 168 63 C170 82 170 104 169 122 Q168 130 164 136 L147 163 Q143 170 135 172 L105 172 Q97 170 93 163 L76 136 Q72 130 71 122 C70 104 70 82 72 63 C77 43 95 30 120 30 Z\" fill=\"#f7d56a\"/>\n          <ellipse class=\"bald-shine\" cx=\"93\" cy=\"57\" rx=\"19\" ry=\"10\" fill=\"#ffffff\" opacity=\"0.20\" transform=\"rotate(-24 93 57)\"/>\n          </g>", "adult-female": "<path class=\"shirt-fill\" d=\"M30 240 C32 212 52 194 86 185 C92 183.5 96 182.6 100 182 L120 205 L140 182 C144 182.6 148 183.5 154 185 C188 194 208 212 210 240 Z\" fill=\"#e5484d\"/>\n          <path class=\"dv-neck skin-shadow\" d=\"M104 134 L104 180 L100 182 L120 205 L140 182 L136 180 L136 134 C129 147 111 147 104 134 Z\" fill=\"#d9b84f\"/>\n          <path class=\"shirt-shadow\" d=\"M100 182 L120 205 L140 182 L143 190 L120 214 L97 190 Z\" fill=\"#c23a3f\"/>\n          <g transform=\"translate(120 90) scale(1.08) translate(-120 -90)\">\n          <ellipse class=\"skin-fill\" cx=\"69\" cy=\"112\" rx=\"10\" ry=\"14\" fill=\"#f7d56a\"/>\n          <ellipse class=\"skin-fill\" cx=\"171\" cy=\"112\" rx=\"10\" ry=\"14\" fill=\"#f7d56a\"/>\n          <ellipse class=\"skin-shadow\" cx=\"70\" cy=\"113\" rx=\"4.5\" ry=\"7.5\" fill=\"#d9b84f\"/>\n          <ellipse class=\"skin-shadow\" cx=\"170\" cy=\"113\" rx=\"4.5\" ry=\"7.5\" fill=\"#d9b84f\"/>\n          <path class=\"skin-fill\" d=\"M120 32 C148 32 169 52 172 82 C173 92 172 102 170 112 C167 126 161 140 153 151 C145 160 137 167 128 171.5 Q120 175 112 171.5 C103 167 95 160 87 151 C79 140 73 126 70 112 C68 102 67 92 68 82 C71 52 92 32 120 32 Z\" fill=\"#f7d56a\"/>\n          <ellipse class=\"bald-shine\" cx=\"95\" cy=\"58\" rx=\"18\" ry=\"10\" fill=\"#ffffff\" opacity=\"0.20\" transform=\"rotate(-24 95 58)\"/>\n          </g>", "child-male": "<path class=\"shirt-fill\" d=\"M44 240 C46 212 64 196 94 188 C108 185 132 185 146 188 C176 196 194 212 196 240 Z\" fill=\"#e5484d\"/>\n          <path class=\"dv-neck skin-shadow\" d=\"M103 140 L103 186 C103 196 137 196 137 186 L137 140 C129 154 111 154 103 140 Z\" fill=\"#d9b84f\"/>\n          <path class=\"shirt-shadow\" d=\"M96 186 C107 200 133 200 144 186 L144 195 C133 207 107 207 96 195 Z\" fill=\"#c23a3f\"/>\n          <g transform=\"translate(120 104) scale(0.8333) translate(-120 -104)\">\n          <ellipse class=\"skin-fill\" cx=\"52\" cy=\"112\" rx=\"12\" ry=\"16\" fill=\"#f7d56a\"/>\n          <ellipse class=\"skin-fill\" cx=\"188\" cy=\"112\" rx=\"12\" ry=\"16\" fill=\"#f7d56a\"/>\n          <ellipse class=\"skin-shadow\" cx=\"53\" cy=\"113\" rx=\"6\" ry=\"9\" fill=\"#d9b84f\"/>\n          <ellipse class=\"skin-shadow\" cx=\"187\" cy=\"113\" rx=\"6\" ry=\"9\" fill=\"#d9b84f\"/>\n          <path class=\"skin-fill\" d=\"M120 22 C155 22 182 48 185 84 C187 107 183 128 175 146 Q172 151 168 154 C159 161 151 167 143 171.5 Q137 177 130 177 L110 177 Q103 177 97 171.5 C89 167 81 161 72 154 Q68 151 65 146 C57 128 53 107 55 84 C58 48 85 22 120 22 Z\" fill=\"#f7d56a\"/>\n          <ellipse class=\"bald-shine\" cx=\"88\" cy=\"48\" rx=\"22\" ry=\"11\" fill=\"#ffffff\" opacity=\"0.20\" transform=\"rotate(-24 88 48)\"/>\n          </g>", "child-female": "<path class=\"shirt-fill\" d=\"M50 240 C52 210 68 195 96 188 C98 187.6 100 187.3 102 187 L120 206 L138 187 C140 187.3 142 187.6 144 188 C172 195 188 210 190 240 Z\" fill=\"#e5484d\"/>\n          <path class=\"dv-neck skin-shadow\" d=\"M105 140 L105 185 L102 187 L120 206 L138 187 L135 185 L135 140 C128 153 112 153 105 140 Z\" fill=\"#d9b84f\"/>\n          <path class=\"shirt-shadow\" d=\"M102 187 L120 206 L138 187 L141 195 L120 214 L99 195 Z\" fill=\"#c23a3f\"/>\n          <g transform=\"translate(120 104) scale(0.8871) translate(-120 -104)\">\n          <ellipse class=\"skin-fill\" cx=\"56\" cy=\"112\" rx=\"11\" ry=\"15\" fill=\"#f7d56a\"/>\n          <ellipse class=\"skin-fill\" cx=\"184\" cy=\"112\" rx=\"11\" ry=\"15\" fill=\"#f7d56a\"/>\n          <ellipse class=\"skin-shadow\" cx=\"57\" cy=\"113\" rx=\"5.5\" ry=\"8.5\" fill=\"#d9b84f\"/>\n          <ellipse class=\"skin-shadow\" cx=\"183\" cy=\"113\" rx=\"5.5\" ry=\"8.5\" fill=\"#d9b84f\"/>\n          <path class=\"skin-fill\" d=\"M120 24 C152 24 178 50 181 85 C183 107 178 127 165 145 C155 160 142 170 129 173.5 Q120 177 111 173.5 C98 170 85 160 75 145 C62 127 57 107 59 85 C62 50 88 24 120 24 Z\" fill=\"#f7d56a\"/>\n          <ellipse class=\"bald-shine\" cx=\"90\" cy=\"50\" rx=\"21\" ry=\"11\" fill=\"#ffffff\" opacity=\"0.20\" transform=\"rotate(-24 90 50)\"/>\n          </g>"};
const FACE="<g class=\"dv-brows\" fill=\"none\" stroke=\"#2a1a10\" stroke-width=\"5\" stroke-linecap=\"round\">\n          <path class=\"dv-brow-l\" d=\"M85 87 Q97 80 109 86\"/>\n          <path class=\"dv-brow-r\" d=\"M131 86 Q143 80 155 87\"/>\n        </g>\n        <path class=\"dv-nose\" d=\"M121 111 Q127 120 119 125\" fill=\"none\" stroke=\"#b98a2e\" stroke-width=\"4\" stroke-linecap=\"round\"/>\n        <g class=\"dv-glance\">\n          <g class=\"dv-eyelids-l\" opacity=\"0\" stroke=\"#2a1a10\" stroke-width=\"4.5\" stroke-linecap=\"round\">\n            <line x1=\"99.25\" y1=\"99\" x2=\"109.25\" y2=\"99\"/>\n            <line x1=\"145.25\" y1=\"99\" x2=\"155.25\" y2=\"99\"/>\n          </g>\n          <g class=\"dv-eyelids-r\" opacity=\"0\" stroke=\"#2a1a10\" stroke-width=\"4.5\" stroke-linecap=\"round\">\n            <line x1=\"84.75\" y1=\"99\" x2=\"94.75\" y2=\"99\"/>\n            <line x1=\"130.75\" y1=\"99\" x2=\"140.75\" y2=\"99\"/>\n          </g>\n          <g class=\"dv-blink\" style=\"transform-box:fill-box;transform-origin:center\" fill=\"#2a1a10\">\n            <circle cx=\"97\" cy=\"104\" r=\"6.5\"/>\n            <circle cx=\"143\" cy=\"104\" r=\"6.5\"/>\n          </g>\n        </g>\n        <g class=\"dv-liner\" fill=\"none\" stroke=\"#2a1a10\" stroke-linecap=\"round\" style=\"visibility:hidden\">\n          <path d=\"M103.8 98.6 C101.0 97.7 93.0 97.7 90.4 98.5 C88.8 97.2 87.0 96.3 85.3 96.0\" stroke-width=\"2.2\"/>\n          <path d=\"M136.2 98.6 C139.0 97.7 147.0 97.7 149.6 98.5 C151.2 97.2 153.0 96.3 154.7 96.0\" stroke-width=\"2.2\"/>\n          <g stroke-width=\"1.9\">\n            <path d=\"M86.2 97.8 L82.6 99.7\"/>\n            <path d=\"M84.4 96.9 L81.0 97.7\"/>\n            <path d=\"M153.8 97.8 L157.4 99.7\"/>\n            <path d=\"M155.6 96.9 L159.0 97.7\"/>\n          </g>\n        </g>\n        <g fill=\"none\" stroke=\"#2a1a10\" stroke-width=\"5.5\" stroke-linecap=\"round\">\n          <path class=\"dv-mouth-l\" d=\"M100 136 Q110 144 120 144\"/>\n          <path class=\"dv-mouth-r\" d=\"M120 144 Q130 144 140 136\"/>\n        </g>";
function hairLayers(state){
    var m = HAIR_METRICS;
    var cx = 120, L = cx - m.hw, R = cx + m.hw, top = m.top;
    var color = HAIR_COLORS[state.hairColor];
    var edge = lum(color) < 0.16 ? shade(color, 0.30) : shade(color, -0.26);
    var detail = lum(color) < 0.16 ? shade(color, 0.38) : shade(color, -0.30);
    var fill = 'fill="' + color + '" stroke="' + edge + '" stroke-width="2.5" stroke-linejoin="round"';
    var line = 'fill="none" stroke="' + detail + '" stroke-linecap="round"';
    function cap(o, topOff, sideY, hairCenterY, hairSideY, flat){
      var ty = top - topOff;
      var d = "M" + num(L - o) + " " + sideY +
        "C" + num(L - o) + " " + num(top + 32) + " " + num(cx - m.hw * (flat ? 0.86 : 0.72)) + " " + num(ty + (flat ? 3 : 0)) + " " + cx + " " + num(ty) +
        "C" + num(cx + m.hw * (flat ? 0.86 : 0.72)) + " " + num(ty + (flat ? 3 : 0)) + " " + num(R + o) + " " + num(top + 32) + " " + num(R + o) + " " + sideY +
        "C" + num(R - 6) + " " + num(hairSideY) + " " + num(cx + m.hw * 0.5) + " " + num(hairCenterY + 4) + " " + cx + " " + num(hairCenterY) +
        "C" + num(cx - m.hw * 0.5) + " " + num(hairCenterY + 4) + " " + num(L + 6) + " " + num(hairSideY) + " " + num(L - o) + " " + sideY + "Z";
      return '<path d="' + d + '" ' + fill + '/>';
    }
    var back = "", front = "";
    var skin = SKIN_TONES[state.tone];
    function partLine(x, y, len){
      var d = "M" + num(x) + " " + num(y + 4) +
        "C" + num(x - 1.5) + " " + num(y - len * 0.4) + " " +
              num(x - 3) + " " + num(y - len * 0.75) + " " +
              num(x - 4) + " " + num(y - len);
      return '<path d="' + d + '" fill="none" stroke="' + detail + '" stroke-width="7.5" stroke-linecap="round" opacity="0.22"/>' +
             '<path d="' + d + '" fill="none" stroke="' + skin + '" stroke-width="5" stroke-linecap="round"/>';
    }
    function shortHair(){
      var hy = top + 32;          
      var sideY = 105;             
      var px = cx - m.hw * 0.46;                 
      var o = 4;
      var d = "M" + num(L + 1) + " " + sideY +
        "C" + num(L - o) + " " + num(sideY - 24) + " " + num(L - o + 2) + " " + num(top + 32) + " " + num(cx - m.hw * 0.68) + " " + num(top + 5) +
        "C" + num(cx - m.hw * 0.36) + " " + num(top - 6) + " " + num(cx + m.hw * 0.32) + " " + num(top - 7) + " " + num(cx + m.hw * 0.7) + " " + num(top + 4) +
        "C" + num(R + o - 2) + " " + num(top + 28) + " " + num(R + o) + " " + num(sideY - 26) + " " + num(R - 1) + " " + sideY +
        "C" + num(R - 7) + " " + num(sideY - 12) + " " + num(R - 11) + " " + num(hy + 15) + " " + num(R - 16) + " " + num(hy + 10) +
        "C" + num(cx + m.hw * 0.44) + " " + num(hy + 1) + " " + num(cx + m.hw * 0.06) + " " + num(hy - 3) + " " + num(px + 8) + " " + num(hy - 4) +
        "Q" + num(px) + " " + num(hy - 10) + " " + num(px - 5) + " " + num(hy - 1) +
        "C" + num(px - 13) + " " + num(hy + 5) + " " + num(L + 22) + " " + num(hy + 9) + " " + num(L + 15) + " " + num(hy + 11) +
        "C" + num(L + 8) + " " + num(hy + 19) + " " + num(L + 4) + " " + num(sideY - 13) + " " + num(L + 1) + " " + sideY + "Z";
      var strands =
        '<path d="M' + num(px + 10) + ' ' + num(hy - 13) + 'C' + num(cx + 2) + ' ' + num(hy - 17) + ' ' + num(cx + m.hw * 0.42) + ' ' + num(hy - 11) + ' ' + num(R - 24) + ' ' + num(hy - 1) + '" ' + line + ' stroke-width="3" opacity="0.32"/>' +
        '<path d="M' + num(px + 16) + ' ' + num(hy - 23) + 'C' + num(cx + 8) + ' ' + num(hy - 27) + ' ' + num(cx + m.hw * 0.44) + ' ' + num(hy - 21) + ' ' + num(R - 30) + ' ' + num(hy - 12) + '" ' + line + ' stroke-width="3" opacity="0.26"/>' +
        '<path d="M' + num(px - 6) + ' ' + num(hy - 6) + 'C' + num(px - 16) + ' ' + num(hy - 1) + ' ' + num(L + 20) + ' ' + num(hy + 4) + ' ' + num(L + 13) + ' ' + num(hy + 7) + '" ' + line + ' stroke-width="3" opacity="0.3"/>';
      return '<path d="' + d + '" ' + fill + '/>' + strands + partLine(px + 1, hy - 13, 10);
    }
    function wavyHair(){
      var crown = top - 22;       
      var flickY = 165;            
      function panel(side){
        var ex = side < 0 ? L : R;
        var outer = ex + side * 18;
        var tipX = ex + side * 26;
        var innerX = ex - side * 12;
        var d = "M" + num(ex + side * 6) + " 62" +
          "C" + num(outer + side * 3) + " 90 " + num(outer) + " 120 " + num(outer - side * 2) + " 142" +
          "C" + num(outer - side) + " 152 " + num(tipX - side * 5) + " 158 " + num(tipX) + " " + flickY +
          "Q" + num(ex + side * 5) + " " + num(flickY + 2) + " " + num(ex - side * 7) + " " + num(flickY - 13) +
          "C" + num(innerX) + " 136 " + num(innerX) + " 108 " + num(ex - side * 8) + " 80" +
          "Q" + num(ex - side * 2) + " 62 " + num(ex + side * 6) + " 62Z";
        return '<path d="' + d + '" ' + fill + '/>';
      }
      var d = "M" + num(L - 15) + " 101" +
        "C" + num(L - 23) + " 78 " + num(L - 21) + " 48 " + num(L - 7) + " 31" +
        "C" + num(L + 1) + " 22 " + num(cx - 46) + " " + num(crown + 15) + " " + num(cx - 38) + " " + num(crown + 14) +
        "C" + num(cx - 46) + " " + num(crown + 11) + " " + num(cx - 49) + " " + num(crown + 5) + " " + num(cx - 46) + " " + num(crown) +
        "C" + num(cx - 39) + " " + num(crown + 2) + " " + num(cx - 31) + " " + num(crown + 4) + " " + num(cx - 23) + " " + num(crown + 4) +
        "C" + num(cx - 2) + " " + num(crown - 5) + " " + num(cx + 28) + " " + num(crown - 3) + " " + num(cx + m.hw * 0.8) + " " + num(crown + 15) +
        "C" + num(R + 14) + " " + num(crown + 36) + " " + num(R + 15) + " 78 " + num(R + 9) + " 104" +
        "C" + num(R + 3) + " 90 " + num(R - 4) + " 74 " + num(R - 11) + " 66" +
        "C" + num(cx + 24) + " 52 " + num(cx + 2) + " 53 " + num(cx - 18) + " 60" +
        "C" + num(cx - 38) + " 68 " + num(L + 16) + " 80 " + num(L + 6) + " 92" +
        "C" + num(L - 5) + " 100 " + num(L - 11) + " 102 " + num(L - 15) + " 101Z";
      function groove(path){
        return '<path d="' + path + '" ' + line + ' stroke-width="7" opacity="0.15"/>' +
               '<path d="' + path + '" ' + line + ' stroke-width="3.2" opacity="0.34"/>';
      }
      var grooves =
        groove("M" + num(L + 5) + " 77C" + num(cx - 34) + " 63 " + num(cx - 4) + " 44 " + num(cx + 38) + " 39") +
        groove("M" + num(cx - 26) + " " + num(crown + 19) +
               "C" + num(cx + 2) + " " + num(crown + 9) + " " + num(cx + 36) + " " + num(crown + 13) + " " + num(R - 20) + " 40");
      return {
        back: panel(-1) + panel(1),
        front: '<path d="' + d + '" ' + fill + '/>' + grooves
      };
    }
    function longHair(){
      var bottom = 186;
      var partX = cx + m.hw * 0.52, partY = top + 27;
      function panel(side){
        var ix = function(half){ return cx + side * half; };
        var d = "M" + num(ix(m.hw - 14)) + " 58" +
          "C" + num(ix(m.hw + 8)) + " 56 " + num(ix(m.hw + 14)) + " 66 " + num(ix(m.hw + 15)) + " 92" +
          "L" + num(ix(m.hw + 16)) + " " + num(bottom - 7) +
          "Q" + num(ix(m.hw + 16)) + " " + bottom + " " + num(ix(m.hw + 9)) + " " + bottom +
          "L" + num(ix(25)) + " " + bottom +
          "Q" + num(ix(21)) + " " + bottom + " " + num(ix(21)) + " " + num(bottom - 9) +
          "C" + num(ix(22)) + " 168 " + num(ix(27)) + " 158 " + num(ix(m.hw - 20)) + " 148" +
          "C" + num(ix(m.hw - 13)) + " 132 " + num(ix(m.hw - 13)) + " 104 " + num(ix(m.hw - 14)) + " 58Z";
        var shadeBand = "M" + num(ix(m.hw - 14)) + " 70" +
          "C" + num(ix(m.hw - 13)) + " 104 " + num(ix(m.hw - 13)) + " 132 " + num(ix(m.hw - 20)) + " 148" +
          "C" + num(ix(27)) + " 158 " + num(ix(22)) + " 168 " + num(ix(21)) + " " + num(bottom - 9) +
          "L" + num(ix(21)) + " " + bottom + "L" + num(ix(34)) + " " + bottom +
          "C" + num(ix(36)) + " 162 " + num(ix(m.hw - 4)) + " 148 " + num(ix(m.hw + 1)) + " 128" +
          "C" + num(ix(m.hw + 2)) + " 104 " + num(ix(m.hw + 1)) + " 84 " + num(ix(m.hw - 2)) + " 70Z";
        var strand = '<path d="M' + num(ix(m.hw + 8)) + ' 102L' + num(ix(m.hw + 9)) + ' ' + num(bottom - 14) + '" ' + line + ' stroke-width="3" opacity="0.22"/>';
        return '<path d="' + d + '" ' + fill + '/>' +
          '<path d="' + shadeBand + '" fill="' + detail + '" opacity="0.15"/>' + strand;
      }
      var dome = "M" + num(L - 15) + " 92" +
        "C" + num(L - 16) + " 60 " + num(cx - m.hw * 0.8) + " " + num(top - 3) + " " + num(cx - m.hw * 0.3) + " " + num(top - 9) +
        "C" + num(cx + m.hw * 0.25) + " " + num(top - 11) + " " + num(cx + m.hw * 0.85) + " " + num(top + 2) + " " + num(R + 13) + " " + num(top + 34) +
        "C" + num(R + 15) + " 74 " + num(R + 14) + " 84 " + num(R + 14) + " 92" +
        "C" + num(R + 4) + " 88 " + num(R - 4) + " 80 " + num(partX + 9) + " " + num(partY + 7) +
        "Q" + num(partX) + " " + num(partY + 9) + " " + num(partX - 4) + " " + num(partY + 2) +
        "C" + num(cx + 14) + " " + num(top + 33) + " " + num(cx - m.hw * 0.3) + " " + num(top + 44) + " " + num(L + 14) + " " + num(top + 52) +
        "C" + num(L + 4) + " " + num(top + 58) + " " + num(L - 10) + " 88 " + num(L - 15) + " 92Z";
      var grooves =
        '<path d="M' + num(partX - 12) + ' ' + num(partY - 6) + 'C' + num(cx) + ' ' + num(top + 16) + ' ' + num(cx - m.hw * 0.5) + ' ' + num(top + 26) + ' ' + num(L + 16) + ' ' + num(top + 42) + '" ' + line + ' stroke-width="3" opacity="0.30"/>' +
        '<path d="M' + num(partX - 4) + ' ' + num(partY - 16) + 'C' + num(cx + 8) + ' ' + num(top + 4) + ' ' + num(cx - m.hw * 0.42) + ' ' + num(top + 12) + ' ' + num(L + 22) + ' ' + num(top + 28) + '" ' + line + ' stroke-width="3" opacity="0.24"/>';
      var partD = "M" + num(partX - 1) + " " + num(partY + 4) +
        "C" + num(partX + 1) + " " + num(partY - 2) + " " + num(partX + 4) + " " + num(top + 22) + " " + num(partX + 6) + " " + num(top + 19);
      var part = '<path d="' + partD + '" fill="none" stroke="' + detail + '" stroke-width="5" stroke-linecap="round" opacity="0.30"/>' +
        '<path d="' + partD + '" fill="none" stroke="' + skin + '" stroke-width="2.6" stroke-linecap="round"/>';
      return {
        back: panel(-1) + panel(1),
        front: '<path d="' + dome + '" ' + fill + '/>' + grooves + part
      };
    }
    function curlLargeHair(){
      var cy = 92, R = m.hw + 29, hairY = 61, iwL = m.hw - 9, tipY = 176;
      var prof = [[89, iwL], [105, iwL], [121, iwL - 2], [135, iwL - 6],
                  [146, iwL - 14], [156, 26], [166, 22], [176, 21]];
      function innerHalfL(y){
        if (y <= prof[0][0]) return prof[0][1];
        for (var i = 1; i < prof.length; i++){
          if (y <= prof[i][0]){
            var t = (y - prof[i - 1][0]) / (prof[i][0] - prof[i - 1][0]);
            return prof[i - 1][1] + (prof[i][1] - prof[i - 1][1]) * t;
          }
        }
        return 21;
      }
      var pts = [[cx - 21, tipY]];
      var aL = 112 * Math.PI / 180;
      var oL = [cx + Math.cos(aL) * R, cy + Math.sin(aL) * R];
      var oR = [cx - Math.cos(aL) * R, oL[1]];
      pts.push([(cx - 21 + oL[0]) / 2, Math.max(tipY, oL[1]) + 2]);
      for (var deg = 112; deg <= 428; deg += 9){
        var rad = deg * Math.PI / 180, off = (pts.length % 2 ? 1 : -1) * 2.9;
        pts.push([cx + Math.cos(rad) * (R + off), cy + Math.sin(rad) * (R + off)]);
      }
      pts.push([(cx + 21 + oR[0]) / 2, Math.max(tipY, oR[1]) + 2]);
      pts.push([cx + 21, tipY]);
      [166, 156, 146, 135, 121, 105, 89].forEach(function(yy, i){
        pts.push([cx + innerHalfL(yy) + (i % 2 ? 1 : -1) * (yy > 150 ? 0.6 : 1.5), yy]);
      });
      for (var i2 = 0; i2 <= 8; i2++){
        var hx = cx + iwL - i2 * (2 * iwL / 8);
        pts.push([hx, hairY + 7 * Math.pow(Math.abs(hx - cx) / iwL, 2) + (i2 % 2 ? 1.7 : -1.7)]);
      }
      [89, 105, 121, 135, 146, 156, 166].forEach(function(yy, i){
        pts.push([cx - innerHalfL(yy) + (i % 2 ? -1 : 1) * (yy > 150 ? 0.6 : 1.5), yy]);
      });
      var texFront = "", texBack = "", row = 0, x, y;
      for (y = cy - R + 16; y < 166; y += 14, row++){
        var dy = y - cy;
        if (Math.abs(dy) >= R - 8) continue;
        var half = Math.sqrt(R * R - dy * dy) - 12;
        for (x = cx - half + (row % 2 ? 8 : 0); x <= cx + half; x += 16){
          if (y > hairY - 4 && Math.abs(x - cx) < innerHalfL(Math.max(89, y)) + 9) continue;
          var a0 = ((row * 137 + Math.round(x) * 53) % 360) * Math.PI / 180;
          var a1 = a0 + Math.PI * 1.5;
          var arc = '<path d="M' + num(x + Math.cos(a0) * 8) + ' ' + num(y + Math.sin(a0) * 8) +
            'A8 8 0 1 1 ' + num(x + Math.cos(a1) * 8) + ' ' + num(y + Math.sin(a1) * 8) +
            '" ' + line + ' stroke-width="3" opacity="0.34"/>';
          if (y <= 108) texFront += arc; else texBack += arc;
        }
      }
      var capProf = [[89, iwL], [105, iwL], [115, iwL], [121, iwL + 1],
                     [126, iwL + 4], [130, iwL + 7]];
      var capPts = [];
      capProf.slice().reverse().forEach(function(p, i){
        capPts.push([cx - p[1] + (i % 2 ? -1 : 1) * 1.2, p[0]]);
      });
      for (var i3 = 0; i3 <= 8; i3++){
        var hx2 = cx - iwL + i3 * (2 * iwL / 8);
        capPts.push([hx2, hairY + 7 * Math.pow(Math.abs(hx2 - cx) / iwL, 2) + (i3 % 2 ? -1.7 : 1.7)]);
      }
      capProf.forEach(function(p, i){
        capPts.push([cx + p[1] + (i % 2 ? 1 : -1) * 1.2, p[0]]);
      });
      function outerPt(deg){
        var k = Math.round((deg - 112) / 9);
        var rad2 = deg * Math.PI / 180, off2 = (k % 2 ? 1 : -1) * 2.9;
        return [cx + Math.cos(rad2) * (R + off2), cy + Math.sin(rad2) * (R + off2)];
      }
      var oEndR = outerPt(391), oEndL = outerPt(148);
      [0.33, 0.66].forEach(function(t, i){
        capPts.push([cx + (iwL + 7) + (oEndR[0] - (cx + iwL + 7)) * t,
                     130 + (oEndR[1] - 130) * t + (i % 2 ? -1.6 : 2.2)]);
      });
      for (var deg2 = 391; deg2 >= 148; deg2 -= 9) capPts.push(outerPt(deg2));
      [0.34, 0.67].forEach(function(t, i){
        capPts.push([oEndL[0] + ((cx - iwL - 7) - oEndL[0]) * t,
                     oEndL[1] + (130 - oEndL[1]) * t + (i % 2 ? -1.6 : 2.2)]);
      });
      function neckLobe(side){
        var lp = [[cx + side * 12, 138], [cx + side * 30, 143], [cx + side * 39, 154],
                  [cx + side * 38, 165], [cx + side * 30, 173], [cx + side * 19, 177],
                  [cx + side * 13, 168]];
        return '<path d="' + smoothClosed(lp) + '" ' + fill + '/>';
      }
      return {
        back: '<path d="' + smoothClosed(pts) + '" ' + fill + '/>' + texBack +
              neckLobe(-1) + neckLobe(1),
        front: '<path d="' + smoothClosed(capPts) + '" ' + fill + '/>' + texFront
      };
    }
    function curlHair(size){
      if (size === "l") return curlLargeHair();
      var P = {
        s: { out:5,            topOff:8,            bottom:100, iw:m.hw - 9,  hairY:62, amp:3,   arcR:6 },
        m: { out:13, topOff:16, bottom:126, iw:m.hw - 11, hairY:59, amp:3.8, arcR:7 }
      }[size];
      var rx = m.hw + P.out, topY = top - P.topOff, hairY = P.hairY;
      var shoulderY = top + 34, arcRy = shoulderY - topY;
      var pts = [], x, y, a;
      function sc(scale){ return (pts.length % 2 ? 1 : -1) * P.amp * scale; }
      function taper(yy){
        var d = P.bottom - yy;
        return d < 16 ? (16 - d) * 0.32 : 0;
      }
      function innerHalf(yy){ return P.iw; }
      for (y = P.bottom; y > shoulderY + 6; y -= 11)
        pts.push([cx - rx + taper(y) + sc(0.55), y]);
      for (a = 180; a >= 0; a -= 10){
        var rad = a * Math.PI / 180, off = sc(0.55);
        pts.push([cx + Math.cos(rad) * (rx + off), shoulderY - Math.sin(rad) * (arcRy + off * 0.7)]);
      }
      for (y = shoulderY + 11; y < P.bottom; y += 11)
        pts.push([cx + rx - taper(y) + sc(0.55), y]);
      pts.push([cx + rx - taper(P.bottom), P.bottom]);
      var ibY = size === "s" ? hairY + 24 : P.bottom - 14;
      var ibX = cx + innerHalf(ibY) + (size === "s" ? 0 : 3);
      var steps = Math.max(2, Math.round((cx + rx - taper(P.bottom) - ibX) / 13));
      for (var i = 1; i <= steps; i++)
        pts.push([cx + rx - taper(P.bottom) + (ibX - (cx + rx - taper(P.bottom))) * i / steps,
                  P.bottom + (ibY - P.bottom) * i / steps + (i < steps ? sc(0.4) : 0)]);
      for (y = ibY - 12; y > hairY + 16; y -= 12)
        pts.push([cx + innerHalf(y) + sc(0.45), y]);
      for (x = cx + P.iw; x >= cx - P.iw; x -= 12)
        pts.push([x, hairY + 7 * Math.pow(Math.abs(x - cx) / P.iw, 2) + sc(0.55)]);
      for (y = hairY + 24; y < ibY; y += 12)
        pts.push([cx - innerHalf(y) + sc(0.45), y]);
      for (i = 1; i < steps; i++)
        pts.push([cx - innerHalf(ibY) - (size === "s" ? 0 : 3) + ((cx - rx + taper(P.bottom)) - (cx - innerHalf(ibY) - (size === "s" ? 0 : 3))) * i / steps,
                  ibY + (P.bottom - ibY) * i / steps + sc(0.4)]);
      var tex = "", row = 0;
      for (y = topY + 16; y < P.bottom - 9; y += 15, row++){
        var half = y < shoulderY
          ? rx * Math.sqrt(Math.max(0, 1 - Math.pow((shoulderY - y) / arcRy, 2)))
          : rx;
        half -= 11 + taper(y) * 0.8;
        for (x = cx - half + (row % 2 ? 8 : 0); x <= cx + half; x += 17){
          if (y > hairY - 4 && Math.abs(x - cx) < P.iw + 8) continue;
          if (y > P.bottom - 24 && Math.abs(x - cx) > rx - 26) continue;
          var a0 = ((row * 137 + Math.round(x) * 53) % 360) * Math.PI / 180;
          var a1 = a0 + Math.PI * 1.5;
          tex += '<path d="M' + num(x + Math.cos(a0) * P.arcR) + ' ' + num(y + Math.sin(a0) * P.arcR) +
            'A' + P.arcR + ' ' + P.arcR + ' 0 1 1 ' +
            num(x + Math.cos(a1) * P.arcR) + ' ' + num(y + Math.sin(a1) * P.arcR) +
            '" ' + line + ' stroke-width="3" opacity="0.34"/>';
        }
      }
      return { back:"", front:'<path d="' + smoothClosed(pts) + '" ' + fill + '/>' + tex };
    }
    function crewHair(){
      var tipY = 114;                  
      var d = "M" + num(L + 4) + " " + tipY +
        "C" + num(L - 1) + " 96 " + num(L - 2) + " 72 " + num(L + 3) + " " + num(top + 26) +
        "C" + num(cx - m.hw * 0.8) + " " + num(top + 7) + " " + num(cx - m.hw * 0.55) + " " + num(top - 3) + " " + cx + " " + num(top - 3) +
        "C" + num(cx + m.hw * 0.55) + " " + num(top - 3) + " " + num(cx + m.hw * 0.8) + " " + num(top + 7) + " " + num(R - 3) + " " + num(top + 26) +
        "C" + num(R + 2) + " 72 " + num(R + 1) + " 96 " + num(R - 4) + " " + tipY +
        "C" + num(R - 7) + " 96 " + num(R - 8) + " 76 " + num(R - 10) + " 64" +
        "C" + num(cx + m.hw * 0.45) + " 59 " + num(cx + 17) + " 62 " + cx + " 67" +
        "C" + num(cx - 17) + " 62 " + num(cx - m.hw * 0.45) + " 59 " + num(L + 10) + " 64" +
        "C" + num(L + 8) + " 76 " + num(L + 7) + " 96 " + num(L + 4) + " " + tipY + "Z";
      var shadeLine = '<path d="M' + num(L + 12) + ' 60' +
        'C' + num(cx - m.hw * 0.45) + ' 55 ' + num(cx - 16) + ' 58 ' + cx + ' 62.5' +
        'C' + num(cx + 16) + ' 58 ' + num(cx + m.hw * 0.45) + ' 55 ' + num(R - 12) + ' 60" ' +
        line + ' stroke-width="3.5" opacity="0.7"/>';
      return '<path d="' + d + '" ' + fill + '/>' + shadeLine;
    }
    switch (state.hair){
      case "bald":
        break;
      case "crew":
        front = crewHair();
        break;
      case "short":
        front = shortHair();
        break;
      case "wavy": {
        var wavy = wavyHair();
        back = wavy.back;
        front = wavy.front;
        break;
      }
      case "long": {
        var long = longHair();
        back = long.back;
        front = long.front;
        break;
      }
      case "curl-s":
      case "curl-m":
      case "curl-l":
      case "curl":
        var curl = curlHair(state.hair === "curl-s" ? "s" :
                            state.hair === "curl-l" ? "l" : "m");
        back = curl.back;
        front = curl.front;
        break;
      case "tuft": {
        function tuftRight(){
          var tcx = R + 1, pts = [];
          for (var a = 0; a < 360; a += 24){
            var rad = a * Math.PI / 180, bump = Math.sin(a * 5 * Math.PI / 180) * 3;
            var inner = Math.max(0, -Math.cos(rad));
            pts.push([tcx + Math.cos(rad) * (12.5 + bump - 3 * inner), 85 + Math.sin(rad) * (27 + bump)]);
          }
          return '<path d="' + smoothClosed(pts) + '" ' + fill + '/>' +
            '<path d="M' + num(tcx - 4) + ' 70q5 15 0 32" ' + line + ' stroke-width="3" opacity="0.32"/>';
        }
        var tuftBase = tuftRight();
        front = '<g transform="translate(240 0) scale(-1 1)">' + tuftBase + '</g>' + tuftBase;
        break;
      }
      case "bun": {
        var bunCy = top - 8;
        front = '<circle cx="' + cx + '" cy="' + num(bunCy) + '" r="19" ' + fill + '/>' +
          '<path d="M' + num(cx - 12) + ' ' + num(bunCy + 4) + 'q12 -13 24 0" ' + line + ' stroke-width="3" opacity="0.4"/>' +
          cap(4, 5, 102, top + 23, top + 38, false) +
          '<path d="M' + num(L + 14) + ' ' + num(top + 30) + 'Q' + cx + ' ' + num(top + 10) + ' ' + num(R - 14) + ' ' + num(top + 30) + '" ' + line + ' stroke-width="3" opacity="0.3"/>';
        break;
      }
      case "space-buns": {
        var brx = 20, bry = 49, bx = m.hw + 13, bcy = 98;
        function bunSide(side){
          var bcx = cx + side * bx;
          return '<ellipse cx="' + num(bcx) + '" cy="' + bcy + '" rx="' + brx + '" ry="' + bry + '" ' + fill + '/>' +
            '<ellipse cx="' + num(bcx) + '" cy="' + bcy + '" rx="' + num(brx * 0.62) + '" ry="' + num(bry * 0.62) + '" ' + line + ' stroke-width="3" opacity="0.4"/>' +
            '<ellipse cx="' + num(bcx) + '" cy="' + bcy + '" rx="' + num(brx * 0.3) + '" ry="' + num(bry * 0.3) + '" ' + line + ' stroke-width="3" opacity="0.4"/>';
        }
        var partCap = '<path d="M' + num(L - 4) + ' 98' +
          'C' + num(L - 4) + ' ' + num(top + 30) + ' ' + num(cx - m.hw * 0.72) + ' ' + num(top - 5) + ' ' + cx + ' ' + num(top - 5) +
          'C' + num(cx + m.hw * 0.72) + ' ' + num(top - 5) + ' ' + num(R + 4) + ' ' + num(top + 30) + ' ' + num(R + 4) + ' 98' +
          'C' + num(R - 6) + ' ' + num(top + 42) + ' ' + num(cx + m.hw * 0.42) + ' ' + num(top + 34) + ' ' + num(cx + 9) + ' ' + num(top + 27) +
          'Q' + cx + ' ' + num(top + 16) + ' ' + num(cx - 9) + ' ' + num(top + 27) +
          'C' + num(cx - m.hw * 0.42) + ' ' + num(top + 34) + ' ' + num(L + 6) + ' ' + num(top + 42) + ' ' + num(L - 4) + ' 98Z" ' + fill + '/>';
        var sweeps =
          '<path d="M' + num(cx - 5) + ' 58C' + num(cx - 20) + ' 48 ' + num(cx - 42) + ' 51 ' + num(cx - 57) + ' 68" ' + line + ' stroke-width="3" opacity="0.32"/>' +
          '<path d="M' + num(cx + 5) + ' 58C' + num(cx + 20) + ' 48 ' + num(cx + 42) + ' 51 ' + num(cx + 57) + ' 68" ' + line + ' stroke-width="3" opacity="0.32"/>';
        var centrePart =
          '<path d="M' + cx + ' 53L' + cx + ' 30" fill="none" stroke="' + detail + '" stroke-width="7" stroke-linecap="round" opacity="0.22"/>' +
          '<path d="M' + cx + ' 53L' + cx + ' 30" fill="none" stroke="' + skin + '" stroke-width="4.5" stroke-linecap="round"/>';
        front = partCap + sweeps + centrePart + bunSide(-1) + bunSide(1);
        break;
      }
    }
    return { back:back, front:front };
  }
function beardLayer(state){
    if (state.age!=="adult"||state.style!=="male"||state.beard==="none") return "";
    var color = HAIR_COLORS[state.hairColor];
    var edge = lum(color) < 0.16 ? shade(color, 0.30) : shade(color, -0.26);
    var detail = lum(color) < 0.16 ? shade(color, 0.38) : shade(color, -0.30);
    var fill = 'fill="' + color + '" stroke="' + edge + '" stroke-width="2.5" stroke-linejoin="round"';
    var line = 'fill="none" stroke="' + detail + '" stroke-linecap="round"';
    function strands(list, width, opacity){
      return list.map(function(d){
        return '<path d="' + d + '" ' + line + ' stroke-width="' + width + '" opacity="' + opacity + '"/>';
      }).join("");
    }
    function classicMoustache(){
      var d = "M120 126.8" +
        "C113 123.8 104 123.2 96 125.2C90 126.7 86.5 129.5 85 134" +
        "C90 131.8 96 130.2 104 129.8C111 129.5 116 129.8 120 130.6" +
        "C124 129.8 129 129.5 136 129.8C144 130.2 150 131.8 155 134" +
        "C153.5 129.5 150 126.7 144 125.2C136 123.2 127 123.8 120 126.8Z";
      return '<path d="' + d + '" ' + fill + '/>' +
        strands(["M100 127.6Q108 126.4 115 128.2", "M140 127.6Q132 126.4 125 128.2"], 2.6, 0.3);
    }
    function walrusMoustache(){
      var d = "M120 126.5" +
        "C127 120.5 140 118.5 150 122C158.5 125 162.5 131 161 137.5" +
        "L155 133L150 137.5L145 132.8L141 132.5L135 136L130.5 132.5" +
        "L126 136.5L120 133" +
        "L114 136.5L109.5 132.5L105 136L99 132.5L95 132.8L90 137.5" +
        "L85 133L79 137.5" +
        "C77.5 131 81.5 125 90 122" +
        "C100 118.5 113 120.5 120 126.5Z";
      return '<path d="' + d + '" ' + fill + '/>' +
        strands(["M128 126Q140 123 150 129", "M112 126Q100 123 90 129",
                 "M131 130.5Q141 129 149 134.5", "M109 130.5Q99 129 91 134.5"], 2.6, 0.3);
    }
    function handlebarMoustache(){
      var d = "M120 125.6" +
        "C123 122.8 125.5 121.2 128.5 120.9" +
        "C133 120.5 138 121.4 142 122.4" +
        "C147 123.6 151 124.2 154 124.2" +
        "C157.5 123.4 159.2 121.4 159.2 118.8" +
        "C159.2 116.9 158.2 115.8 156.9 115.9" +
        "C155.8 116 155.4 116.6 155.9 117.4" +
        "Q154.8 119.6 152.2 118.8Q150.2 118 150.5 116" +
        "C151 113.5 153.5 111 156.5 110" +
        "C160 108.9 163.5 110.8 165.2 114.5" +
        "C166.8 118 166.5 122 164.8 125.2" +
        "C162.8 128.8 159 131 154.9 131.5" +
        "C151 132 148 132.1 145.8 132" +
        "C142 131.8 139 131.4 136.5 131.2" +
        "C133 131 128 130.9 124 131.1" +
        "C122 131.2 120.8 131.3 120 130.7" +
        "C119.2 131.3 118 131.2 116 131.1" +
        "C112 130.9 107 131 103.5 131.2" +
        "C101 131.4 98 131.8 94.2 132" +
        "C92 132.1 89 132 85.1 131.5" +
        "C81 131 77.2 128.8 75.2 125.2" +
        "C73.5 122 73.2 118 74.8 114.5" +
        "C76.5 110.8 80 108.9 83.5 110" +
        "C86.5 111 89 113.5 89.5 116" +
        "Q89.8 118 87.8 118.8Q85.2 119.6 84.1 117.4" +
        "C84.6 116.6 84.2 116 83.1 115.9" +
        "C81.8 115.8 80.8 116.9 80.8 118.8" +
        "C80.8 121.4 82.5 123.4 86 124.2" +
        "C89 124.2 93 123.6 98 122.4" +
        "C102 121.4 107 120.5 111.5 120.9" +
        "C114.5 121.2 117 122.8 120 125.6Z";
      return '<path d="' + d + '" ' + fill + '/>' +
        strands(["M127 125.8Q139 124.8 150 127.2",
                 "M113 125.8Q101 124.8 90 127.2",
                 "M157.5 125.5Q161.5 121.5 160.5 116.5",
                 "M82.5 125.5Q78.5 121.5 79.5 116.5"], 2.6, 0.3);
    }
    if ((state.beard==="walrus"||state.beard==="moustache")) return walrusMoustache();
    if (state.beard === "handlebar") return handlebarMoustache();
    if (state.beard === "goatee"){
      var patch = "M109 158Q109 154 115 153.5L125 153.5Q131 154 131 158" +
        "C132 166 130 174 126 178Q120 180.5 114 178C110 174 108 166 109 158Z";
      return classicMoustache() + '<path d="' + patch + '" ' + fill + '/>' +
        strands(["M114 159C113.5 165 114 171 116 176",
                 "M120 159L120 177",
                 "M126 159C126.5 165 126 171 124 176"], 3, 0.28);
    }
    var cheekTop = "C169 111 162 117.5 154 120.5" +
      "C146 122.5 136 121.8 128 123.2Q120 127.2 112 123.2" +
      "C104 121.8 94 122.5 86 120.5C78 117.5 71 111 67 104Z";
    var mouthWindow = "M92.5 140C92.5 132.5 99 129.3 108 129.8" +
      "Q120 131.3 132 129.8C141 129.3 147.5 132.5 147.5 140" +
      "C147.5 147 140 152.5 120 152.5C100 152.5 92.5 147 92.5 140Z";
    var jawStrands = ["M74 138C74 152 80 164 90 172",
                      "M166 138C166 152 160 164 150 172"];
    if (state.beard === "full"){
      var full = "M67 104C65.5 116 63.5 128 63.5 140" +
        "C63.5 154 67 166 76 174C84 181 94 185 106 186L134 186" +
        "C146 185 156 181 164 174C173 166 176.5 154 176.5 140" +
        "C176.5 128 174.5 116 173 104" + cheekTop;
      return '<path d="' + full + mouthWindow + '" fill-rule="evenodd" ' + fill + '/>' +
        strands(jawStrands.concat([
          "M104 160C103 168 104 176 107 182",
          "M120 160C120 168 120 176 120 183",
          "M136 160C137 168 136 176 133 182"]), 3, 0.28);
    }
    var long = "M67 104C65.5 116 63.5 128 63.5 140" +
      "C63.5 156 66 170 72 182C78 196 86 210 97 219" +
      "C105 225 113 228.5 120 229.5C127 228.5 135 225 143 219" +
      "C154 210 162 196 168 182C174 170 176.5 156 176.5 140" +
      "C176.5 128 174.5 116 173 104" + cheekTop;
    return '<path d="' + long + mouthWindow + '" fill-rule="evenodd" ' + fill + '/>' +
      strands(jawStrands.concat([
        "M84 150C84 176 90 198 100 212",
        "M104 160C103 182 106 202 112 216",
        "M120 162C120 184 120 204 120 220",
        "M136 160C137 182 134 202 128 216",
        "M156 150C156 176 150 198 140 212"]), 3, 0.28);
  }
function esc(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function avatarLabel(p){
  if(p.age==="none")return "Unchosen avatar";
  const who=(p.age==="adult"?"Adult ":"Child ")+p.style;
  const hair=p.hair==="bald"?"bald":HAIR_LABELS[p.hair]+" "+p.hairColor+" hair";
  const beard=p.beard!=="none"?", "+BEARD_LABELS[p.beard].toLowerCase():"";
  const shirt=p.favorite==="none"?"no Favorite color yet":p.favorite+" shirt";
  return `${who} avatar, ${hair}${beard}, tone ${p.tone} skin, ${shirt}`;
}
function renderParts(p){
  const unchosen=p.age==="none";
  const baseKey=unchosen?"adult-male":p.age+"-"+p.style;
  const skin=unchosen?"#4a7dff":SKIN_TONES[p.tone];
  const fav=unchosen?"#2f5fd0":(p.favorite==="none"?"#000":FAVORITES[p.favorite]);
  let base=BASES[baseKey]
    .replace(/(class="skin-fill"[^>]*?fill=")#[0-9a-f]+(")/g,`$1${skin}$2`)
    .replace(/(class="(?:dv-neck )?skin-shadow"[^>]*?fill=")#[0-9a-f]+(")/g,`$1${shade(skin,-0.16)}$2`)
    .replace('class="shirt-fill" d=',`class="shirt-fill"${(!unchosen&&p.favorite==="white")?' stroke="#aeb6c4" stroke-width="2.5"':""} d=`)
    .replace(/(class="shirt-fill"[^>]*?fill=")#[0-9a-f]+(")/,`$1${fav}$2`)
    .replace(/(class="shirt-shadow"[^>]*?fill=")#[0-9a-f]+(")/,
      `$1${(!unchosen&&p.favorite==="white")?"#c9cfda":shade(fav,-0.18)}$2`);
  if(!(p.hair==="bald"||p.hair==="tuft"))
    base=base.replace(/<ellipse class="bald-shine"[^>]*\/>/,"");
  const layers=unchosen?{back:"",front:""}:hairLayers(p);
  const beard=unchosen?"":beardLayer(p);
  const hc=HAIR_COLORS[p.hairColor];
  const browShade=p.hairColor==="white"?-0.48:((p.hairColor==="blond"||p.hairColor==="grey")?-0.42:-0.28);
  const female=p.style==="female";
  let face=FACE
    .replace('class="dv-brows" fill="none" stroke="#2a1a10" stroke-width="5"',
      `class="dv-brows" fill="none" stroke="${shade(hc,browShade)}" stroke-width="${female?4:5}"`)
    .replace('class="dv-brow-l" d="M85 87 Q97 80 109 86"',
      `class="dv-brow-l" d="${female?"M86 87 Q97 80 108 86":"M85 87 Q97 80 109 86"}"`)
    .replace('class="dv-brow-r" d="M131 86 Q143 80 155 87"',
      `class="dv-brow-r" d="${female?"M132 86 Q143 80 154 87":"M131 86 Q143 80 155 87"}"`)
    .replace('class="dv-nose" d="M121 111 Q127 120 119 125" fill="none" stroke="#b98a2e"',
      `class="dv-nose" d="M121 111 Q127 120 119 125" fill="none" stroke="${shade(skin,p.tone===5?-0.72:-0.38)}"`);
  const adultFemale=p.age==="adult"&&p.style==="female";
  if(!adultFemale)face=face.replace(/<g class="dv-liner"[\s\S]*?<\/g>\s*(?=<!--|<g fill="none" stroke="#2a1a10" stroke-width="5.5")/,"");
  else face=face.replace('style="visibility:hidden"','');
  if(adultFemale)face=face.replaceAll('opacity="0"','opacity="0" style="visibility:hidden"');
  return {base,back:layers.back,front:layers.front,beard,face,fav};
}
// Full bust (builder / pass-the-phone). Neutral expression; animation module
// drives .dv-glance/.dv-blink/.dv-eyelids-*/.dv-mouth-* when attached.
function avatarSVG(player,opts={}){
  const p=cleanAvatar(player,opts.takenFavorites);
  const r=renderParts(p);
  const size=opts.size?` width="${opts.size}" height="${opts.size}"`:"";
  const label=opts.label===null?' aria-hidden="true"':` role="img" aria-label="${esc(opts.label||avatarLabel(p))}"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"${size}${label}>`+
    `<g class="dv-hair-back">${r.back}</g>${r.base}`+
    `<g class="dv-beard">${r.beard}</g><g class="dv-hair-front">${r.front}</g>${r.face}</svg>`;
}
// Tiny in-game tile: head/hair crop on Favorite background (black when
// unchosen / favorite "none", so Blueman isn't blue-on-blue), outline
// so white-on-white / blond-on-amber still read at ~15px.
function avatarTinySVG(player,opts={}){
  const p=cleanAvatar(player,opts.takenFavorites);
  const r=renderParts(p);
  const base=r.base
    .replace(/<path class="shirt-(?:fill|shadow)"[^>]*\/>/g,"")
    .replace(/<path class="dv-neck skin-shadow"[^>]*\/>/,"");
  const halo=[r.back,r.beard,r.front].map(s=>
    (s.match(/<(?:path|ellipse|circle)\b[^>]*\/>/g)||[])
      .filter(t=>{const f=/fill="([^"]*)"/.exec(t);return f&&f[1]!=="none"&&!/\bopacity=/.test(t);})
      .map(t=>t.replace(/fill="[^"]*"/,'fill="#2e2a26"')
                .replace(/stroke="[^"]*"/,'stroke="#2e2a26"')
                .replace(/stroke-width="[^"]*"/,'stroke-width="11"')
                .replace(/\/?>$/,' stroke-linejoin="round" stroke-linecap="round"/>'))
      .join("")).join("");
  const size=opts.size||15;
  const label=opts.label===null?' aria-hidden="true"':` role="img" aria-label="${esc(opts.label||avatarLabel(p))}"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="27 3 186 186" width="${size}" height="${size}"${label}>`+
    `<rect x="27" y="3" width="186" height="186" fill="${p.age==="none"||p.favorite==="none"?"#000":r.fav}"/>`+
    `<g aria-hidden="true">${halo}</g><g class="dv-hair-back">${r.back}</g>${base}`+
    `<g class="dv-beard">${r.beard}</g><g class="dv-hair-front">${r.front}</g>${r.face}</svg>`;
}
// DV1 codec: DV1|name|favorite|age|gender|tone|hair|hairColor|beard
function encodeAvatar(player){
  const p=cleanAvatar(player);
  if(p.age==="none"||p.favorite==="none")
    throw new Error("Cannot encode an avatar with no Favorite color chosen");
  return ["DV1",encodeURIComponent(p.name),p.favorite,p.age,p.style,
    String(p.tone),p.hair,p.hairColor,p.beard].join("|");
}
// Strict parse. Returns {ok:true,player,favoriteTaken} or {ok:false,error}.
// Legacy beard "moustache" imports as "walrus".
function parseAvatarCode(raw,takenFavorites=[]){
  const fail=error=>({ok:false,error});
  if(typeof raw!=="string"||!raw.trim())return fail("no code was found");
  const code=raw.trim();
  if(/\s/.test(code))return fail("the code contains spaces (the name must be URI-encoded, e.g. %20 for a space)");
  const parts=code.split("|");
  if(parts.length!==9)return fail("expected 9 |-separated parts, found "+parts.length);
  if(parts[0]!=="DV1")return fail("the code must start with DV1");
  let name;try{name=decodeURIComponent(parts[1]);}
  catch{return fail("the name is not valid URI-encoded text");}
  const canonical=parts[1].replace(/%[0-9a-fA-F]{2}/g,s=>s.toUpperCase());
  if(encodeURIComponent(name)!==canonical)
    return fail("the name must be URI-encoded (e.g. %20 for a space, %7C for a pipe)");
  if(Array.from(name).length>12)return fail("the name is longer than 12 characters");
  if(name!==name.trim()||/[\u0000-\u001f\u007f]/.test(name))
    return fail("the name has leading/trailing spaces or control characters");
  if(!FAVORITES[parts[2]])return fail('unknown Favorite color "'+parts[2].slice(0,24)+'"');
  const age=parts[3],gender=parts[4];
  if(age!=="adult"&&age!=="child")return fail("age must be adult or child");
  if(gender!=="male"&&gender!=="female")return fail("gender must be male or female");
  if(!/^[0-5]$/.test(parts[5]))return fail("tone must be a whole number from 0 to 5");
  if(!HAIR_LABELS[parts[6]])return fail('unknown hair "'+parts[6].slice(0,24)+'"');
  if(!hairOptions(age,gender).includes(parts[6]))
    return fail(HAIR_LABELS[parts[6]]+" hair isn't available for a"+(age==="adult"?"n adult ":" child ")+gender);
  if(!HAIR_COLORS[parts[7]])return fail('unknown hair color "'+parts[7].slice(0,24)+'"');
  const beard=parts[8]==="moustache"?"walrus":parts[8];
  if(!BEARD_ORDER.includes(beard))return fail('unknown beard "'+parts[8].slice(0,24)+'"');
  if(beard!=="none"&&!(age==="adult"&&gender==="male"))return fail("a beard is adult male only");
  const taken=new Set([...(takenFavorites||[])].filter(f=>FAVORITES[f]));
  return {ok:true,favoriteTaken:taken.has(parts[2]),
    player:{name,age,style:gender,tone:Number(parts[5]),hair:parts[6],
      hairColor:parts[7],beard,favorite:parts[2]}};
}

return { SKIN_TONES, HAIR_COLORS, FAVORITES, HAIR_LABELS, BEARD_ORDER, BEARD_LABELS, hairOptions, cleanAvatar, withAge, withGender, avatarLabel, avatarSVG, avatarTinySVG, encodeAvatar, parseAvatarCode };
})();
const AVAnim = (() => {
// Avatar animation — Stage 8. One shared scheduler for all seats.
// Timing (Jon, 2026-12-26): centre 12-28s; 85% quick glance 0.7-1.2s,
// 15% thinking glance 2.5-4s tilt up; smirk+eyelid locked to the one glance
// amount; blink 2.5-5.5s, 12% double, deferred out of glances, 35% blink on
// return; pauses while hidden; prefers-reduced-motion = neutral still face.
// Adult female: eyelids stay hidden (stationary liner in core art), smirk locks.
const FACE = {
  centreMin: 12000, centreMax: 28000,
  quickHoldMin: 700, quickHoldMax: 1200,
  thinkingChance: 0.15, thinkingHoldMin: 2500, thinkingHoldMax: 4000,
  shift: 8, tilt: 1, transitionMs: 200,
  blinkMin: 2500, blinkMax: 5500,
  doubleBlinkChance: 0.12, returnBlinkChance: 0.35,
  blinkMs: 220, doubleBlinkGapMs: 80, blinkClosedScaleY: 0.12,
};
const num3 = v => Math.round(v * 1000) / 1000;
// cubic-bezier(0.25,0.1,0.25,1)
function easeGlance(x) {
  if (x <= 0) return 0; if (x >= 1) return 1;
  const x1 = .25, y1 = .1, x2 = .25, y2 = 1;
  const bx = t => { const u = 1 - t; return 3*u*u*t*x1 + 3*u*t*t*x2 + t*t*t; };
  const by = t => { const u = 1 - t; return 3*u*u*t*y1 + 3*u*t*t*y2 + t*t*t; };
  const dbx = t => { const u = 1 - t; return 3*u*u*x1 + 6*u*t*(x2-x1) + 3*t*t*(1-x2); };
  let t = x;
  for (let i = 0; i < 8; i++) {
    const err = bx(t) - x; if (Math.abs(err) < 1e-6) break;
    const slope = dbx(t); if (Math.abs(slope) < 1e-6) break;
    t = Math.max(0, Math.min(1, t - err / slope));
  }
  if (Math.abs(bx(t) - x) > 1e-4) {
    let lo = 0, hi = 1;
    for (let i = 0; i < 24; i++) { t = (lo + hi) / 2; if (bx(t) < x) lo = t; else hi = t; }
  }
  return by(t);
}
function blinkScaleY(p) {
  const closed = FACE.blinkClosedScaleY;
  const smooth = t => t * t * (3 - 2 * t);
  if (p < .36) return 1 - (1 - closed) * smooth(p / .36);
  if (p > .64) return closed + (1 - closed) * smooth((p - .64) / .36);
  return closed;
}
// env injectable for tests: {rng, now, setTimeout, clearTimeout, raf, caf,
// document, matchMedia}. Defaults are the browser globals.
function createAvatarAnimator(env = {}) {
  const rng = env.rng || Math.random;
  const now = env.now || (() => performance.now());
  const setT = env.setTimeout || setTimeout, clearT = env.clearTimeout || clearTimeout;
  const raf = env.raf || (typeof requestAnimationFrame !== "undefined" ? requestAnimationFrame : null);
  const caf = env.caf || (typeof cancelAnimationFrame !== "undefined" ? cancelAnimationFrame : null);
  const doc = env.document !== undefined ? env.document :
    (typeof document !== "undefined" ? document : null);
  const mq = env.matchMedia ? env.matchMedia("(prefers-reduced-motion: reduce)") :
    (typeof matchMedia !== "undefined" ? matchMedia("(prefers-reduced-motion: reduce)") : null);
  const rand = (a, b) => a + rng() * (b - a);
  const seats = new Set();
  let running = false, paused = !!(doc && doc.hidden), rafId = null, lastFrame = null;

  function applyGlance(s) {
    const a = s.glance.amount, dir = s.glance.dir;
    if (s.els.glance) s.els.glance.style.transform =
      `translate(${num3(dir * FACE.shift * a)}px,${num3(s.glance.tilt * FACE.tilt * a)}px)`;
    if (s.els.eyelidsL) s.els.eyelidsL.style.opacity = dir < 0 ? String(num3(a)) : "0";
    if (s.els.eyelidsR) s.els.eyelidsR.style.opacity = dir > 0 ? String(num3(a)) : "0";
    const ly = dir > 0 ? 136 + 6 * a : 136, ry = dir < 0 ? 136 + 6 * a : 136;
    if (s.els.mouthL) s.els.mouthL.setAttribute("d", `M100 ${num3(ly)} Q110 144 120 144`);
    if (s.els.mouthR) s.els.mouthR.setAttribute("d", `M120 144 Q130 144 140 ${num3(ry)}`);
  }
  function applyBlink(s) {
    if (s.els.blink) s.els.blink.style.transform = `scaleY(${num3(s.blink.scaleY)})`;
  }
  function arm(s, name, timer) {
    timer.deadline = now() + timer.remaining;
    timer.id = setT(() => { delete s.timers[name]; timer.fn(); }, timer.remaining);
  }
  function schedule(s, name, delay, fn) {
    cancel(s, name);
    const timer = { fn, remaining: delay, deadline: 0, id: null };
    s.timers[name] = timer;
    if (running && !paused) arm(s, name, timer);
  }
  function cancel(s, name) {
    const t = s.timers[name];
    if (t) { if (t.id !== null) clearT(t.id); delete s.timers[name]; }
  }
  function ensureLoop() {
    if (raf && rafId === null && running && !paused &&
        [...seats].some(s => s.animations.length)) {
      lastFrame = null; rafId = raf(tick);
    }
  }
  function animate(s, duration, onUpdate, onComplete) {
    s.animations.push({ duration, elapsed: 0, onUpdate, onComplete, done: false });
    ensureLoop();
  }
  function tick(t) {
    rafId = null;
    if (!running || paused) return;
    const delta = lastFrame === null ? 0 : t - lastFrame;
    lastFrame = t;
    for (const s of [...seats]) {
      for (const anim of s.animations.slice()) {
        if (anim.done) continue;
        anim.elapsed += delta;
        const p = Math.min(1, anim.elapsed / anim.duration);
        anim.onUpdate(p);
        if (p >= 1) { anim.done = true; if (anim.onComplete) anim.onComplete(); }
      }
      s.animations = s.animations.filter(a => !a.done);
    }
    if ([...seats].some(s => s.animations.length)) rafId = raf(tick);
    else lastFrame = null;
  }
  function scheduleCentre(s) {
    schedule(s, "centre", rand(FACE.centreMin, FACE.centreMax), () => startGlance(s));
  }
  function startGlance(s) {
    if (!running || !seats.has(s)) return;
    if (s.blink.active) { s.glance.waitingForBlink = true; return; }
    const g = s.glance;
    g.waitingForBlink = false; g.phase = "shifting";
    g.dir = rng() < .5 ? -1 : 1;
    g.thinking = rng() < FACE.thinkingChance;
    g.tilt = g.thinking ? -1 : (rng() < .5 ? -1 : 1);
    g.holdMs = g.thinking ? rand(FACE.thinkingHoldMin, FACE.thinkingHoldMax)
                           : rand(FACE.quickHoldMin, FACE.quickHoldMax);
    animate(s, FACE.transitionMs, p => { g.amount = easeGlance(p); applyGlance(s); }, () => {
      g.amount = 1; applyGlance(s); g.phase = "holding";
      schedule(s, "hold", g.holdMs, () => returnGlance(s));
    });
  }
  function returnGlance(s) {
    if (!running || !seats.has(s)) return;
    const g = s.glance; g.phase = "returning";
    animate(s, FACE.transitionMs, p => { g.amount = 1 - easeGlance(p); applyGlance(s); }, () => {
      Object.assign(g, { amount: 0, dir: 0, tilt: 0, thinking: false, holdMs: 0, phase: "centre" });
      applyGlance(s);
      const blinkNow = s.blink.deferred || rng() < FACE.returnBlinkChance;
      s.blink.deferred = false;
      scheduleCentre(s);
      if (blinkNow) startBlink(s);
    });
  }
  function scheduleBlink(s) {
    schedule(s, "blink", rand(FACE.blinkMin, FACE.blinkMax), () => {
      if (s.glance.phase !== "centre" || s.blink.active) { s.blink.deferred = true; return; }
      startBlink(s);
    });
  }
  function runBlinkOnce(s, done) {
    animate(s, FACE.blinkMs, p => { s.blink.scaleY = blinkScaleY(p); applyBlink(s); },
      () => { s.blink.scaleY = 1; applyBlink(s); done(); });
  }
  function startBlink(s) {
    cancel(s, "blink");
    s.blink.active = true; s.blink.deferred = false;
    const dbl = rng() < FACE.doubleBlinkChance;
    runBlinkOnce(s, () => {
      if (!running || !seats.has(s)) return;
      if (dbl) animate(s, FACE.doubleBlinkGapMs, () => {}, () => {
        if (running && seats.has(s)) runBlinkOnce(s, () => finishBlink(s));
      });
      else finishBlink(s);
    });
  }
  function finishBlink(s) {
    s.blink.active = false;
    if (!running || !seats.has(s)) return;
    if (s.blink.deferred && s.glance.phase === "centre") { startBlink(s); return; }
    scheduleBlink(s);
    if (s.glance.waitingForBlink) { s.glance.waitingForBlink = false; startGlance(s); }
  }
  function neutral(s) {
    Object.keys(s.timers).forEach(n => cancel(s, n));
    s.animations = [];
    Object.assign(s.glance, { phase: "centre", dir: 0, tilt: 0, amount: 0,
      thinking: false, holdMs: 0, waitingForBlink: false });
    Object.assign(s.blink, { active: false, deferred: false, scaleY: 1 });
    applyGlance(s); applyBlink(s);
  }
  function startSeat(s) { scheduleCentre(s); scheduleBlink(s); }
  function start() {
    if (mq && mq.matches) { seats.forEach(neutral); return; }
    if (running) return;
    running = true; seats.forEach(startSeat);
  }
  function stop() {
    running = false;
    if (rafId !== null && caf) caf(rafId);
    rafId = null; lastFrame = null;
    seats.forEach(neutral);
  }
  function onVisibility() {
    paused = !!(doc && doc.hidden);
    if (paused) {
      const t = now();
      for (const s of seats) for (const timer of Object.values(s.timers))
        if (timer.id !== null) {
          clearT(timer.id); timer.id = null;
          timer.remaining = Math.max(0, timer.deadline - t);
        }
      if (rafId !== null && caf) caf(rafId);
      rafId = null; lastFrame = null;
    } else {
      for (const s of seats) for (const [name, timer] of Object.entries(s.timers))
        if (timer.id === null && running) arm(s, name, timer);
      ensureLoop();
    }
  }
  if (doc && doc.addEventListener) doc.addEventListener("visibilitychange", onVisibility);
  const onMotion = () => { if (mq && mq.matches) stop(); else start(); };
  if (mq && mq.addEventListener) mq.addEventListener("change", onMotion);
  else if (mq && mq.addListener) mq.addListener(onMotion);

  return {
    // svg: element from avatarSVG() markup. Returns detach().
    attach(svg) {
      const q = sel => svg.querySelector ? svg.querySelector(sel) : null;
      const s = {
        els: { glance: q(".dv-glance"), blink: q(".dv-blink"),
          eyelidsL: q(".dv-eyelids-l"), eyelidsR: q(".dv-eyelids-r"),
          mouthL: q(".dv-mouth-l"), mouthR: q(".dv-mouth-r") },
        glance: { phase: "centre", dir: 0, tilt: 0, amount: 0,
          thinking: false, holdMs: 0, waitingForBlink: false },
        blink: { active: false, deferred: false, scaleY: 1 },
        timers: {}, animations: [],
      };
      seats.add(s);
      neutral(s);
      if (running && !(mq && mq.matches)) startSeat(s);
      else if (!running) start();
      return () => { neutral(s); seats.delete(s); };
    },
    start, stop,
    get size() { return seats.size; },
    _seats: seats, // test introspection
  };
}

return { createAvatarAnimator };
})();
const AVPick = (() => {
const { cleanAvatar, withAge, withGender, avatarSVG, encodeAvatar, parseAvatarCode, hairOptions, SKIN_TONES, HAIR_COLORS, FAVORITES, HAIR_LABELS, BEARD_ORDER, BEARD_LABELS } = AVCore;
// Avatar picker — Stage 8. Edit screens only; load avatar-picker.css.
// Tabs + locks, true-random (current pick included), Export/Import clipboard.
// No PNG export in games. Import overwrites locks (locks guard randomizer only).

const CATEGORIES = [
  { key: "skin", label: "Skin", color: true },
  { key: "hair", label: "Hair", color: false },
  { key: "hairColor", label: "Hair color", color: true },
  { key: "beard", label: "Beard", color: false },
  { key: "favorite", label: "Favorite color", color: true },
];
const pick = (pool, rng) => pool[Math.floor(rng() * pool.length)];
// Pure randomizer (testable): rerolls unlocked categories from ALL valid
// options including the current pick; Favorite only among untaken.
// Age/Gender/name untouched. Returns null when everything visible is locked.
function randomizePlayer(player, locks = {}, takenFavorites = [], rng = Math.random) {
  let p = cleanAvatar(player, takenFavorites);
  // Unchosen draft: adult/male defaults, favorite stays "none" unless the
  // Favorite category is rerolled below (then it gets an untaken Favorite).
  if (p.age === "none") p = { ...p, age: "adult", style: "male" };
  const taken = new Set([...(takenFavorites || [])].filter(f => FAVORITES[f]));
  const beardAvail = p.age === "adult" && p.style === "male";
  const visible = CATEGORIES.filter(c => c.key !== "beard" || beardAvail);
  if (visible.every(c => locks[c.key])) return null;
  const next = { ...p };
  if (!locks.skin) next.tone = pick([0,1,2,3,4,5], rng);
  if (!locks.hair) next.hair = pick(hairOptions(p.age, p.style), rng);
  if (!locks.hairColor) next.hairColor = pick(Object.keys(HAIR_COLORS), rng);
  if (!locks.beard && beardAvail) next.beard = pick(BEARD_ORDER, rng);
  if (!locks.favorite) {
    const pool = Object.keys(FAVORITES).filter(f => !taken.has(f));
    if (pool.length) next.favorite = pick(pool, rng);
  }
  return cleanAvatar(next, takenFavorites);
}
// Pure import (testable): strict; bad code changes nothing. A taken Favorite
// imports everything else and keeps the current Favorite -- or, when the
// current player has none yet, falls back to the first untaken Favorite.
function applyImport(player, code, takenFavorites = []) {
  const parsed = parseAvatarCode(code, takenFavorites);
  if (!parsed.ok) return { ok: false, error: parsed.error, player: cleanAvatar(player, takenFavorites) };
  const current = cleanAvatar(player, takenFavorites);
  const next = { ...parsed.player };
  if (parsed.favoriteTaken)
    next.favorite = current.favorite !== "none" ? current.favorite
      : (Object.keys(FAVORITES).find(f =>
          ![...(takenFavorites || [])].filter(x => FAVORITES[x]).includes(f)) || "none");
  return { ok: true, favoriteTaken: parsed.favoriteTaken,
    player: cleanAvatar(next, takenFavorites) };
}

const LOCK_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true">' +
  '<path class="dv-shackle-open" d="M8 11V7a4 4 0 0 1 7.8-1.2"/>' +
  '<path class="dv-shackle-closed" d="M8 11V7a4 4 0 0 1 8 0v4"/>' +
  '<rect x="5" y="11" width="14" height="9" rx="2" fill="currentColor" stroke="none"/></svg>';
const cap = s => s[0].toUpperCase() + s.slice(1);

// createAvatarPicker(container, {player, takenFavorites, onChange, onPreview})
// Host owns/saves state: onChange(player) fires after every change.
// onPreview(svgEl, player) lets the host attach the animation scheduler.
function createAvatarPicker(container, opts = {}) {
  const taken = () => opts.takenFavorites || [];
  // Editing an unchosen seat: adult/male draft defaults, but favorite stays
  // "none" (black indicator) until the user picks/rerolls/imports one --
  // opening the picker never silently takes a Favorite.
  const asDraft = p => p.age === "none" ? { ...p, age: "adult", style: "male", favorite: "none" } : p;
  let player = asDraft(cleanAvatar(opts.player || { age: "adult", style: "male", favorite: "none" }, taken()));
  const locks = { skin: false, hair: false, hairColor: false, beard: false, favorite: false };
  let activeTab = "skin";
  container.innerHTML = "";
  container.classList.add("dv-picker");
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  // Name
  const nameLabel = el("label", "dv-field-label", "Name (up to 12 characters)");
  const nameInput = el("input", "dv-name");
  nameInput.type = "text"; nameInput.maxLength = 12;
  nameInput.placeholder = "Player name"; nameInput.autocomplete = "off";
  nameInput.value = player.name;
  nameLabel.appendChild(nameInput); container.appendChild(nameLabel);
  // Preview
  const stage = el("div", "dv-preview-stage"); container.appendChild(stage);
  // Age / Gender
  const ageStyle = el("div", "dv-age-style"); container.appendChild(ageStyle);
  const segmented = (label, values, get, set) => {
    const wrap = el("div");
    wrap.appendChild(el("span", "dv-group-label", label));
    const group = el("div", "dv-segmented"); group.setAttribute("role", "group");
    group.setAttribute("aria-label", label);
    const btns = values.map(v => {
      const b = el("button", "", cap(v)); b.type = "button"; b.dataset.value = v;
      b.addEventListener("click", () => set(v));
      group.appendChild(b); return b;
    });
    wrap.appendChild(group); ageStyle.appendChild(wrap);
    return () => btns.forEach(b =>
      b.setAttribute("aria-pressed", b.dataset.value === get() ? "true" : "false"));
  };
  const syncAge = segmented("Age", ["child", "adult"], () => player.age, v => {
    player = withAge(player, v, taken()); render(); emit();
  });
  const syncGender = segmented("Gender", ["male", "female"], () => player.style, v => {
    player = withGender(player, v, taken()); render(); emit();
  });
  // Tabs + panel
  const tabBar = el("div", "dv-tab-bar"); tabBar.setAttribute("role", "tablist");
  tabBar.setAttribute("aria-label", "Avatar part categories");
  container.appendChild(tabBar);
  const panel = el("div", "dv-part-panel"); panel.setAttribute("role", "tabpanel");
  container.appendChild(panel);
  const visibleCats = () => CATEGORIES.filter(c =>
    c.key !== "beard" || (player.age === "adult" && player.style === "male"));
  function renderTabs() {
    if (!visibleCats().some(c => c.key === activeTab)) activeTab = "hair";
    tabBar.innerHTML = "";
    for (const cat of visibleCats()) {
      const tab = el("div", "dv-part-tab" + (cat.key === activeTab ? " selected" : ""));
      const sel = el("button", "dv-tab-select", cat.label); sel.type = "button";
      sel.setAttribute("role", "tab");
      sel.setAttribute("aria-selected", cat.key === activeTab ? "true" : "false");
      sel.addEventListener("click", () => { activeTab = cat.key; renderTabs(); renderPanel(); });
      sel.addEventListener("keydown", e => {
        const keys = visibleCats().map(c => c.key);
        const i = keys.indexOf(activeTab); let next = null;
        if (e.key === "ArrowRight") next = keys[(i + 1) % keys.length];
        else if (e.key === "ArrowLeft") next = keys[(i - 1 + keys.length) % keys.length];
        else if (e.key === "Home") next = keys[0];
        else if (e.key === "End") next = keys[keys.length - 1];
        if (next) { e.preventDefault(); activeTab = next; renderTabs(); renderPanel();
          tabBar.querySelector(".selected .dv-tab-select")?.focus(); }
      });
      const lock = el("button", "dv-tab-lock"); lock.type = "button";
      lock.innerHTML = LOCK_SVG;
      lock.setAttribute("aria-pressed", locks[cat.key] ? "true" : "false");
      lock.setAttribute("aria-label",
        `${locks[cat.key] ? "Unlock" : "Lock"} ${cat.label} for randomize`);
      lock.title = lock.getAttribute("aria-label");
      lock.addEventListener("click", () => {
        locks[cat.key] = !locks[cat.key]; renderTabs(); renderActions();
      });
      tab.append(sel, lock); tabBar.appendChild(tab);
    }
  }
  function optionBtn({ label, ariaLabel, selected, swatch, disabled, taken: isTaken, onClick }) {
    const b = el("button", "dv-opt" + (swatch ? " dv-color-opt" : "") + (isTaken ? " taken" : ""));
    b.type = "button";
    b.setAttribute("aria-pressed", selected ? "true" : "false");
    b.setAttribute("aria-label", ariaLabel);
    if (disabled) b.disabled = true;
    if (swatch) { b.style.background = swatch; b.title = ariaLabel; }
    else b.appendChild(el("span", "dv-opt-label", label));
    b.addEventListener("click", () => { onClick(); render(); emit(); });
    return b;
  }
  function renderPanel() {
    panel.innerHTML = "";
    const cat = CATEGORIES.find(c => c.key === activeTab);
    const wrap = el("div", "dv-options" + (cat.color ? " dv-color-options" : ""));
    wrap.setAttribute("role", "group"); wrap.setAttribute("aria-label", cat.label + " options");
    const takenSet = new Set(taken().filter(f => FAVORITES[f]));
    if (activeTab === "skin")
      SKIN_TONES.forEach((color, tone) => wrap.appendChild(optionBtn({
        ariaLabel: `Skin: Tone ${tone}`, selected: player.tone === tone, swatch: color,
        onClick: () => player = { ...player, tone } })));
    else if (activeTab === "hair")
      hairOptions(player.age, player.style).forEach(hair => wrap.appendChild(optionBtn({
        label: HAIR_LABELS[hair], ariaLabel: `Hair: ${HAIR_LABELS[hair]}`,
        selected: player.hair === hair, onClick: () => player = { ...player, hair } })));
    else if (activeTab === "hairColor")
      Object.entries(HAIR_COLORS).forEach(([value, color]) => wrap.appendChild(optionBtn({
        ariaLabel: `Hair color: ${cap(value)}`, selected: player.hairColor === value,
        swatch: color, onClick: () => player = { ...player, hairColor: value } })));
    else if (activeTab === "beard")
      BEARD_ORDER.forEach(beard => wrap.appendChild(optionBtn({
        label: BEARD_LABELS[beard], ariaLabel: `Beard: ${BEARD_LABELS[beard]}`,
        selected: player.beard === beard, onClick: () => player = { ...player, beard } })));
    else if (activeTab === "favorite") {
      if (player.favorite === "none") {
        const note = el("p", "dv-none-note",
          "No Favorite color chosen yet — shown black, and no Favorite is taken. Pick one to claim it.");
        panel.appendChild(note);
      }
      Object.entries(FAVORITES).forEach(([value, color]) => {
        const isTaken = takenSet.has(value);
        wrap.appendChild(optionBtn({
          ariaLabel: `Favorite color: ${cap(value)}${isTaken ? " (taken)" : ""}`,
          selected: player.favorite === value, swatch: color,
          disabled: isTaken, taken: isTaken,
          onClick: () => player = { ...player, favorite: value } }));
      });
    }
    panel.appendChild(wrap);
  }
  // Actions: Randomize / Export / Import (no PNG in games)
  const actions = el("div", "dv-actions"); container.appendChild(actions);
  const status = el("p", "dv-action-status"); status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite"); status.hidden = true; container.appendChild(status);
  const codeBox = el("div", "dv-code-box"); codeBox.hidden = true;
  codeBox.appendChild(el("label", "", "Avatar code"));
  const codeInput = el("input", "dv-code"); codeInput.type = "text";
  codeInput.readOnly = true; codeInput.autocomplete = "off"; codeInput.spellcheck = false;
  codeInput.addEventListener("click", () => codeInput.select());
  codeBox.appendChild(codeInput); container.appendChild(codeBox);
  const pasteBox = el("div", "dv-paste-box"); pasteBox.hidden = true;
  pasteBox.appendChild(el("label", "", "Paste avatar code"));
  const pasteInput = el("textarea", "dv-paste"); pasteInput.rows = 2;
  pasteInput.placeholder = "DV1|…"; pasteInput.autocomplete = "off";
  pasteInput.spellcheck = false; pasteBox.appendChild(pasteInput);
  const pasteActions = el("div", "dv-paste-actions");
  const pasteBtn = el("button", "dv-primary", "Import this code"); pasteBtn.type = "button";
  const pasteCancel = el("button", "", "Cancel"); pasteCancel.type = "button";
  pasteActions.append(pasteBtn, pasteCancel); pasteBox.appendChild(pasteActions);
  container.appendChild(pasteBox);
  const setStatus = (msg, kind) => {
    status.textContent = msg;
    status.className = "dv-action-status" + (kind ? " " + kind : "");
    status.hidden = false;
  };
  function doImport(code) {
    const hadFavorite = player.favorite !== "none";
    const res = applyImport(player, code, taken());
    if (!res.ok) {
      setStatus("Import failed — " + res.error + ". Nothing changed.", "error");
      return false;
    }
    player = res.player; // locks untouched: Import overwrites locked values
    nameInput.value = player.name;
    pasteBox.hidden = true; pasteInput.value = "";
    render(); emit();
    let msg = player.name ? `Imported ${player.name}.` : "Imported avatar.";
    if (res.favoriteTaken)
      msg += " That Favorite color is taken by another player, so " +
        (player.favorite === "none" ? "no Favorite color was assigned."
          : hadFavorite ? "your current Favorite color was kept."
          : "an untaken Favorite color was used instead.");
    setStatus(msg, "success");
    return true;
  }
  pasteBtn.addEventListener("click", () => doImport(pasteInput.value));
  pasteCancel.addEventListener("click", () => pasteBox.hidden = true);
  function renderActions() {
    actions.innerHTML = "";
    const unlocked = visibleCats().filter(c => !locks[c.key]);
    const rand = el("button", "dv-action-btn dv-primary"); rand.type = "button";
    rand.innerHTML = "<span>🎲 Randomize</span>";
    const note = el("small", "", unlocked.length
      ? `Rerolls ${unlocked.length} unlocked ${unlocked.length === 1 ? "category" : "categories"}`
      : "All locked — nothing to reroll");
    rand.appendChild(note);
    rand.setAttribute("aria-label", unlocked.length
      ? "Randomize unlocked avatar categories: " + unlocked.map(c => c.label).join(", ")
      : "Randomize: all categories are locked, nothing will change");
    rand.addEventListener("click", () => {
      const next = randomizePlayer(player, locks, taken());
      if (!next) return;
      player = next; render(); emit();
    });
    const exp = el("button", "dv-action-btn"); exp.type = "button";
    exp.innerHTML = "Export"; exp.appendChild(el("small", "", "Copy avatar code"));
    exp.setAttribute("aria-label", "Export: copy avatar code to clipboard");
    exp.addEventListener("click", async () => {
      if (player.favorite === "none") {
        setStatus("Pick a Favorite color first — an avatar with none chosen has no code yet.", "error");
        return;
      }
      const code = encodeAvatar(player);
      codeInput.value = code; codeBox.hidden = false;
      try {
        await navigator.clipboard.writeText(code);
        setStatus("Avatar code copied to clipboard.", "success");
      } catch {
        codeInput.focus(); codeInput.select();
        let ok = false;
        try { ok = document.execCommand("copy"); } catch { /* manual */ }
        setStatus(ok ? "Avatar code copied to clipboard."
          : "Couldn't copy automatically — select and copy the code below.",
          ok ? "success" : "error");
      }
    });
    const imp = el("button", "dv-action-btn"); imp.type = "button";
    imp.innerHTML = "Import"; imp.appendChild(el("small", "", "Read code from clipboard"));
    imp.setAttribute("aria-label", "Import: read avatar code from clipboard");
    imp.addEventListener("click", async () => {
      const showPaste = prefill => {
        pasteBox.hidden = false;
        if (typeof prefill === "string") pasteInput.value = prefill;
        pasteInput.focus();
      };
      if (!navigator.clipboard?.readText) {
        setStatus("Couldn't read the clipboard here — paste the code below instead.", "error");
        showPaste(); return;
      }
      try {
        const text = await navigator.clipboard.readText();
        if (!text?.trim()) {
          setStatus("The clipboard is empty — paste a code below instead.", "error");
          showPaste(); return;
        }
        if (!doImport(text)) showPaste(text.trim());
      } catch {
        setStatus("Couldn't read the clipboard — paste the code below instead.", "error");
        showPaste();
      }
    });
    actions.append(rand, exp, imp);
  }
  nameInput.addEventListener("input", () => {
    player = { ...player, name: nameInput.value.trim() };
    if (codeBox.hidden === false &&
        (player.favorite === "none" || codeInput.value !== encodeAvatar(player)))
      codeBox.hidden = true;
    emit();
  });
  function render() {
    syncAge(); syncGender(); renderTabs(); renderPanel(); renderActions();
    stage.innerHTML = avatarSVG(player, { takenFavorites: taken() });
    if (opts.onPreview) opts.onPreview(stage.querySelector("svg"), { ...player });
  }
  function emit() { if (opts.onChange) opts.onChange({ ...player }); }
  render();
  return {
    getPlayer: () => ({ ...player }),
    setPlayer(next) {
      player = asDraft(cleanAvatar(next, taken()));
      nameInput.value = player.name; render();
    },
    getLocks: () => ({ ...locks }),
    destroy() { container.innerHTML = ""; container.classList.remove("dv-picker"); },
  };
}

return { createAvatarPicker };
})();

const PLAIN_FACE = '\u{1F464}'; // the plain 👤, still the face of a seat with no avatar (and the fallback for old saves)
// A saved avatar made valid. Old emoji-era saves (they have a `look`) open as unchosen: the blue person with the black tile (no migration, as briefed).
const cleanAvatar = (a, taken = []) => AVCore.cleanAvatar(a && typeof a === 'object' && !('look' in a) ? a : {}, taken);
const DEFAULT_AVATAR = cleanAvatar({}); // not chosen yet
const avatarChosen = (a) => a.age !== 'none' && a.style !== 'none';
// One shared blink/glance scheduler for every large avatar on screen (built when first needed).
let avAnimator = null;
const avatarAnimator = () => avAnimator || (avAnimator = AVAnim.createAvatarAnimator());
// An avatar as a small picture: the static head tile for avatar objects, plain text for the AI emoji faces and older saves.
function faceNode(avatar, size, cls) {
  const n = el('span', cls || null);
  if (avatar && typeof avatar === 'object') { n.classList.add('avtile'); n.style.width = n.style.height = `${size}px`; n.innerHTML = AVCore.avatarTinySVG(cleanAvatar(avatar), { size, label: null }); }
  else n.textContent = avatar || PLAIN_FACE;
  return n;
}
// The Favorites the other playing players have (an unchosen player holds none): taken in the picker, never landed on by Randomize.
const takenFavs = (settings, exceptId) => listPlayers(settings).filter((p) => p.playing && p.id !== exceptId).map((p) => p.avatar.favorite).filter((f) => f !== 'none');
// Pickers on screen, torn down (animation detached) whenever their screen redraws or closes.
const avTeardown = [];
const destroyAvatarBlocks = () => { while (avTeardown.length) avTeardown.pop()(); };
// A player's colour is their avatar's Favorite once they have picked one.
const applyAvatar = (target, a) => { target.avatar = cleanAvatar(a); if (target.avatar.favorite !== 'none') target.color = target.avatar.favorite; };

// Player colors: eight that read well on the dark board. The first one is the default.
const COLORS = [
  { key: 'blue', hex: '#3b82f6', label: 'Blue' },
  { key: 'green', hex: '#22a55b', label: 'Green' },
  { key: 'red', hex: '#e5484d', label: 'Red' },
  { key: 'amber', hex: '#f59e0b', label: 'Amber' },
  { key: 'purple', hex: '#a855f7', label: 'Purple' },
  { key: 'cyan', hex: '#06b6d4', label: 'Cyan' },
  { key: 'pink', hex: '#ec4899', label: 'Pink' },
  { key: 'white', hex: '#e5e7eb', label: 'White' },
];
const cleanColor = (k) => (COLORS.some((c) => c.key === k) ? k : COLORS[0].key);

// Colors for `count` seats: seat 0 gets the player's choice, the others take the remaining colors in palette order.
function seatColors(count, mineKey) {
  const mine = COLORS.find((c) => c.key === cleanColor(mineKey));
  const rest = COLORS.filter((c) => c !== mine);
  return Array.from({ length: count }, (_, i) => (i === 0 ? mine.hex : rest[i - 1].hex));
}

// Keep a typed name valid: trimmed, single spaces, at most 12 characters, empty means "You".
function cleanName(raw) {
  const n = String(raw == null ? '' : raw).replace(/\s+/g, ' ').trim().slice(0, 12).trim();
  return n || 'You';
}

// A seat is "me" (shown as "Your turn", "You win") only when exactly one human plays. Older saves have no flag, so the
// name "You" still counts.
const isMe = (seat) => !!seat && (seat.me === true || (seat.me === undefined && seat.name === 'You'));

// The roster id of a bot seat. Older saves have no botId, so the old name is matched to the roster.
const OLD_NAMES = { Pip: 'pip', Dottie: 'dottie', Rook: 'chance', Mabel: 'nat', Juno: 'alea', Fitch: 'snake' };
function botIdOf(seat) {
  if (!seat || !seat.isBot) return null;
  if (seat.botId && AI_ROSTER[seat.botId]) return seat.botId;
  const byName = Object.values(AI_ROSTER).find((b) => b.name === seat.name);
  return byName ? byName.id : OLD_NAMES[seat.name] || null;
}

// Can this phone draw the emoji as one glyph? (older phones draw a 2020 emoji as two). Cached; true if we cannot tell.
const drawable = {};
function canDraw(emoji) {
  if (emoji in drawable) return drawable[emoji];
  let ok = true;
  try {
    const parts = Array.from(emoji).filter((c) => c !== '‍');
    if (parts.length > 1 && emoji.includes('‍') && typeof document !== 'undefined') {
      const ctx = document.createElement('canvas').getContext('2d');
      ctx.font = '40px sans-serif';
      const whole = ctx.measureText(emoji).width;
      const split = parts.reduce((a, c) => a + ctx.measureText(c).width, 0);
      ok = whole < split * 0.9;
    }
  } catch { ok = true; }
  drawable[emoji] = ok;
  return ok;
}

// The face a seat shows right now. `mood` only matters for the bots that change face.
function faceFor(seat, mood) {
  const id = botIdOf(seat);
  if (id) {
    const bot = AI_ROSTER[id];
    const m = mood && bot.moods[mood];
    if (m && m.emoji) return m.fallback && !canDraw(m.emoji) ? m.fallback : m.emoji;
    return bot.defaultEmoji;
  }
  if (seat && seat.isBot) return '\u{1F916}';
  return (seat && seat.avatar) || PLAIN_FACE;
}

// The status text that replaces a view's normal turn line while a bot is thinking (talk now shows in a speech bubble).
function statusOverride(view, cur, over) {
  if (!over && cur && cur.isBot) {
    const t = view.thinking;
    if (t) return t.startsWith(cur.name) ? t : `${cur.name}: ${t}`;
    return `${cur.name} is thinking\u2026`;
  }
  return null;
}

// ==== from shared module shell/roster.js (commit 5f5e525) ====
// The stored players of Pass & Play (pure functions, no DOM). Player "you" is the Settings profile (name, avatar, colour; the checkbox is `youPlay`); up to eight
// more are kept in `settings.roster` between games and sessions, each with a stable `id`. `settings.order` is the seating order of all of them (the ids, and
// 'you'): the first player in it starts. A checked player takes part in the game.

const MAX_ROSTER = 8; // besides you: nine players in all
const MIN_PLAYERS = 2; // a Pass & Play game needs at least two people
const YOU = 'you';

// A typed name: single spaces, at most 12 characters; empty means "not named" (shown as "Player N").
const cleanRosterName = (raw) => String(raw == null ? '' : raw).replace(/\s+/g, ' ').trim().slice(0, 12).trim();

// The first colour key that is not in `used`.
function firstFreeColor(used) {
  const free = COLORS.find((c) => !used.includes(c.key));
  return (free || COLORS[0]).key;
}

// A new id for a stored player: p1, p2, ... never one that is already used.
function nextId(roster) {
  const used = roster.map((p) => String(p.id));
  let k = 1;
  while (used.includes(`p${k}`)) k++;
  return `p${k}`;
}

// Make a saved roster valid. Nothing saved (undefined) gives the one starting slot (player two); an empty list is a real choice (everybody was deleted).
function cleanRoster(roster, myColor) {
  if (!Array.isArray(roster)) return [{ id: 'p1', name: '', avatar: { ...DEFAULT_AVATAR }, color: firstFreeColor([cleanColor(myColor)]), playing: true }];
  const out = [];
  roster.slice(0, MAX_ROSTER).forEach((p) => {
    const id = p && typeof p.id === 'string' && /^p\d+$/.test(p.id) && !out.some((q) => q.id === p.id) ? p.id : nextId(out);
    out.push({
      id,
      name: cleanRosterName(p && p.name),
      avatar: cleanAvatar(p && p.avatar),
      color: cleanAvatar(p && p.avatar).favorite !== 'none' ? cleanAvatar(p && p.avatar).favorite : cleanColor(p && p.color),
      playing: !!(p && p.playing),
    });
  });
  return out;
}

// The seating order: the ids of everybody, 'you' included, each once. Anything missing is added at the end, anything unknown is dropped.
function cleanOrder(order, roster) {
  const valid = [YOU].concat(roster.map((p) => p.id));
  const out = [];
  (Array.isArray(order) ? order : []).forEach((id) => { if (valid.includes(id) && !out.includes(id)) out.push(id); });
  valid.forEach((id) => { if (!out.includes(id)) out.push(id); });
  return out;
}

// Everybody in seating order. `index` is -1 for you and the position in `settings.roster` for the others. `n` is the number in "Player N": it belongs to the
// stored player (2 for the first stored player) and does not change when the order does.
function listPlayers(settings) {
  const byId = {};
  byId[YOU] = { id: YOU, index: -1, n: 1, name: settings.name, avatar: settings.avatar, color: settings.color, playing: settings.youPlay !== false, you: true };
  settings.roster.forEach((p, i) => { byId[p.id] = { id: p.id, index: i, n: i + 2, name: p.name, avatar: p.avatar, color: p.color, playing: p.playing, you: false }; });
  return cleanOrder(settings.order, settings.roster).map((id) => byId[id]);
}

const displayName = (p) => (p.you ? p.name : p.name || `Player ${p.n}`);
const playingCount = (settings) => listPlayers(settings).filter((p) => p.playing).length;

// The colour keys that other players who are playing already have (so a player cannot take them).
function takenColors(settings, exceptId) {
  return listPlayers(settings).filter((p) => p.playing && p.id !== exceptId).map((p) => p.color);
}

// A game takes at most `max` players: uncheck from the bottom of the list until it fits.
function enforceMax(settings, max) {
  let changed = false;
  const list = listPlayers(settings);
  for (let k = list.length - 1; k >= 0 && playingCount(settings) > max; k--) {
    const p = list[k];
    if (!p.playing) continue;
    if (p.you) settings.youPlay = false; else settings.roster[p.index].playing = false;
    changed = true;
  }
  return changed;
}

// Colours only have to differ among the players who are playing. A player with a picked Favorite always keeps it as their colour; a player whose colour
// clashes (one without a Favorite) gets the first free one.
function fixColorClashes(settings) {
  let changed = false;
  const used = [];
  const set = (p, key) => { if (p.you) settings.color = key; else settings.roster[p.index].color = key; changed = true; };
  const players = listPlayers(settings).filter((p) => p.playing);
  players.filter((p) => p.avatar.favorite !== 'none').forEach((p) => { if (p.color !== p.avatar.favorite) set(p, p.avatar.favorite); used.push(p.avatar.favorite); });
  players.filter((p) => p.avatar.favorite === 'none').forEach((p) => {
    if (used.includes(p.color)) {
      const key = firstFreeColor(used.concat(players.map((q) => q.color)));
      set(p, key);
      used.push(key);
    } else used.push(p.color);
  });
  return changed;
}

// Put the player `id` where it is dropped: just before `beforeId`, or at the end when `beforeId` is null.
function moveBefore(settings, id, beforeId) {
  const order = cleanOrder(settings.order, settings.roster).filter((x) => x !== id);
  const at = beforeId === null || !order.includes(beforeId) ? order.length : order.indexOf(beforeId);
  order.splice(at, 0, id);
  settings.order = order;
}

// Turn the seating so that `id` is first (everybody keeps their place in the circle).
function rotateToFirst(settings, id) {
  const order = cleanOrder(settings.order, settings.roster);
  const at = order.indexOf(id);
  if (at > 0) settings.order = order.slice(at).concat(order.slice(0, at));
}

// The seats of a Pass & Play game: the players who are playing, in seating order (the first one starts). An unnamed player is "Player N".
function seatsFor(settings) {
  return listPlayers(settings).filter((p) => p.playing).map((p) => ({
    name: displayName(p),
    isBot: false,
    avatar: p.avatar,
    me: false, // "Your turn" is only for a single human
    color: COLORS.find((c) => c.key === p.color).hex,
  }));
}

// "Roll for first player": every player in `ids` gets a die (`roll()` gives 1 to 6); the highest wins, a tie is rolled again between the tied players.
// Returns the rounds, each an array of { id, value } for the players still in, and the winner. `roll` is a function so a test can supply the dice.
function rollForFirst(ids, roll) {
  const rounds = [];
  let left = ids.slice();
  for (let guard = 0; guard < 50 && left.length > 1; guard++) {
    const r = left.map((id) => ({ id, value: roll() }));
    rounds.push(r);
    const best = Math.max(...r.map((x) => x.value));
    left = r.filter((x) => x.value === best).map((x) => x.id);
  }
  return { rounds, winner: left[0] };
}

// ==== from shared module ai/brain.js (commit 5f5e525) ====
// Bot brain. Receives ONLY an observation (never the session or the real RNG).
// Each candidate plan is valued by simulating the rest of the turn with the game's own
// apply() and a simple rollout policy; the game supplies the plans and the rollout.

const PRESETS = {
  cautious: { label: 'Cautious', sims: 300, noise: 0.6, risk: -1 },
  balanced: { label: 'Balanced', sims: 600, noise: 1.0, risk: 0 },
  bold: { label: 'Bold', sims: 600, noise: 0.6, risk: 1.2 },
};

// Returns { actions: [...], margin } where actions are dispatched in order (e.g. SET_ASIDE then ROLL).
// margin = adjusted value gap between the best and second-best plan (small = close call).
function decide(game, obs, seat, presetKey, seed) {
  if (game.choose) return game.choose(obs, seat, presetKey, seed); // a game that decides by its own odds (Liar's Dice) skips the simulation search
  const plans = game.candidatePlans ? game.candidatePlans(obs, seat) : game.legalActions(obs, seat).map((a) => [a]);
  if (plans.length === 1) return { actions: plans[0], margin: null };

  const shortcut = game.shortcut ? game.shortcut(obs, seat) : null;
  if (shortcut) return { actions: [shortcut], margin: Infinity };

  const p = PRESETS[presetKey] || PRESETS.balanced;
  const hints = game.botHints || {};
  const sc = hints.riskScale || 1;
  const nsc = hints.noiseScale === undefined ? sc : hints.noiseScale; // per-game scale for the random noise
  const rng = createRng(seed);
  const turnsAtStart = obs.seats[seat].turns;
  const sims = plans.length > 2 ? (hints.simsPerPlan ? hints.simsPerPlan(p.sims) : Math.max(80, Math.floor(p.sims / 4))) : p.sims;
  // Hook name is turnValue (not valueOf: bundled modules inherit Object.prototype.valueOf).
  const turnValue = game.turnValue || ((st, who) => st.seats[who].total);

  // Observable-info nudge: when an opponent is close to the target and ahead, take more risk.
  const me = obs.seats[seat];
  const bestOpp = Math.max(...obs.seats.map((s, i) => (i === seat ? -1 : s.total)), -1);
  let catchUp = 0;
  const turnPts = obs.turn.points || 0;
  if (obs.options.target && bestOpp >= obs.options.target * 0.7 && bestOpp > me.total + turnPts) {
    catchUp = Math.min(3, (bestOpp - me.total - turnPts) / (24 * sc)) * sc;
  }

  const scores = plans.map((plan) => {
    let sum = 0;
    const n = game.isDeterministic && game.isDeterministic(plan) ? 1 : sims;
    for (let i = 0; i < n; i++) {
      let st = obs;
      for (const a of plan) st = game.apply(st, a, rng).state;
      st = game.rollout(st, seat, rng, turnsAtStart);
      sum += turnValue(st, seat);
    }
    const continues = plan[plan.length - 1].type === 'ROLL';
    // Per-plan noise of sd noise*nsc/sqrt(2): the gap between two plans then has sd noise*nsc.
    return sum / n + (continues ? p.risk * sc + catchUp : 0) + rng.gauss() * p.noise * nsc * Math.SQRT1_2;
  });

  let best = 0;
  scores.forEach((v, i) => { if (v > scores[best]) best = i; });
  const second = scores.reduce((m, v, i) => (i !== best && v > m ? v : m), -Infinity);
  return { actions: plans[best], margin: (scores[best] - second) / sc };
}

// Back-compat single-action helper (used by older scratch tests).
function chooseAction(game, obs, seat, presetKey, seed) {
  const d = decide(game, obs, seat, presetKey, seed);
  return { type: d.actions[0].type, margin: d.margin };
}

// Thinking time: longer when the call is close.
function thinkMs(closeness) {
  return Math.round(700 + Math.min(1, closeness) * 800);
}

// ==== from shared module ui/dice.js (commit 5f5e525) ====
// Dice: a real CSS 3D cube (six faces, no library, no canvas). At rest the result face is on top, facing the camera, with a
// small tilt so a sliver of the sides shows. When thrown, the cube drops in, bounces about three times with a shadow, spins down
// and settles exactly on its value. The throw is cosmetic: the roll was decided by the rules before it starts.

// How long a throw lasts, and how long after the dice stop the choices a roll leads to appear (where to place a marker, which
// category to score).
const ROLL_MS = 1000;
const REVEAL_MS = 250;
// Nothing that depends on a roll's result may show until the dice have stopped and this long has passed (the rule in CLAUDE.md).
const SETTLE_MS = ROLL_MS + REVEAL_MS;

// Pip positions on a 3 x 3 grid for each face. Opposite faces add to 7 (1/6, 2/5, 3/4).
const PIPS = {
  1: [5],
  2: [1, 9],
  3: [1, 5, 9],
  4: [1, 3, 7, 9],
  5: [1, 3, 5, 7, 9],
  6: [1, 3, 4, 6, 7, 9],
};

// The rotation that brings face N toward the camera (face 1 is the front, 6 the back, 3 the right, 4 the left, 2 the top, 5 the
// bottom of the un-rotated cube).
const REST = { 1: [0, 0], 2: [-90, 0], 3: [0, -90], 4: [0, 90], 5: [90, 0], 6: [0, 180] };

// How each die of a throw varies, picked by the die's position in the throw and the throw's number, so the dice never move in
// lockstep. No randomness. lat: the sideways start offset in die sizes; spin: how much it rolls (1 = the base 720 degrees);
// wob: degrees the rolling axis is turned from straight across the travel, so a die tumbles a little off the straight line.
const LAT = [-1.0, 0.0, 1.0, -0.6, 0.8, 0.3];
const SPIN = [1, 1.15, 0.9, 1.05, 0.95, 1.1];
const WOB = [-22, 12, 28, -15, 20, -28];

let throwAt = 0; // when the current throw started (set by the shell; a re-render during a throw continues it)
let throwNo = 0;
let throwDir = [0, -1]; // which way the dice travel on the screen (x right, y down); up = thrown from the bottom
let seq = 0; // the position of the next die in this render pass

// `dir` is the travel direction: [0, -1] from the bottom (up), [-0.7, 0.7] from the top right, [1, 0] from the left, [-1, 0] from the right.
function startThrow(at, dir) { throwAt = at; throwNo += 1; if (dir) throwDir = dir; }
const throwAge = () => (typeof performance !== 'undefined' ? performance.now() - throwAt : ROLL_MS); // how long ago the last throw started (ms)
function beginDice() { seq = 0; }

const num = (v, d = 1) => Math.round(v * 10 ** d) / 10 ** d;

// `symbols` (six emoji, one per face number) draws symbol dice instead of pips; an empty entry (null) keeps the pips on that face; `kind` is the body colour (green, yellow, red, crew).
// `images` (six CSS class names, one per face number, each drawing a picture as a background image) and `labels` (six names for the screen reader) draw picture dice, as the Martian Dice.
// `pips` (six numbers, one per cube face) sets how many pips each face shows, for dice such as 1, 1, 2, 2, 3, 3.
function renderDie(value, { tumble = false, danger = true, cls = '', sides = 6, symbols = null, kind = '', pips = null, images = null, labels = null } = {}) {
  if (sides !== 6) throw new Error('Only six-sided dice are built so far');
  const k = seq++;
  const el = document.createElement('div');
  el.className = 'die' + (value == null ? ' blank' : '') + ((symbols && symbols.every(Boolean)) || (images && images.every(Boolean)) ? ' sym' : '') + (kind ? ' k-' + kind : '') + (cls ? ' ' + cls : '');
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', value == null ? 'Die, not rolled' : (labels && labels[value - 1] ? `Die showing ${labels[value - 1]}` : symbols && symbols[value - 1] ? `Die showing ${symbols[value - 1]}` : `Die showing ${pips ? pips[value - 1] : value}`));

  const tilt = document.createElement('div');
  tilt.className = 'tilt';
  const cube = document.createElement('div');
  cube.className = 'cube';
  for (let f = 1; f <= 6; f++) {
    const face = document.createElement('div');
    face.className = `face f${f}`;
    face.setAttribute('aria-hidden', 'true');
    if (images && images[f - 1]) { // a picture face (drawn only once the die has a value, like the symbols)
      face.classList.add('symf');
      const sy = document.createElement('div');
      sy.className = 'symface imgsym' + (value != null ? ' ' + images[f - 1] : '');
      face.appendChild(sy);
      cube.appendChild(face);
      continue;
    }
    if (symbols && symbols[f - 1]) {
      face.classList.add('symf');
      const sy = document.createElement('div');
      sy.className = 'symface' + (symbols[f - 1] && symbols[f - 1].length > 3 ? ' two' : '');
      if (value != null) sy.textContent = symbols[f - 1];
      face.appendChild(sy);
      cube.appendChild(face);
      continue;
    }
    for (let i = 1; i <= 9; i++) {
      const cell = document.createElement('div');
      if (value != null && PIPS[pips ? pips[f - 1] : f].includes(i)) cell.className = 'pip' + (f === 1 && danger ? ' danger' : '');
      face.appendChild(cell);
    }
    cube.appendChild(face);
  }
  const [fx, fy] = REST[value] || REST[1];
  const rest = `translate3d(0, 0, 0) rotateX(${fx}deg) rotateY(${fy}deg) rotateZ(0deg)`;
  cube.style.transform = rest;
  const shadow = document.createElement('div');
  shadow.className = 'shadow';
  tilt.appendChild(cube);
  el.append(shadow, tilt);

  // The throw. Skipped in the fast test mode, for a die that is not thrown, and once the throw is over.
  const age = typeof performance !== 'undefined' ? performance.now() - throwAt : ROLL_MS;
  const fast = typeof document !== 'undefined' && document.body && document.body.classList.contains('fast');
  if (tumble && value != null && !fast && age < ROLL_MS && cube.animate) {
    const n = (k + throwNo) % LAT.length;
    const [tx, ty] = throwDir;
    const w = (WOB[n] * Math.PI) / 180;
    const bx = -ty; // the rolling axis starts perpendicular to the travel and is turned by the wobble
    const by = tx;
    const ax = num(bx * Math.cos(w) - by * Math.sin(w), 3);
    const ay = num(bx * Math.sin(w) + by * Math.cos(w), 3);
    // along: where the die is on its path (die sizes, negative = behind the middle, on the thrower's side); s: how close it is to the
    // camera (the bounces); k: how much of the roll is left. The die lands, bounces toward the camera three times, and settles.
    const steps = [
      { o: 0, a: -3.4, s: 1.0, k: 1.0, e: 'ease-out' },
      { o: 0.18, a: -2.0, s: 1.3, k: 0.85, e: 'ease-in' },
      { o: 0.32, a: -0.95, s: 1.0, k: 0.6, e: 'ease-out' },
      { o: 0.46, a: -0.45, s: 1.2, k: 0.4, e: 'ease-in' },
      { o: 0.6, a: -0.15, s: 1.0, k: 0.22, e: 'ease-out' },
      { o: 0.72, a: -0.05, s: 1.1, k: 0.1, e: 'ease-in' },
      { o: 0.84, a: 0, s: 1.0, k: 0.03, e: 'ease-out' },
      { o: 1, a: 0, s: 1.0, k: 0, e: 'linear' },
    ];
    const at = (p) => {
      const lat = LAT[n] * (p.o >= 0.84 ? 0 : 1 - p.o / 0.84) * 1.2; // the sideways offset fades out as the die settles
      return [tx * p.a - ty * lat, ty * p.a + tx * lat];
    };
    // The roll angle rises toward 0 (it starts negative), so the die rolls forward along its travel and lands on its resting face.
    const frames = steps.map((p) => {
      const [x, y] = at(p);
      return {
        offset: p.o,
        easing: p.e,
        transform: p.o === 1 ? rest : `translate3d(${num(x)}em, ${num(y)}em, ${num((p.s - 1) * 1.2)}em) scale(${p.s}) rotate3d(${ax}, ${ay}, 0, ${num(-720 * SPIN[n] * p.k, 0)}deg) rotateX(${fx}deg) rotateY(${fy}deg)`,
      };
    });
    el.classList.add('throwing');
    const a = cube.animate(frames, { duration: ROLL_MS, fill: 'both' });
    a.currentTime = Math.max(0, age); // a re-render in the middle of a throw carries on from where it was
    // the shadow follows the die along the table and shrinks while the die is close to the camera
    shadow.animate(steps.map((p) => {
      const [x, y] = at(p);
      const up = (p.s - 1) / 0.3;
      return { offset: p.o, transform: `translate(${num(x)}em, ${num(y)}em) scale(${num(1.15 - 0.27 * up)})`, opacity: num(0.45 - 0.3 * up) };
    }), { duration: ROLL_MS, fill: 'both' }).currentTime = Math.max(0, age);
  }
  return el;
}

// Card set in use ('original' or 'a'), read straight from the saved settings because the rules below load before the settings code runs.
const THEME_IDS = ['fae', 'pirate', 'fleet', 'cyber', 'fantasy', 'ship', 'away', 'space']; // Queue #25: more themes join this list as they are built
const THEME_ID = (() => { try { const st = JSON.parse(read(SETTINGS_KEY) || '{}'); return st.cardSet === 'a' && THEME_IDS.includes(st.theme) ? st.theme : 'fae'; } catch { return 'fae'; } })(); // a theme needs card set A
const CARD_SET = (() => { try { return JSON.parse(read(SETTINGS_KEY) || '{}').cardSet === 'a' ? 'a' : 'original'; } catch { return 'original'; } })();
// ==== Age of Fae rules: src/games/fae-data.js + src/games/fae.js, wrapped in one namespace (the src files stay the tested source) ====
const fae = (() => {
// Fae Courts card data (Age of War 1:1 clone, Fae-themed). Pure data + one startup check.
// Symbols: M = Fae Monarch, B = Moonbeam (archery), D = Dragonfly (cavalry).
// A line is an array of symbols that must all be placed, or a number N = Sprite dice summing >= N.
// steal: true = the extra standalone Monarch line applies when the card is taken from another player.
// Source of truth: DESIGN_NOTES.md (verified by Jon).

// Clan set values live in ONE table so they can be edited without touching rules code.
// set = score for a completed (locked) clan, REPLACING its cards' printed points.
const CLANS_ORIGINAL = {
  sunlit:      { name: 'Sunlit Court',      set: 11, cards: 4 },
  frost:       { name: 'Frost Court',       set: 8,  cards: 3 },
  thistle:     { name: 'Thistle Court',     set: 4,  cards: 2 },
  starlight:   { name: 'Starlight Court',   set: 8,  cards: 2 },
  shadowbriar: { name: 'Shadowbriar Court', set: 5,  cards: 2 },
  throne:      { name: 'High Fae Throne',   set: 4,  cards: 1 }, // locks on capture, no bonus over its 4 pts
};

const CARDS_ORIGINAL = [
  { id: 1,  name: 'Dewdrop Glade',     clan: 'sunlit',      pts: 1, steal: true,  lines: [['M'], ['B'], ['D']] },
  { id: 2,  name: 'Amber Spire',       clan: 'sunlit',      pts: 2, steal: true,  lines: [['B'], ['B'], 7] },
  { id: 3,  name: 'Gossamer Meadow',   clan: 'sunlit',      pts: 2, steal: true,  lines: [10] },
  { id: 4,  name: 'Summer Crown Keep', clan: 'sunlit',      pts: 3, steal: true,  lines: [['B'], ['D', 'D'], 5] },
  { id: 5,  name: 'Crystal Hollow',    clan: 'frost',       pts: 3, steal: true,  lines: [['B', 'D'], ['B', 'D'], 3] },
  { id: 6,  name: 'Rimewatch',         clan: 'frost',       pts: 2, steal: true,  lines: [['M'], ['B'], ['D'], 3] },
  { id: 7,  name: 'Icicle Crag',       clan: 'frost',       pts: 1, steal: true,  lines: [['M'], ['B', 'B']] },
  { id: 8,  name: 'Bramble Fort',      clan: 'thistle',     pts: 2, steal: true,  lines: [['M'], 5, 5] },
  { id: 9,  name: 'Nettlewatch',       clan: 'thistle',     pts: 1, steal: true,  lines: [['M', 'M'], ['D']] },
  { id: 10, name: 'Astral Sanctuary',  clan: 'starlight',   pts: 4, steal: true,  lines: [['B', 'B'], ['D', 'D']] },
  { id: 11, name: 'Moonwell Bastion',  clan: 'starlight',   pts: 3, steal: true,  lines: [['M'], ['B', 'D'], 6] },
  { id: 12, name: 'Nightshade Fen',    clan: 'shadowbriar', pts: 2, steal: true,  lines: [['M'], 8] },
  { id: 13, name: 'Mothwing Hold',     clan: 'shadowbriar', pts: 2, steal: true,  lines: [['D', 'D'], 5, 2] },
  { id: 14, name: 'The Eternal Glade', clan: 'throne',      pts: 4, steal: false, lines: [['M', 'M'], ['B'], ['D'], 4] },
];

// ---- Alternate card set "A" (src/games/fae-data-a.js, Planner #19 set E) ----
const CLANS_A = {
  sunlit:      { name: 'Sunlit Court', set: 11, cards: 3 },
  frost:       { name: 'Frost Court', set: 8,  cards: 3 },
  thistle:     { name: 'Thistle Court', set: 10, cards: 3 },
  starlight:   { name: 'Starlight Court', set: 4,  cards: 2 },
  shadowbriar: { name: 'Shadowbriar Court', set: 6,  cards: 2 },
  throne:      { name: 'High Fae Throne', set: 3,  cards: 1 }, // one-card clan: locks on capture, no bonus over its 3 pts
};

const CARDS_A = [
  { id: 1,  name: 'Gossamer Meadow', clan: 'sunlit',      pts: 3, steal: true,  lines: [['B', 'B'], ['B', 'D']] },                 // 37%
  { id: 2,  name: 'Amber Spire', clan: 'sunlit',      pts: 4, steal: true,  lines: [['M'], ['B'], 9] },                        // 24%
  { id: 3,  name: 'Dewdrop Glade', clan: 'sunlit',      pts: 2, steal: true,  lines: [['M', 'M'], 5] },                          // 50%
  { id: 4,  name: 'Snowdrift Spire', clan: 'frost',       pts: 1, steal: true,  lines: [['B', 'B'], ['D'], 3] },                   // 62%
  { id: 5,  name: 'Icicle Crag', clan: 'frost',       pts: 3, steal: true,  lines: [['B', 'D'], ['D', 'D']] },                 // 37%
  { id: 6,  name: 'Rimewatch', clan: 'frost',       pts: 2, steal: true,  lines: [['B'], 9] },                               // 40%
  { id: 7,  name: 'Bramble Fort', clan: 'thistle',     pts: 4, steal: true,  lines: [['D', 'D'], 7] },                          // 24%
  { id: 8,  name: 'Thornwick Keep', clan: 'thistle',     pts: 3, steal: true,  lines: [['M'], ['B', 'D'], 4, 3] },                // 33%, 4 lines
  { id: 9,  name: 'Nettlewatch', clan: 'thistle',     pts: 1, steal: true,  lines: [['M'], ['B', 'B'], 3] },                   // 62%
  { id: 10, name: 'Aurora Reach', clan: 'starlight',   pts: 1, steal: true,  lines: [['M'], ['D', 'D']] },                      // 66%, partial gift
  { id: 11, name: 'Moonwell Bastion', clan: 'starlight',   pts: 2, steal: true,  lines: [['B', 'B'], 5] },                          // 50%
  { id: 12, name: 'Gloomthorn Mire', clan: 'shadowbriar', pts: 4, steal: true,  lines: [['D', 'D'], 6, 3] },                       // 27%
  { id: 13, name: 'Nightshade Fen', clan: 'shadowbriar', pts: 1, steal: true,  lines: [['M'], ['B'], ['D'], 2] },                 // 92%, gift, 4 lines
  { id: 14, name: 'The Eternal Glade', clan: 'throne',      pts: 3, steal: false, lines: [['M', 'M'], ['B', 'D']] },                 // 39%
];

// Which set this page runs on is chosen once at load (Settings > Card set reloads the page), so the rules code below never changes.
const CLANS = CARD_SET === 'a' ? CLANS_A : CLANS_ORIGINAL;
const CARDS = CARD_SET === 'a' ? CARDS_A : CARDS_ORIGINAL;

// Startup sanity check: catches a typo'd clan key or a card-count mismatch before any rules code trusts the data.
// Returns a list of problems (empty = good) instead of throwing, so the UI can decide what to do.
function validateCards(cards = CARDS, clans = CLANS) {
  const problems = [];
  if (cards.length !== 14) problems.push(`expected 14 cards, got ${cards.length}`);
  for (const key of Object.keys(clans)) {
    const n = cards.filter((c) => c.clan === key).length;
    if (n !== clans[key].cards) problems.push(`${key}: ${n} cards, table says ${clans[key].cards}`);
  }
  for (const c of cards) if (!clans[c.clan]) problems.push(`card ${c.id}: unknown clan ${c.clan}`);
  return problems;
}

// Fae Courts: pure rules module (Age of War 1:1 clone). No DOM, no timers, no Math.random.
// Same module contract as pig.js: meta, setup, legalActions, apply -> { state, events }, observe, isOver, result.

const clone = (v) => JSON.parse(JSON.stringify(v));
const DICE = 7;
// Face key = the physical d6 key from DESIGN_NOTES: 1-3 Sprite (value = pips), 4 Moonbeam, 5 Dragonfly, 6 Monarch.
const FACE = { B: 4, D: 5, M: 6 };
const SPRITE_MAX = 3;
const CARD = Object.fromEntries(CARDS.map((c) => [c.id, c]));

// ---- Tactic cards (Planner #26, Stage 1) ----
// Six cards, one of each (Stage 2 completes the set).
const TACTICS = [
  { id: 'wild', name: 'Wild Magic', text: 'Reroll all your free dice.', ready: true },
  { id: 'queen', name: "Queen's Hand", text: 'Reroll 2 free dice.', ready: true },
  { id: 'pixie', name: "Pixie's Luck", text: 'Reroll 1 free die.', ready: true },
  { id: 'sidestep', name: 'Sidestep', text: 'Fill a 2nd line this roll.', ready: true },
  { id: 'rekindle', name: 'Rekindle', text: 'Return one lost die and roll it with the rest.', ready: true },
  { id: 'hollow', name: 'Hollow Guardian', text: 'Plays itself when a steal on you would succeed: the attacker must also fill one extra 1-Sprite line.', ready: true },
];
const TACTIC = Object.fromEntries(TACTICS.map((t) => [t.id, t]));
const TACTIC_POOL = TACTICS.filter((t) => t.ready).map((t) => t.id);
// One of each: a card somebody holds (or has waiting as a choice) is out of the pool.
const TACTIC_UNIQUE = true;

// Draw one card from the pool (cards nobody holds when unique, else any working card). Null = nothing to draw.
function drawTactic(s, rng, index = 0) {
  const held = s.seats.flatMap((x) => [x.tactic, x.choice]);
  const pool = TACTIC_UNIQUE ? TACTIC_POOL.filter((id) => !held.includes(id)) : TACTIC_POOL;
  if (!pool.length) return null;
  return pool[rng ? rng.die(pool.length) - 1 : index % pool.length]; // no rng (tests, view copies): a fixed rotation
}

// A card earned or compensated for. Holding one already: the new one is a choice (KEEP) the owner makes before their next roll.
function earnTactic(s, seat, rng, events, why, kind) {
  const me = s.seats[seat];
  const id = drawTactic(s, rng);
  if (id === null || me.choice !== null) { events.push({ type: 'TACTIC_FAILED', seat, why }); return; }
  if (me.tactic === null) { me.tactic = id; events.push({ type: 'TACTIC_EARNED', seat, tactic: id, why, kind }); } else if (me.tactic === id) events.push({ type: 'TACTIC_EARNED', seat, tactic: id, why, kind, same: true }); // a duplicate changes nothing
  else { me.choice = id; me.choiceWhy = { why, kind }; events.push({ type: 'TACTIC_EARNED', seat, tactic: id, why, kind, choose: true }); } // choiceWhy: why the keep-or-swap sheet is shown
}

// Bonus card test (Queue #32): every die just rolled shows the same kind, and there are at least six of them (seven of seven on a first roll,
// six of six on a later roll). Sprites count as one kind. Returns that kind ('s' for Sprites, or 'M', 'B', 'D' for the symbols, matching the theme words) or null. About 2.4% of attacks.
function allMatchKind(dice) {
  const free = dice.filter((d) => d.state === 'free');
  if (free.length < 6) return null;
  const kind = (d) => (d.value <= SPRITE_MAX ? 's' : d.value === FACE.M ? 'M' : d.value === FACE.B ? 'B' : 'D');
  return free.every((d) => kind(d) === kind(free[0])) ? kind(free[0]) : null;
}

const meta = {
  id: 'fae',
  name: 'Fae Courts',
  players: { min: 2, max: 5 }, // "solo" = you + one AI seat
  soloOK: false,
  houseRules: [],
};

// hunt: the clan a Wild Hunt was declared on this attack; chain: the clan this turn is a Wild Hunt follow-up on (only its cards can be targeted);
// sidestep/side2: Sidestep played (second line allowed after the first is placed); lastLost: the die just sacrificed (Rekindle can return it);
// first: no die has been placed or lost yet (the true first roll); earned: a roll already earned a card this attack; feints: voluntary sacrifices used (one allowed).
const freshTurn = () => ({ phase: 'roll', dice: createPool(DICE, 6), target: null, lines: [], filled: [], first: true, earned: false, feints: 0, sidestep: false, side2: false, lastLost: null, hunt: null, chain: null });

function setup(options, rng) {
  const opts = { ...options };
  const seats = (opts.seats || [{ name: 'You', isBot: false }, { name: 'Bot', isBot: true }]).map((s) => ({
    name: s.name,
    isBot: !!s.isBot,
    preset: s.preset || null,
    captured: [], // card ids, face-up or locked
    locked: [], // clan keys that are complete (face-down, cannot be stolen)
    turns: 0, // finished turns; the bot's rollout stops when this goes up
    tactic: null, // the one face-up tactic card held (id), or null
    choice: null, // a drawn card waiting for the keep-or-swap choice, or null
    choiceWhy: null, // why that card was drawn: { why: 'roll' | 'stolen', kind } (kind = the matching dice kind for 'roll')
  }));
  const state = {
    options: { ...opts, seats: seats.map(({ name, isBot, preset }) => ({ name, isBot, preset })) },
    seats,
    current: 0,
    center: CARDS.map((c) => c.id),
    siege: {}, // Thorn Siege: failed attacks on a centre card so far (card id > count)
    overgrown: [], // cards that revolted (4 failed attacks): set aside, capturable only with an extra Monarch line, no longer centre cards
    turn: freshTurn(),
    over: false,
  };
  state.seats.forEach((x, i) => { x.tactic = drawTactic(state, rng, i); }); // everyone starts with one card
  return state;
}

function observe(state) {
  return state; // No hidden information.
}

function isOver(state) {
  return state.over;
}

// ---- Legal actions ----

// Cards the current seat may go after: everything in the centre, plus opponents' cards whose clan is not locked.
function targets(state, seat) {
  const list = state.center.map((id) => ({ id, from: -1 }));
  state.overgrown.forEach((id) => list.push({ id, from: -2 })); // an Overgrown card: from is -2 (not a seat, not the centre)
  state.seats.forEach((s, i) => {
    if (i === seat) return;
    s.captured.forEach((id) => {
      if (!s.locked.includes(CARD[id].clan)) list.push({ id, from: i });
    });
  });
  // A Wild Hunt follow-up turn may only go after a card of the hunted clan.
  return state.turn.chain ? list.filter((c) => CARD[c.id].clan === state.turn.chain) : list;
}

// Every way to cover a symbol line, e.g. ['B','D'] = one Moonbeam die + one Dragonfly die.
// Keyed by sorted ids so the same dice in a different order count once.
function symbolSets(free, syms) {
  const found = new Map();
  const walk = (k, used) => {
    if (k === syms.length) {
      const ids = used.slice().sort((a, b) => a - b);
      found.set(ids.join(), ids);
      return;
    }
    for (const d of free) if (d.value === FACE[syms[k]] && !used.includes(d.id)) walk(k + 1, [...used, d.id]);
  };
  walk(0, []);
  return [...found.values()];
}

// Sprite sets that reach n. Minimal sets only: dice placed on a line are gone from the reroll pool,
// so adding a die that isn't needed is never better. The view should trim an over-selection.
function spriteSets(sprites, n) {
  const res = [];
  for (let mask = 1; mask < 1 << sprites.length; mask++) {
    const pick = sprites.filter((_, i) => mask & (1 << i));
    const sum = pick.reduce((t, d) => t + d.value, 0);
    if (sum >= n && pick.every((d) => sum - d.value < n)) res.push(pick.map((d) => d.id).sort((a, b) => a - b));
  }
  return res;
}

function placeOptions(turn) {
  const free = turn.dice.filter((d) => d.state === 'free');
  const sprites = free.filter((d) => d.value <= SPRITE_MAX);
  const out = [];
  turn.lines.forEach((ln, i) => {
    if (turn.filled[i]) return;
    const sets = typeof ln === 'number' ? spriteSets(sprites, ln) : symbolSets(free, ln);
    sets.forEach((ids) => out.push({ type: 'PLACE', line: i, ids }));
  });
  return out;
}

// The card in play can no longer be finished: the free dice are fewer than the lines still open need at the very least
// (one die per symbol, or the line's number divided by the biggest Sprite, rounded up).
function cannotFinish(state) {
  const t = state.turn;
  if (!t.target) return false;
  const need = t.lines.reduce((n, ln, i) => n + (t.filled[i] ? 0 : typeof ln === 'number' ? Math.ceil(ln / SPRITE_MAX) : ln.length), 0);
  const free = t.dice.filter((d) => d.state === 'free').length;
  if (free < need) return true;
  // After a roll where nothing fits, the only move is to sacrifice a die; if that would leave too few dice, the card is already lost.
  return t.phase === 'act' && !t.side2 && placeOptions(t).length === 0 && free - 1 < need;
}

// Gale Strike test: can the dice cover EVERY line at once (each die used on one line only)?
function coversAll(lines, dice) {
  const rec = (t) => {
    const i = t.filled.indexOf(false);
    if (i === -1) return true;
    return placeOptions(t).filter((o) => o.line === i).some((o) => {
      const filled = t.filled.slice();
      filled[i] = true;
      return rec({ lines: t.lines, filled, dice: t.dice.map((d) => (o.ids.includes(d.id) ? { ...d, state: 'placed' } : d)) });
    });
  };
  return rec({ lines, filled: lines.map(() => false), dice: dice.map((d) => ({ ...d })) });
}

// Wild Hunt: on the first roll against a CENTRE card, if the roll shows the card's top line (the first line shown) AND a spare Monarch, that Monarch may be
// sacrificed to declare a hunt on the card's clan. Each action names the Monarch to give up (only those whose loss still leaves the top line showing).
function huntActions(state) {
  const t = state.turn;
  if (t.phase !== 'act' || !t.first || t.hunt || t.chain || !t.target || t.target.from !== -1) return [];
  return t.dice.filter((d) => d.state === 'free' && d.value === FACE.M).filter((m) => {
    const rest = t.dice.map((d) => (d.id === m.id ? { ...d, state: 'out' } : d));
    return placeOptions({ dice: rest, lines: [t.lines[0]], filled: [false] }).length > 0;
  }).map((m) => ({ type: 'HUNT', ids: [m.id] }));
}

// Tactic plays for the card in hand: a reroll of some free dice, once a roll is on the table (choosing a card or placing dice).
function tacticActions(state, seat) {
  const me = state.seats[seat];
  const t = state.turn;
  if (!me.tactic) return [];
  const free = t.dice.filter((d) => d.state === 'free');
  // Rekindle: right after a die is lost (before the reroll), return that die to the pool. Hollow Guardian plays itself when a steal is declared on its holder.
  if (me.tactic === 'rekindle') return t.phase === 'roll' && t.lastLost !== null ? [{ type: 'TACTIC', ids: [t.lastLost] }] : [];
  if (t.phase === 'roll') return [];
  if (me.tactic === 'sidestep') return t.phase === 'act' && !t.sidestep && !t.side2 && t.filled.filter((f) => !f).length >= 2 ? [{ type: 'TACTIC' }] : [];
  if (me.tactic === 'wild') return free.length ? [{ type: 'TACTIC' }] : [];
  if (me.tactic === 'pixie') return free.map((d) => ({ type: 'TACTIC', ids: [d.id] }));
  const out = [];
  if (me.tactic === 'queen') free.forEach((a, i) => free.slice(i + 1).forEach((b) => out.push({ type: 'TACTIC', ids: [a.id, b.id] })));
  return out;
}

function legalActions(state, seat) {
  if (state.over || seat !== state.current) return [];
  const t = state.turn;
  const me = state.seats[seat];
  // A drawn card waiting for the owner's keep-or-swap choice comes before anything else.
  if (me.choice !== null) return [{ type: 'KEEP', card: me.tactic }, { type: 'KEEP', card: me.choice }];
  // GIVEUP ends the turn as a bust; it is only offered when the card can no longer be finished, so nobody has to sacrifice every die by hand.
  const giveUp = cannotFinish(state) ? [{ type: 'GIVEUP' }] : [];
  // A last stand (Rekindle held, last die just lost) leaves a roll phase with no free dice: only Rekindle or giving up.
  if (t.phase === 'roll') return [...(t.dice.some((d) => d.state === 'free') ? [{ type: 'ROLL' }] : []), ...tacticActions(state, seat), ...giveUp];
  if (t.phase === 'choose') return [...targets(state, seat).map((c) => ({ type: 'CHOOSE', card: c.id })), ...tacticActions(state, seat)];
  // 'act': fill one line, or sacrifice one free die (forced when nothing fits, allowed by choice otherwise).
  // Misdirection: a voluntary sacrifice (while something still fits) is allowed once per attack; a forced one (nothing fits) is always allowed.
  const places = placeOptions(t);
  const sacrifices = places.length === 0 || t.feints < 1 ? t.dice.filter((d) => d.state === 'free').map((d) => ({ type: 'SACRIFICE', ids: [d.id] })) : [];
  // After Sidestep's first line, the second is optional: rolling on instead is allowed.
  return [...places, ...sacrifices, ...(t.side2 ? [{ type: 'ROLL' }] : []), ...huntActions(state), ...tacticActions(state, seat), ...giveUp];
}

const same = (a, b) => a.type === b.type && a.card === b.card && a.line === b.line && JSON.stringify(a.ids || null) === JSON.stringify(b.ids ? b.ids.slice().sort((x, y) => x - y) : null);

// ---- Applying actions ----

function nextTurn(s, events) {
  events.push({ type: 'TURN_ENDED', seat: s.current });
  s.seats[s.current].turns += 1;
  s.current = (s.current + 1) % s.seats.length; // pass clockwise
  s.turn = freshTurn();
  events.push({ type: 'TURN_STARTED', seat: s.current });
}

function capture(s, events, rng) {
  const me = s.seats[s.current];
  const { card, from } = s.turn.target;
  if (from === -1) s.center = s.center.filter((id) => id !== card);
  else if (from === -2) s.overgrown = s.overgrown.filter((id) => id !== card);
  else s.seats[from].captured = s.seats[from].captured.filter((id) => id !== card);
  me.captured.push(card);
  events.push({ type: 'CAPTURED', seat: s.current, card, from });
  if (from >= 0) earnTactic(s, from, rng, events, 'stolen'); // steal compensation: the victim draws a tactic card
  // Clan complete: lock it. A 1-card clan therefore locks the instant it is captured.
  const clan = CARD[card].clan;
  if (me.captured.filter((id) => CARD[id].clan === clan).length === CLANS[clan].cards) {
    me.locked.push(clan);
    events.push({ type: 'CLAN_LOCKED', seat: s.current, clan });
  }
  if (s.center.length === 0) {
    s.over = true;
    events.push({ type: 'GAME_OVER' });
  } else if (s.turn.hunt && targets({ ...s, turn: { chain: s.turn.hunt } }, s.current).length) {
    // Wild Hunt: the captor takes another turn against a card of the hunted clan (a normal turn: no new hunt, and it must capture to go on).
    const hunted = s.turn.hunt;
    events.push({ type: 'CHAIN', seat: s.current, clan: hunted });
    s.turn = freshTurn();
    s.turn.chain = hunted;
  } else nextTurn(s, events);
}

// Thorn Siege: a failed attack on a CENTRE card turns it one step; at 4 it goes Overgrown. The last centre card going Overgrown ends the game.
function failCentre(s, events) {
  const tg = s.turn.target;
  if (!tg || tg.from !== -1) return false;
  const n = (s.siege[tg.card] || 0) + 1;
  if (n < 4) {
    s.siege[tg.card] = n;
    events.push({ type: 'SIEGE', card: tg.card, n });
    return false;
  }
  delete s.siege[tg.card];
  s.center = s.center.filter((id) => id !== tg.card);
  s.overgrown.push(tg.card);
  events.push({ type: 'OVERGROWN', card: tg.card });
  if (s.center.length === 0) {
    s.over = true;
    events.push({ type: 'GAME_OVER' });
    return true;
  }
  return false;
}

function bust(s, events) {
  events.push({ type: 'BUST', seat: s.current });
  if (!failCentre(s, events)) nextTurn(s, events);
}

function apply(state, action, rng) {
  const s = clone(state);
  const events = [];
  if (s.over) throw new Error('Game is over');
  if (!legalActions(s, s.current).some((a) => same(a, action))) throw new Error(`Illegal action ${action.type}`);
  const t = s.turn;
  const me = s.seats[s.current];
  if (action.type === 'ROLL') {
    t.side2 = false;
    t.lastLost = null;
    t.dice = rollPool(t.dice, rng); // first roll = all 7 dice; later rolls = only the dice still free
    t.phase = t.target ? 'act' : 'choose';
    events.push({ type: 'ROLLED', seat: s.current, dice: t.dice.map((d) => ({ id: d.id, value: d.value, state: d.state })) });
    // Any roll earns a card when every die rolled matches (see allMatchKind); at most one earned card per attack.
    const kind = allMatchKind(t.dice);
    if (!t.earned && kind !== null) { t.earned = true; earnTactic(s, s.current, rng, events, 'roll', kind); }
  } else if (action.type === 'KEEP') {
    me.tactic = action.card;
    me.choice = null;
    me.choiceWhy = null;
    events.push({ type: 'TACTIC_KEPT', seat: s.current, tactic: action.card });
  } else if (action.type === 'TACTIC') {
    const id = me.tactic;
    me.tactic = null; // the card goes back to the pool
    const ids = action.ids ? action.ids.slice().sort((a, b) => a - b) : null;
    events.push({ type: 'TACTIC_PLAYED', seat: s.current, tactic: id, ids });
    if (id === 'sidestep') t.sidestep = true; // the next line placed does not force the reroll: a second line may follow
    else if (id === 'rekindle') { t.dice.find((d) => d.id === ids[0]).state = 'free'; t.lastLost = null; } // the die is rolled with the rest on the ROLL that follows
    else {
      // A reroll card: no ids = every free die (Wild Magic), else just the listed dice.
      t.dice = rollPool(t.dice, rng, ids);
      events.push({ type: 'ROLLED', seat: s.current, only: ids, dice: t.dice.map((d) => ({ id: d.id, value: d.value, state: d.state })) });
      // Only Wild Magic's recast of every free die can earn a card (Pixie's Luck and Queen's Hand roll too few dice).
      const kind = id === 'wild' ? allMatchKind(t.dice) : null;
      if (kind !== null && !t.earned) { t.earned = true; earnTactic(s, s.current, rng, events, 'roll', kind); }
    }
  } else if (action.type === 'CHOOSE') {
    const from = s.center.includes(action.card) ? -1 : s.overgrown.includes(action.card) ? -2 : s.seats.findIndex((x) => x.captured.includes(action.card));
    const c = CARD[action.card];
    // Stealing adds the card's extra standalone Monarch line (if it has one) on top of the printed lines.
    t.target = { card: c.id, from };
    // An Overgrown card always needs the extra Monarch line, even one that cannot be stolen.
    t.lines = [...clone(c.lines), ...(from === -2 || (from >= 0 && c.steal) ? [['M']] : [])];
    t.filled = t.lines.map(() => false);
    t.phase = 'act';
    events.push({ type: 'TARGETED', seat: s.current, card: c.id, from });
    // Gale Strike (a rule for everyone): a first roll that already covers every line captures the card outright. A held Hollow Guardian on a steal adds its
    // 1-Sprite line to what the roll must show (and is spent when it does). A card chosen after a Wild Magic recast still counts as the first roll.
    if (t.first) {
      const guard = from >= 0 && s.seats[from].tactic === 'hollow';
      if (coversAll(guard ? [...t.lines, 1] : t.lines, t.dice)) {
        if (guard) {
          s.seats[from].tactic = null;
          events.push({ type: 'TACTIC_PLAYED', seat: from, tactic: 'hollow', ids: null });
        }
        events.push({ type: 'GALE_STRIKE', seat: s.current, card: c.id });
        t.filled = t.lines.map(() => true);
        capture(s, events, rng);
      }
    }
  } else if (action.type === 'PLACE') {
    t.dice.forEach((d) => {
      if (action.ids.includes(d.id)) {
        d.state = 'placed';
        d.line = action.line;
      }
    });
    t.filled[action.line] = true;
    t.first = false;
    events.push({ type: 'PLACED', seat: s.current, line: action.line, ids: action.ids });
    // Hollow Guardian: only when a steal would otherwise succeed (every line filled) it plays itself, so it is never burned by a failed attack.
    // The attacker must then also cover one extra flat 1-Sprite line with the dice they have left (no dice left = the steal fails).
    if (t.filled.every(Boolean) && t.target.from >= 0 && s.seats[t.target.from].tactic === 'hollow') {
      s.seats[t.target.from].tactic = null;
      t.lines.push(1);
      t.filled.push(false);
      events.push({ type: 'TACTIC_PLAYED', seat: t.target.from, tactic: 'hollow', ids: null });
    }
    if (t.filled.every(Boolean)) capture(s, events, rng);
    else if (!t.dice.some((d) => d.state === 'free')) bust(s, events);
    else if (t.sidestep) { t.sidestep = false; t.side2 = true; } // Sidestep: stay on this roll for a second line
    else { t.side2 = false; t.phase = 'roll'; }
  } else if (action.type === 'HUNT') {
    // Wild Hunt declared: the Monarch is given up (a lost die, not a feint) and the attack goes on as normal; a capture then chains.
    t.dice.find((d) => d.id === action.ids[0]).state = 'out';
    t.hunt = CARD[t.target.card].clan;
    t.first = false;
    events.push({ type: 'HUNT_DECLARED', seat: s.current, clan: t.hunt, id: action.ids[0] });
  } else if (action.type === 'GIVEUP') {
    events.push({ type: 'GAVE_UP', seat: s.current });
    bust(s, events);
  } else {
    // SACRIFICE (a feint when something still fitted: one per attack)
    const feint = placeOptions(t).length > 0;
    if (feint) t.feints += 1;
    t.first = false;
    t.dice.find((d) => d.id === action.ids[0]).state = 'out';
    events.push({ type: 'SACRIFICED', seat: s.current, id: action.ids[0], feint });
    t.sidestep = false;
    t.side2 = false;
    t.lastLost = action.ids[0];
    // Last stand: a human holding Rekindle gets to play it before the empty pool busts the turn (Give up declines).
    if (!t.dice.some((d) => d.state === 'free')) { if (!me.isBot && me.tactic === 'rekindle') t.phase = 'roll'; else bust(s, events); }
    else t.phase = 'roll';
  }
  return { state: s, events };
}

// ---- Scoring ----

// A completed clan scores its set value INSTEAD of its cards' printed points.
function score(state, seat) {
  const me = state.seats[seat];
  return Object.keys(CLANS).reduce((tot, clan) => {
    if (me.locked.includes(clan)) return tot + CLANS[clan].set;
    return tot + me.captured.filter((id) => CARD[id].clan === clan).reduce((p, id) => p + CARD[id].pts, 0);
  }, 0);
}

// Tiebreakers: 1) score, 2) most cards, 3) most completed clans, else shared victory (winner = null, winners lists all).
function result(state) {
  const standings = state.seats
    .map((s, i) => ({ seat: i, name: s.name, total: score(state, i), cards: s.captured.length, clans: s.locked.length }))
    .sort((a, b) => b.total - a.total || b.cards - a.cards || b.clans - a.clans);
  const top = standings[0];
  const winners = standings.filter((x) => x.total === top.total && x.cards === top.cards && x.clans === top.clans).map((x) => x.seat);
  return { winner: winners.length === 1 ? winners[0] : null, winners, standings };
}

// ---- Bot hooks (used by brain.js) ----
// Value scale here is a few points, not Pig's tens, so the presets' noise is scaled down to match.
const botHints = { riskScale: 1, noiseScale: 0.5 };

// ---- Bold / Cautious target choice (rule-based, no simulation) ----
// Both judge the first roll only: a line is "covered" when the seven dice already satisfy it on their own.
// Balanced keeps the Monte-Carlo search for the target too.

// Single-roll odds that 7 dice cover a line. Cached per line shape; used to rank lines hardest-first.
const LINE_ODDS = new Map();
function lineOdds(line) {
  const key = JSON.stringify(line);
  if (LINE_ODDS.has(key)) return LINE_ODDS.get(key);
  let p;
  if (typeof line === 'number') {
    // DP over the dice: Sprite pips so far, capped at the target (a non-Sprite face adds nothing, odds 1/2).
    let dist = new Array(line + 1).fill(0);
    dist[0] = 1;
    for (let i = 0; i < DICE; i++) {
      const next = new Array(line + 1).fill(0);
      dist.forEach((pr, sum) => {
        next[sum] += pr / 2;
        for (let v = 1; v <= SPRITE_MAX; v++) next[Math.min(line, sum + v)] += pr / 6;
      });
      dist = next;
    }
    p = dist[line];
  } else {
    // DP over the dice: counts of M / B / D so far, each capped at what the line needs.
    const need = { M: 0, B: 0, D: 0 };
    line.forEach((sym) => need[sym]++);
    let dist = new Map([['0,0,0', 1]]);
    for (let i = 0; i < DICE; i++) {
      const next = new Map();
      const add = (k, pr) => next.set(k, (next.get(k) || 0) + pr);
      dist.forEach((pr, k) => {
        const [m, b, d] = k.split(',').map(Number);
        add(k, pr / 2); // a Sprite face helps no symbol line
        add(`${Math.min(need.M, m + 1)},${b},${d}`, pr / 6);
        add(`${m},${Math.min(need.B, b + 1)},${d}`, pr / 6);
        add(`${m},${b},${Math.min(need.D, d + 1)}`, pr / 6);
      });
      dist = next;
    }
    p = dist.get(`${need.M},${need.B},${need.D}`) || 0;
  }
  LINE_ODDS.set(key, p);
  return p;
}

function covers(line, dice) {
  if (typeof line === 'number') return dice.reduce((t, d) => t + (d.value <= SPRITE_MAX ? d.value : 0), 0) >= line;
  const have = { M: 0, B: 0, D: 0 };
  dice.forEach((d) => Object.keys(FACE).forEach((sym) => { if (FACE[sym] === d.value) have[sym]++; }));
  const need = { M: 0, B: 0, D: 0 };
  line.forEach((sym) => need[sym]++);
  return Object.keys(need).every((sym) => have[sym] >= need[sym]);
}

// The seat's score if it took a centre card now (clan lock included), to know whether ending the game wins it.
function scoreAfterTaking(obs, seat, id) {
  const s = clone(obs);
  s.center = s.center.filter((c) => c !== id);
  const me = s.seats[seat];
  me.captured.push(id);
  const clan = CARD[id].clan;
  if (me.captured.filter((c) => CARD[c].clan === clan).length === CLANS[clan].cards) me.locked.push(clan);
  return score(s, seat);
}

// A card's lines as this seat would face them. A steal adds the extra Monarch line, same as apply() does on CHOOSE.
const cardLines = (id, from) => [...CARD[id].lines, ...(from === -2 || (from >= 0 && CARD[id].steal) ? [['M']] : [])];

// Share of target picks where Bold / Cautious ignore their rule and go for another card (Jon's call: 15%).
const NOISE = 0.15;

// Deterministic 0..1 draws from what the bot can see (the module stays free of Math.random).
// Bot choices are stored in the action log, so replays never re-decide and need no seed.
function draws(obs, seat) {
  let h = 2166136261;
  [seat, obs.center.length, ...obs.turn.dice.map((d) => d.value), ...obs.seats.map((_, i) => score(obs, i) * 7 + obs.seats[i].captured.length + obs.seats[i].turns * 13)].forEach((n) => {
    h = Math.imul(h ^ n, 16777619);
  });
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507) + 0x9e3779b9;
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
}

// Target for Bold / Cautious: the rule's pick, except 15% of the time a different card whose lines the roll partly covers
// (any legal card if the roll covers nothing). Returns null for Balanced.
function pickTarget(obs, seat) {
  const id = ruleTarget(obs, seat);
  if (id === null) return null;
  const rand = draws(obs, seat);
  if (rand() >= NOISE) return id;
  const others = targets(obs, seat).filter((t) => t.id !== id);
  const covered = others.filter((t) => cardLines(t.id, t.from).some((l) => covers(l, obs.turn.dice)));
  const pool = covered.length ? covered : others;
  return pool.length ? pool[Math.floor(rand() * pool.length)].id : id; // the rule's card can be the only legal one
}

// The rule-based pick for this seat's personality, or null for Balanced (leave it to the search).
function ruleTarget(obs, seat) {
  const preset = obs.seats[seat].preset;
  if (preset !== 'bold' && preset !== 'cautious') return null;
  const dice = obs.turn.dice;
  const me = obs.seats[seat];
  const mine = score(obs, seat);
  const bestOpp = Math.max(...obs.seats.map((_, i) => (i === seat ? -Infinity : score(obs, i))));
  const cands = targets(obs, seat).map(({ id, from }) => ({
    id,
    from,
    card: CARD[id],
    // Lines hardest-first.
    lines: cardLines(id, from)
      .map((line) => ({ line, p: lineOdds(line), hit: covers(line, dice) }))
      .sort((a, b) => a.p - b.p),
  }));

  if (preset === 'bold') {
    // Bold: biggest clan set first (a Frost / Starlight tie goes to the clan with fewer cards, it locks sooner), then the
    // card's points. Leading, it wants the game over, so centre cards come before steals.
    const leading = mine > bestOpp;
    const set = (c) => CLANS[c.card.clan].set;
    // Finish what it started: a clan it already holds 2+ cards of (or is one card short of) goes before everything else,
    // fewest cards missing first. 99 = not in progress.
    const have = (c) => me.captured.filter((id) => CARD[id].clan === c.card.clan).length;
    const missing = (c) => CLANS[c.card.clan].cards - have(c);
    const progress = (c) => (have(c) >= 1 && (have(c) >= 2 || missing(c) === 1) ? missing(c) : 99);
    cands.sort((a, b) => progress(a) - progress(b) || (leading ? (a.from === -1 ? 0 : 1) - (b.from === -1 ? 0 : 1) : 0) || set(b) - set(a) || CLANS[a.card.clan].cards - CLANS[b.card.clan].cards || b.card.pts - a.card.pts || a.id - b.id);
    // Last centre card: take it to end the game, but only when that finishes with Bold still on top.
    const centre = cands.filter((c) => c.from === -1);
    if (leading && centre.length === 1 && centre[0].lines.some((l) => l.hit) && scoreAfterTaking(obs, seat, centre[0].id) > bestOpp) return centre[0].id;
    // First card where the roll covers one of its two hardest lines (lines are sorted hardest-first); if no card
    // passes, the top card anyway. Covering only an easy line is left to the 15% noise in pickTarget.
    return (cands.find((c) => c.lines.slice(0, 2).some((l) => l.hit)) || cands[0]).id;
  }

  // Cautious: judges a card by its hardest line. Centre cards first, lowest points first; steals only from clans it
  // holds half of. Behind on score it steals first and from any clan it holds a card in.
  const behind = mine < bestOpp;
  const held = (clan) => me.captured.filter((id) => CARD[id].clan === clan).length;
  const pool = cands.filter((c) => c.from === -1 || (behind ? held(c.card.clan) >= 1 : held(c.card.clan) / CLANS[c.card.clan].cards >= 0.5));
  const easy = (a, b) => a.card.pts - b.card.pts || b.lines[0].p - a.lines[0].p || a.id - b.id;
  const centre = pool.filter((c) => c.from === -1).sort(easy);
  const steals = pool.filter((c) => c.from !== -1).sort(easy);
  const order = behind ? [...steals, ...centre] : [...centre, ...steals];
  // Pass 1 checks every card's hardest line, pass 2 the second hardest, and so on down.
  const depth = Math.max(...order.map((c) => c.lines.length));
  for (let i = 0; i < depth; i++) {
    const c = order.find((x) => x.lines[i] && x.lines[i].hit);
    if (c) return c.id;
  }
  // Nothing covered anywhere: the centre card whose hardest line is the easiest.
  return centre.slice().sort((a, b) => b.lines[0].p - a.lines[0].p || easy(a, b))[0].id;
}

// One plan per distinct action. Dice with the same face are interchangeable, so equivalent PLACE / SACRIFICE
// choices are merged by face values; this keeps the number of simulated plans small.
function candidatePlans(obs, seat) {
  // A drawn card waiting for the keep-or-swap choice: the bot keeps what it holds.
  if (obs.seats[seat].choice !== null) return [[{ type: 'KEEP', card: obs.seats[seat].tactic }]];
  if (obs.turn.phase === 'choose') {
    const id = pickTarget(obs, seat);
    if (id !== null) return [[{ type: 'CHOOSE', card: id }]]; // a single plan: brain.decide skips the search
  }
  const seen = new Set();
  const val = (id) => obs.turn.dice[id].value;
  // A lost card: give up at once (same bust as sacrificing to the end, minus the dead time). One plan, so no search runs.
  if (cannotFinish(obs)) return [[{ type: 'GIVEUP' }]];
  return legalActions(obs, seat)
    .filter((a) => a.type !== 'GIVEUP') // tactic plays and Wild Hunt are plans like any other: the search simulates each and keeps what scores best
    .filter((a) => {
      const key = a.type === 'PLACE' ? `P${a.line}:${a.ids.map(val).sort().join('')}` : a.type === 'SACRIFICE' ? `S${val(a.ids[0])}` : a.type === 'TACTIC' || a.type === 'HUNT' ? `${a.type}${(a.ids || []).map(val).sort().join('')}` : `${a.type}${a.card}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map((a) => [a]);
}

// How much a free die is worth keeping: needed symbol faces first, then Sprites (bigger = better) while a number line is open.
function keepValue(d, turn) {
  const open = turn.lines.filter((_, i) => !turn.filled[i]);
  if (d.value > SPRITE_MAX) return open.some((ln) => Array.isArray(ln) && ln.some((sym) => FACE[sym] === d.value)) ? 10 : 0;
  return open.some((ln) => typeof ln === 'number') ? 1 + d.value : 0;
}

// Cheap policy for the rest of a turn: fill the hardest-to-cover line first (symbols before Sprites, longer first;
// Sprite sets with the fewest dice, then least overshoot), otherwise sacrifice the least useful die.
function botAction(state) {
  const acts = legalActions(state, state.current).filter((a) => a.type !== 'GIVEUP' && a.type !== 'TACTIC' && a.type !== 'HUNT');
  const t = state.turn;
  if (state.seats[state.current].choice !== null) return acts[0]; // a bonus card earned mid-attack waits on keep-or-swap: keep what is held
  if (t.phase !== 'act') return acts[0];
  const places = acts.filter((a) => a.type === 'PLACE');
  if (places.length) {
    const rank = (a) => {
      const ln = t.lines[a.line];
      if (Array.isArray(ln)) return [0, -ln.length, 0];
      const sum = a.ids.reduce((tot, id) => tot + t.dice[id].value, 0);
      return [1, a.ids.length, sum - ln];
    };
    return places.reduce((best, a) => {
      const x = rank(a), y = rank(best);
      for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i] ? a : best;
      return best;
    });
  }
  const skip = acts.find((a) => a.type === 'ROLL'); // after Sidestep's first line with no second line to fill: roll on
  if (skip) return skip;
  return acts.reduce((best, a) => (keepValue(t.dice[a.ids[0]], t) < keepValue(t.dice[best.ids[0]], t) ? a : best));
}

// Play the rest of the bot's own turn (capture or bust) with the policy above.
function rollout(state, seat, rng, turnsAtStart) {
  let s = state;
  for (let i = 0; i < 400 && !s.over && s.current === seat && s.seats[seat].turns === turnsAtStart; i++) {
    s = apply(s, botAction(s), rng).state;
  }
  return s;
}

// Score lead over the best opponent. A steal moves points from them to me, so it counts twice; clan locks come through score().
function turnValue(state, seat) {
  const mine = score(state, seat);
  const best = Math.max(...state.seats.map((_, i) => (i === seat ? -Infinity : score(state, i))));
  return mine - best;
}

return { CARDS, CLANS, TACTICS, validateCards, meta, setup, observe, isOver, legalActions, apply, score, result, botHints, candidatePlans, rollout, turnValue };
})();

// ==== Age of Fae shell, build 6a: setup screen, start / resume, autosave, placeholder game screen ====
// Table, dice and turn flow arrive in 6b-6d; the Avatar Builder and player roster in 6a2.
const GAME_ID = fae.meta.id;
const MAX_SEATS = fae.meta.players.max;
const MAX_SOLO = 4; // Solo vs AI: you + 3 AIs (Pass & Play still goes to MAX_SEATS)
const RANDOM_STYLE = 'random'; // the 🎲 AI level: each AI gets its own style when the game starts
const app = document.getElementById('app');
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};

// Settings are cleaned on load so a hand-edited or older save can never put the menu in a state it cannot draw.
function cleanSettings(s = {}) {
  const avatar = cleanAvatar(s.avatar);
  const color = avatar.favorite !== 'none' ? avatar.favorite : cleanColor(s.color); // a picked Favorite is the colour
  const roster = cleanRoster(s.roster, color);
  return {
    mode: s.mode === 'pass' ? 'pass' : 'bots',
    players: Number.isInteger(s.players) && s.players >= 2 && s.players <= MAX_SEATS ? Math.min(s.players, MAX_SOLO) : 2, // an older 5-player setting loads as 4
    preset: PRESETS[s.preset] || s.preset === RANDOM_STYLE ? s.preset : 'balanced',
    color,
    name: cleanName(s.name),
    avatar,
    youPlay: s.youPlay !== false, // Pass & Play: is "you" one of the players
    sound: s.sound !== false, // dice sounds on unless switched off
    cardSet: s.cardSet === 'a' ? 'a' : 'original', // which card data file the game loads (takes effect after a reload)
    theme: s.cardSet === 'a' && THEME_IDS.includes(s.theme) ? s.theme : 'fae', // words and pictures only; needs card set A (takes effect after a reload)
    roster, // stored Pass & Play players
    order: cleanOrder(s.order, roster), // seating order, first starts
  };
}
let settings = cleanSettings(loadSettings() || {});
let session = null;
let ui = {}; // the game screen's containers
const setSetting = (patch) => {
  settings = cleanSettings({ ...settings, ...patch });
  writeSettings(settings);
  renderMenu();
};

// Seats: "bots" = you plus AI opponents drawn from the roster (cosmetic names and faces); "pass" = all humans (named in 6a2).
function buildOptions() {
  let seats;
  if (settings.mode === 'pass') {
    seats = seatsFor(settings); // the checked stored players, in seating order, each with their own face and colour
  } else {
    const you = { name: settings.name, isBot: false, me: true, avatar: cleanAvatar(settings.avatar) };
    const ids = drawOpponents(settings.players - 1, [...newSeed(), ...newSeed()]);
    const styles = Object.keys(PRESETS);
    const words = newSeed(); // one random word per AI, so a seat's style is chosen independently of the others
    seats = [you].concat(ids.map((id, i) => ({ name: AI_ROSTER[id].name, isBot: true, preset: settings.preset === RANDOM_STYLE ? styles[words[i] % styles.length] : settings.preset, botId: id, avatar: AI_ROSTER[id].defaultEmoji })));
  }
  if (settings.mode === 'pass' && fixColorClashes(settings)) persistSettings(); // a Favorite picked since the last redraw wins its colour
  if (settings.mode !== 'pass') seatColors(seats.length, settings.color).forEach((hex, i) => { seats[i].color = hex; }); // Pass & Play players keep their own colours
  return { seats };
}

function persistSession() {
  if (!session) return;
  if (session.isOver()) { clearSave(GAME_ID); return; }
  if (!writeSave(GAME_ID, { ...session.save(), cardSet: CARD_SET })) showSaveWarning(); // cardSet: a game only resumes on the set it started with
}

function showSaveWarning() {
  const bar = app.querySelector('header.bar');
  if (!bar || app.querySelector('.savewarn')) return;
  const w = el('div', 'savewarn', 'Progress cannot be saved on this device.');
  w.setAttribute('role', 'status');
  bar.after(w);
}

// In-app confirm (native confirm() looks rough in an Android WebView). Cancel comes first so it takes the initial focus.
function confirmDeleteSave() {
  openSheet((sheet, close) => {
    sheet.appendChild(el('h2', null, 'Delete saved game?'));
    sheet.appendChild(el('p', null, 'The game in progress will be gone for good.'));
    const cancel = el('button', 'secondary', 'Cancel');
    cancel.type = 'button';
    cancel.addEventListener('click', close);
    const del = el('button', 'secondary dangerbtn', 'Delete');
    del.type = 'button';
    del.addEventListener('click', () => { clearSave(GAME_ID); close(); renderMenu(); });
    const row = el('div', 'resumerow');
    row.append(cancel, del);
    sheet.appendChild(row);
  });
}

function startNew() {
  session = createSession(fae, buildOptions(), newSeed());
  persistSession();
  enterGame();
}

function resumeGame() {
  const restored = replaySession(fae, loadSave(GAME_ID));
  if (!restored) { clearSave(GAME_ID); renderMenu(); return; } // an unreadable save is dropped, not trusted
  session = restored;
  enterGame();
}

// The header icon: Fae keeps the fairy (one shared symbol, defined at the top of the body, so each use costs a few bytes); every other theme shows
// its Monarch die art (Queue #34). The menu wraps it in a button that opens the Theme sheet.
function fairyIcon(id = THEME_ID) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'fairyicon');
  svg.setAttribute('aria-hidden', 'true');
  if (id === 'fae') {
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', '#fairy');
    svg.appendChild(use);
  } else {
    svg.setAttribute('viewBox', '0 0 100 100');
    svg.innerHTML = THEMES[id].art.M;
  }
  return svg;
}

// The heading used on the menu and the game screen.
function titleEl() {
  const h = el('h1', null, T.title);
  h.append(' ', el('small', 'ver', `(v${APP_VERSION})`)); // the space keeps screen readers from joining the words
  return h;
}

function segment(labels, current, onPick) {
  const seg = el('div', 'seg');
  labels.forEach(([value, label, aria]) => {
    const b = el('button', null, label);
    b.type = 'button';
    if (aria) b.setAttribute('aria-label', aria); // for icon-only buttons (the 🎲 Random style)
    b.setAttribute('aria-pressed', String(value === current));
    b.addEventListener('click', () => onPick(value));
    seg.appendChild(b);
  });
  return seg;
}

// How to play, in generic terms (cards, lines, symbols, sets, dice): no names from any one card or dice set, so alternative sets can share it.
const HOW_TO_PLAY = [
  ['Goal', 'Collect cards. Cards belong to sets. Complete a set and it locks, so nobody can take it, and it scores its set value instead of its cards\' printed points. The game ends when the last card in the centre is taken. The highest total wins.'],
  ['Your turn', 'Roll all your dice, then choose a target: a card in the centre, or an unlocked card in another player\'s pile. Tap a card to look at it. Tap X to put it back and look at another.'],
  ['Lines', 'Every card has lines. A line is a requirement for your dice: certain symbols, or a total of number dice. The card is yours when every line is filled.'],
  ['Placing dice', 'Tap the dice you want, then tap a line to place them. Tapping a line with no dice selected picks the cheapest dice that fill it. Each roll fills one line. Placing a die on a card, or sacrificing one, commits you to that card for the turn.'],
  ['Rolling again', 'After you fill a line, the dice you have left are rolled again. Keep filling lines until the card is complete.'],
  ['Nothing fits', 'If nothing you rolled fills a line, you must sacrifice one die: it is out for the rest of the turn. If you run out of dice before the card is complete, you bust: you take nothing and the turn passes.'],
  ['Taking a card', 'You can take a card from another player\'s pile unless its set is locked. Some cards add an extra line when taken this way.'],
  ['{Misdirection}', 'Once per attack you may sacrifice a die on purpose even though something fits, to steer the roll. When nothing fits, sacrificing is forced and does not use it up.'],
  ['{Gale Strike}', 'If your very first roll of an attack already covers every line of the card you choose, you take the card at once. No placing, no rolling again. A steal also needs the extra {Monarch} line.'],
  ['Tactic cards', 'You hold one purple tactic card, face-up. You start with one, earn one when every die you roll shows the same kind (seven on a first roll, six on a later roll), and draw one when a card is stolen from you. Tap a purple card on a player\'s chip to read how it works. A bright card can be played right now; tap Play in the dock. Played cards return to the pool.'],
  ['{Wild Hunt}', 'On your first roll against a centre card, you may give up one {Monarch} die if the card\'s top line is still fillable without it. Capture the card and you attack again, but only a card of the same clan. Miss and the turn ends as normal.'],
  ['{Thorn Siege}', 'Each time an attack on a centre card fails, the card turns a step (shown as 1/4, 2/4 and so on). At four it turns {Overgrown}: it moves out of the centre, and anyone can take it, but only with an extra {Monarch} line. If the last centre card turns {Overgrown}, the game ends at once.'],
  ['Ties', 'If totals are equal, the player with the most cards wins, then the most completed sets.'],
  ['Pass & Play', 'A cover screen appears between turns, so the next player can pick up the device.'],
];
function openHowToPlay() {
  openSheet((sheet, close) => {
    sheet.appendChild(el('h2', null, 'How to play'));
    HOW_TO_PLAY.forEach(([head, text]) => {
      const para = el('p');
      para.append(el('b', null, `${fillSlots(head)}. `), fillSlots(text));
      sheet.appendChild(para);
    });
    const done = el('button', 'secondary', 'Close');
    done.type = 'button';
    done.addEventListener('click', close);
    sheet.appendChild(done);
    requestAnimationFrame(() => { sheet.scrollTop = 0; }); // openSheet focuses the last button, which scrolls the text to its end: start at the top
  });
}

function renderMenu() {
  sched.cancelAll();
  removePassCover();
  busy = false;
  session = null;
  app.innerHTML = '';
  const screen = el('section', 'screen');
  const gear = el('button', 'gear', '\u2699\uFE0F');
  gear.type = 'button';
  gear.setAttribute('aria-label', 'Settings');
  gear.addEventListener('click', openSettings);
  const hero = el('div', 'hero');
  const themeBtn = el('button', 'themebtn');
  themeBtn.type = 'button';
  themeBtn.setAttribute('aria-label', 'Choose a theme');
  themeBtn.append(fairyIcon());
  themeBtn.addEventListener('click', openThemeSheet);
  hero.append(themeBtn, titleEl());

  const mode = el('div', 'panel');
  mode.append(el('h2', null, 'Mode'), segment([['bots', 'Solo vs AI'], ['pass', 'Pass & Play']], settings.mode, (mode) => setSetting({ mode })));

  const players = el('div', 'panel');
  if (settings.mode === 'bots') {
    const prow = el('div', 'row');
    const stepper = el('div', 'stepper');
    const minus = el('button', null, '\u2212');
    const plus = el('button', null, '+');
    minus.type = plus.type = 'button';
    minus.setAttribute('aria-label', 'Fewer players');
    plus.setAttribute('aria-label', 'More players');
    minus.disabled = settings.players <= 2;
    plus.disabled = settings.players >= MAX_SOLO;
    minus.addEventListener('click', () => setSetting({ players: settings.players - 1 }));
    plus.addEventListener('click', () => setSetting({ players: settings.players + 1 }));
    stepper.append(minus, el('span', null, String(settings.players)), plus);
    prow.append(el('h2', null, 'Players'), stepper);
    players.append(prow, el('p', 'note', `You and ${settings.players - 1} AI`));
  } else {
    renderPlayersLine(players); // the stored players, who is playing, and the full Players screen
  }

  screen.append(gear, hero, mode, players);
  if (settings.mode === 'bots') {
    const level = el('div', 'panel');
    level.append(el('h2', null, 'AI level'), segment(Object.keys(PRESETS).map((k) => [k, PRESETS[k].label]).concat([[RANDOM_STYLE, '\u{1F3B2}', 'Random']]), settings.preset, (preset) => setSetting({ preset })));
    screen.appendChild(level);
  }

  const start = el('button', 'primary', 'Start new game');
  start.type = 'button';
  start.disabled = settings.mode === 'pass' && playingCount(settings) < MIN_PLAYERS; // Pass & Play needs at least two people
  start.addEventListener('click', startNew);
  screen.appendChild(start);
  const saved = loadSave(GAME_ID);
  if (saved) {
    const sameSet = (saved.cardSet === 'a' ? 'a' : 'original') === CARD_SET; // older saves have no cardSet: they are the original
    const resume = el('button', 'secondary', sameSet ? 'Resume game' : 'Saved game uses the other card set');
    resume.type = 'button';
    resume.disabled = !sameSet;
    resume.addEventListener('click', resumeGame);
    // Trash button on the right of Resume; it opens a confirm sheet first so a stray tap cannot wipe a game.
    const trash = el('button', 'secondary trashbtn');
    trash.type = 'button';
    trash.setAttribute('aria-label', 'Delete saved game');
    trash.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v6M14 11v6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    trash.addEventListener('click', confirmDeleteSave);
    const resumeRow = el('div', 'resumerow');
    resumeRow.append(resume, trash);
    screen.appendChild(resumeRow);
  }
  const how = el('button', 'secondary', 'How to play');
  how.type = 'button';
  how.addEventListener('click', openHowToPlay);
  screen.appendChild(how);
  app.appendChild(screen);
}

// ==== 6b + 6c: the table and the turn flow ====
// The view only draws from the session state and turns taps into actions; every rule lives in fae.js.
// Clan colours from DESIGN_NOTES (presentation only, so the data table stays pure).
const CLAN_COLORS = { sunlit: '#facc15', frost: '#f4f8fb', thistle: '#7b93c4', starlight: '#b072d1', shadowbriar: '#e5484d', throne: '#22a55b' };
const CARD_BY_ID = Object.fromEntries(fae.CARDS.map((c) => [c.id, c]));
const ICON_OUTLINE = '#0f172a'; // the clan crests' outline
// ---- Themes (Queue #25) ----
// A theme changes words and pictures only: the rules, card lines, points and clan sizes are always card set A's. It supplies dice names and art,
// clan names, colours and crests, the 14 card names (by set A card id), tactic card names and the names of the add-on rules.
// Fae is the default and changes nothing.
const PIRATE_ART = (() => {
const outl=(extra='')=>`stroke="${ICON_OUTLINE}" stroke-width="1.2" stroke-linejoin="round" ${extra}`;
// ---- Clan crests, 24x24, flat fill c with the dark outline ----
const CRESTS={
 treasure:(c)=>`<g ${outl()} fill="${c}"><path d="M4 11.5 H20 V19 Q20 20.2 18.8 20.2 H5.2 Q4 20.2 4 19 Z"/><path d="M4 11.5 Q4 5 12 5 Q20 5 20 11.5 Z"/><path d="M4 11.5 H20" fill="none"/><path d="M9 5.4 V20.2 M15 5.4 V20.2" fill="none" stroke-width="1"/><rect x="10.3" y="10" width="3.4" height="4.6" rx="0.8" fill="${ICON_OUTLINE}"/></g>`,
 ship:(c)=>`<g ${outl()} fill="${c}"><path d="M2.6 15.4 H21.4 L18.4 20.6 H5.6 Z"/><rect x="11.2" y="2.6" width="1.6" height="12.8" fill="${ICON_OUTLINE}"/><path d="M13 3.8 Q20.6 7.6 19.4 13.4 H13 Z"/><path d="M11 5.6 Q5.4 8.6 4.6 13.4 H11 Z"/></g><path d="M12 2.6 L16 3.8 L12 5 Z" fill="#e5484d" stroke="${ICON_OUTLINE}" stroke-width="0.8" stroke-linejoin="round"/>`,
 swords:(c)=>[45,-45].map(a=>`<g transform="rotate(${a} 12 12)" ${outl()} fill="${c}"><path d="M11 2.2 L12 1 L13 2.2 V15.2 H11 Z"/><rect x="7.6" y="15.2" width="8.8" height="2" rx="0.8"/><rect x="11" y="17.2" width="2" height="3.6"/><circle cx="12" cy="21.4" r="1.4"/></g>`).join(''),
 wheel:(c)=>`<g fill="none"><g stroke="${ICON_OUTLINE}" stroke-width="3.6" stroke-linecap="round">${Array.from({length:8},(_,i)=>{const a=i*Math.PI/4;return `<line x1="${(12+3*Math.cos(a)).toFixed(1)}" y1="${(12+3*Math.sin(a)).toFixed(1)}" x2="${(12+10.2*Math.cos(a)).toFixed(1)}" y2="${(12+10.2*Math.sin(a)).toFixed(1)}"/>`}).join('')}<circle cx="12" cy="12" r="6.6"/></g><g stroke="${c}" stroke-width="1.7" stroke-linecap="round">${Array.from({length:8},(_,i)=>{const a=i*Math.PI/4;return `<line x1="${(12+3*Math.cos(a)).toFixed(1)}" y1="${(12+3*Math.sin(a)).toFixed(1)}" x2="${(12+10.2*Math.cos(a)).toFixed(1)}" y2="${(12+10.2*Math.sin(a)).toFixed(1)}"/>`}).join('')}<circle cx="12" cy="12" r="6.6"/></g></g><circle cx="12" cy="12" r="2.6" ${outl()} fill="${c}"/>`,
 bottle:(c)=>`<g ${outl()} fill="${c}"><rect x="10.1" y="1.6" width="3.8" height="2.6" rx="0.6" fill="#c08a4a"/><path d="M10.2 4.2 H13.8 V8 L16.2 11 V20.2 Q16.2 22 14.4 22 H9.6 Q7.8 22 7.8 20.2 V11 L10.2 8 Z"/><rect x="8.9" y="13" width="6.2" height="5" fill="#fff" fill-opacity="0.75" stroke-width="0.8"/></g>`,
 crown:(c)=>`<g ${outl()} fill="${c}"><path d="M3.2 17.6 L4.4 6.8 L9 11.8 L12 4.6 L15 11.8 L19.6 6.8 L20.8 17.6 Z"/><rect x="3" y="17.6" width="18" height="3.4" rx="0.8"/></g><circle cx="12" cy="13.4" r="1.3" fill="#e5484d" ${outl('stroke-width="0.8"')}/><circle cx="7.4" cy="14.4" r="1" fill="#4fc3d9" ${outl('stroke-width="0.8"')}/><circle cx="16.6" cy="14.4" r="1" fill="#4fc3d9" ${outl('stroke-width="0.8"')}/>`
};
const COLORS={treasure:'#facc15',ship:'#f4f8fb',swords:'#e5484d',wheel:'#7b93c4',bottle:'#b072d1',crown:'#22a55b'};
// ---- Dice faces, 100x100 ----
const DICE={
 M:`<defs><linearGradient id="pcHat" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a3f4d"/><stop offset="1" stop-color="#111520"/></linearGradient><linearGradient id="pcGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe27a"/><stop offset="1" stop-color="#d9a520"/></linearGradient></defs>
 <path d="M70 26 C86 14 98 28 90 46 C86 36 80 32 72 32 Z" fill="#e5484d" stroke="#8d1d22" stroke-width="2"/>
 <path d="M8 66 L26 34 Q50 14 74 34 L92 66 Q50 82 8 66 Z" fill="url(#pcHat)" stroke="#0a0d14" stroke-width="3" stroke-linejoin="round"/>
 <path d="M8 66 Q50 82 92 66" fill="none" stroke="url(#pcGold)" stroke-width="6" stroke-linecap="round"/>
 <path d="M26 34 Q50 14 74 34" fill="none" stroke="url(#pcGold)" stroke-width="4" stroke-linecap="round"/>
 <ellipse cx="50" cy="50" rx="11" ry="10" fill="#f4f1e8" stroke="#0a0d14" stroke-width="2"/><rect x="43.5" y="55" width="13" height="7" rx="2" fill="#f4f1e8" stroke="#0a0d14" stroke-width="2"/>
 <ellipse cx="45.5" cy="49" rx="3" ry="3.6" fill="#0a0d14"/><ellipse cx="54.5" cy="49" rx="3" ry="3.6" fill="#0a0d14"/><path d="M47.5 59 V62 M50 59 V62 M52.5 59 V62" stroke="#0a0d14" stroke-width="1.4"/>
 <path d="M22 76 L78 86 M78 76 L22 86" stroke="#f4f1e8" stroke-width="6" stroke-linecap="round"/><path d="M22 76 L78 86 M78 76 L22 86" stroke="#0a0d14" stroke-width="1.2" stroke-linecap="round" opacity=".5"/>`,
 B:`<defs><linearGradient id="pcBar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8a93a6"/><stop offset=".45" stop-color="#4a5163"/><stop offset="1" stop-color="#1e222d"/></linearGradient></defs>
 <circle cx="38" cy="74" r="15" fill="#8a5a2e" stroke="#4a2f14" stroke-width="3"/><circle cx="38" cy="74" r="4" fill="#4a2f14"/><path d="M38 59 V89 M23 74 H53 M27.4 63.4 L48.6 84.6 M48.6 63.4 L27.4 84.6" stroke="#4a2f14" stroke-width="2.4"/>
 <path d="M16 70 L78 70" stroke="#4a2f14" stroke-width="7" stroke-linecap="round"/>
 <g transform="rotate(-18 50 56)"><rect x="12" y="42" width="66" height="24" rx="9" fill="url(#pcBar)" stroke="#0e1118" stroke-width="3"/><rect x="68" y="38" width="12" height="32" rx="4" fill="#5b6378" stroke="#0e1118" stroke-width="3"/><circle cx="11" cy="54" r="6" fill="#4a5163" stroke="#0e1118" stroke-width="3"/><path d="M26 46 H62" stroke="#c9d0de" stroke-width="3" stroke-linecap="round" opacity=".55"/></g>
 <circle cx="86" cy="26" r="9" fill="#2a2f3b" stroke="#0e1118" stroke-width="3"/><circle cx="83" cy="23" r="2.6" fill="#8a93a6"/>`,
 D:`<path d="M51 14 C76 0 96 18 82 40" fill="none" stroke="#7a5230" stroke-width="7" stroke-linecap="round"/><path d="M51 14 C76 0 96 18 82 40" fill="none" stroke="#c89a63" stroke-width="3.4" stroke-linecap="round" stroke-dasharray="6 3"/>
 <g fill="none" stroke-linecap="round"><g stroke="#1b202b" stroke-width="12"><path d="M51 22 V70"/><path d="M51 74 C28 74 20 56 22 40"/><path d="M51 74 C74 74 82 56 80 40"/><path d="M51 74 C42 74 38 82 40 90"/></g><g stroke="#b9c3d6" stroke-width="6.4"><path d="M51 22 V70"/><path d="M51 74 C28 74 20 56 22 40"/><path d="M51 74 C74 74 82 56 80 40"/><path d="M51 74 C42 74 38 82 40 90"/></g></g>
 <circle cx="51" cy="16" r="8.5" fill="none" stroke="#1b202b" stroke-width="9"/><circle cx="51" cy="16" r="8.5" fill="none" stroke="#b9c3d6" stroke-width="4.4"/>
 <path d="M22 40 l-5 -9 l11 3 Z M80 40 l5 -9 l-11 3 Z" fill="#b9c3d6" stroke="#1b202b" stroke-width="2.4" stroke-linejoin="round"/>`
};
const HAND={1:{skin:'#e0aa80',band:'#e5484d',shirt:'#e5484d'},2:{skin:'#b97a50',band:'#2f6fda',shirt:'#2f6fda'},3:{skin:'#f3c79e',band:'#2fa862',shirt:'#2fa862'}};
const HANDS=(n)=>{const h=HAND[n];return `
 <path d="M18 96 Q18 70 50 70 Q82 70 82 96 Z" fill="#f4f1e8" stroke="#1b202b" stroke-width="3"/>
 <path d="M22 88 H78 M20 80 H80" stroke="${h.shirt}" stroke-width="5"/>
 <circle cx="50" cy="46" r="23" fill="${h.skin}" stroke="#1b202b" stroke-width="3"/>
 <path d="M27 42 Q50 12 73 42 Q50 34 27 42 Z" fill="${h.band}" stroke="#1b202b" stroke-width="3" stroke-linejoin="round"/>
 <path d="M72 38 L90 30 L86 46 Z" fill="${h.band}" stroke="#1b202b" stroke-width="3" stroke-linejoin="round"/>
 <circle cx="41" cy="50" r="3.2" fill="#1b202b"/><circle cx="59" cy="50" r="3.2" fill="#1b202b"/>
 <path d="M40 60 Q50 67 60 60" fill="none" stroke="#1b202b" stroke-width="3" stroke-linecap="round"/>
 <circle cx="73" cy="55" r="3" fill="#ffd84a" stroke="#1b202b" stroke-width="1.5"/>`};

return { CRESTS, DICE, HANDS };
})();

const FLEET_ART = (() => {
const o=(x='')=>`stroke="${ICON_OUTLINE}" stroke-width="1.2" stroke-linejoin="round" ${x}`;
const CRESTS={
 sunlit:(c)=>`<circle cx="12" cy="12" r="9.2" fill="${c}" ${o()}/><ellipse cx="12" cy="12" rx="4.2" ry="9.2" fill="none" ${o('stroke-width="1"')}/><path d="M3 12H21 M4.4 7.6H19.6 M4.4 16.4H19.6" fill="none" ${o('stroke-width="1"')}/>`,
 frost:(c)=>`<g fill="none" transform="rotate(-22 12 12)"><ellipse cx="12" cy="12" rx="10.6" ry="3.4" stroke="${ICON_OUTLINE}" stroke-width="3.6"/><ellipse cx="12" cy="12" rx="10.6" ry="3.4" stroke="${c}" stroke-width="1.6"/></g><circle cx="12" cy="12" r="5.8" fill="${c}" ${o()}/><g fill="none" transform="rotate(-22 12 12)"><path d="M1.4 12 A10.6 3.4 0 0 0 22.6 12" stroke="${ICON_OUTLINE}" stroke-width="3.6"/><path d="M1.4 12 A10.6 3.4 0 0 0 22.6 12" stroke="${c}" stroke-width="1.6"/></g>`,
 thistle:(c)=>`<circle cx="12" cy="12" r="9.2" fill="${c}" ${o()}/><path d="M3.6 8.6H20.4 M3.2 12.2H20.8 M4 15.8H20" fill="none" ${o('stroke-width="1.3"')}/><ellipse cx="15.4" cy="14" rx="2.3" ry="1.5" fill="${ICON_OUTLINE}" fill-opacity=".55"/>`,
 starlight:(c)=>`<circle cx="12" cy="12" r="9.2" fill="${c}" ${o()}/><circle cx="8.6" cy="9" r="2.1" fill="none" ${o('stroke-width="1"')}/><circle cx="15.4" cy="13.4" r="2.8" fill="none" ${o('stroke-width="1"')}/><circle cx="9.6" cy="16.4" r="1.4" fill="none" ${o('stroke-width="1"')}/><path d="M12 2.8 Q10 4.4 8.4 3.4 M12 2.8 Q14 4.4 15.6 3.4" fill="none" ${o('stroke-width="1"')}/>`,
 shadowbriar:(c)=>`<path d="M4.6 9.4 L8.6 3.8 L15 4.8 L20.2 10 L18.6 17.4 L12.2 20.6 L6 17.6 Z" fill="${c}" ${o()}/><path d="M8.6 3.8 L10.6 11 L6 17.6 M10.6 11 L18.6 17.4 M10.6 11 L20.2 10" fill="none" ${o('stroke-width="1"')}/><circle cx="14.6" cy="8.4" r="1.4" fill="none" ${o('stroke-width="1"')}/>`,
 throne:(c)=>`<path d="M12 1.6l3.1 7.3 7.3 3.1-7.3 3.1-3.1 7.3-3.1-7.3-7.3-3.1 7.3-3.1z" fill="${c}" ${o('stroke-width="1.4"')}/><circle cx="12" cy="12" r="2.4" fill="${ICON_OUTLINE}" fill-opacity=".55"/>`
};
const COLORS={sunlit:'#4f95e8',frost:'#f4f8fb',thistle:'#b072d1',starlight:'#e5484d',shadowbriar:'#fb923c',throne:'#facc15'};
const ARM={1:'#4f95e8',2:'#e8892f',3:'#4fc27a'};
const HANDS=(n)=>`
 <path d="M12 98 Q12 70 50 70 Q88 70 88 98 Z" fill="${ARM[n]}" stroke="#101626" stroke-width="3"/>
 <rect x="42" y="78" width="16" height="20" rx="3" fill="#101626" fill-opacity=".35"/>
 <path d="M24 54 Q24 14 50 14 Q76 14 76 54 L76 62 Q76 72 66 72 H34 Q24 72 24 62 Z" fill="#d6dce8" stroke="#101626" stroke-width="3" stroke-linejoin="round"/>
 <rect x="30" y="34" width="40" height="20" rx="10" fill="#0e1b2e" stroke="#101626" stroke-width="3"/>
 <path d="M36 41 H58" stroke="#7fe3ff" stroke-width="4" stroke-linecap="round"/>
 <path d="M50 14 V24" stroke="#101626" stroke-width="3"/><path d="M80 30 V10" stroke="#101626" stroke-width="3" stroke-linecap="round"/><circle cx="80" cy="9" r="3" fill="${ARM[n]}" stroke="#101626" stroke-width="2"/>`;
const DICE={
 M:`<defs><linearGradient id="flGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe27a"/><stop offset="1" stop-color="#d9a520"/></linearGradient></defs>
 <path d="M16 60 Q16 22 50 22 Q84 22 84 60 Z" fill="#1c2f66" stroke="#0a1230" stroke-width="3" stroke-linejoin="round"/>
 <rect x="12" y="54" width="76" height="12" rx="3" fill="url(#flGold)" stroke="#0a1230" stroke-width="3"/>
 <path d="M12 66 Q50 92 88 66 Z" fill="#0f1c44" stroke="#0a1230" stroke-width="3" stroke-linejoin="round"/>
 <path d="M24 64 Q50 78 76 64" fill="none" stroke="url(#flGold)" stroke-width="3"/>
 <circle cx="50" cy="40" r="12" fill="url(#flGold)" stroke="#0a1230" stroke-width="2.4"/>
 <path d="M50 31 L53 38 L61 38.6 L55 43.6 L57 51 L50 47 L43 51 L45 43.6 L39 38.6 L47 38 Z" fill="#1c2f66"/>`,
 B:`<defs><radialGradient id="flGlow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#e8ffff"/><stop offset=".5" stop-color="#4fd8ff"/><stop offset="1" stop-color="#4fd8ff" stop-opacity="0"/></radialGradient></defs>
 <g transform="rotate(-24 50 50)"><rect x="6" y="36" width="76" height="9" rx="3" fill="#7a8398" stroke="#141824" stroke-width="3"/><rect x="6" y="55" width="76" height="9" rx="3" fill="#7a8398" stroke="#141824" stroke-width="3"/>
 <rect x="16" y="28" width="9" height="44" rx="3" fill="#2a3042" stroke="#141824" stroke-width="3"/><rect x="36" y="28" width="9" height="44" rx="3" fill="#2a3042" stroke="#141824" stroke-width="3"/><rect x="56" y="28" width="9" height="44" rx="3" fill="#2a3042" stroke="#141824" stroke-width="3"/>
 <path d="M18 50 H70" stroke="#4fd8ff" stroke-width="4" stroke-linecap="round"/><circle cx="88" cy="50" r="13" fill="url(#flGlow)"/></g>`,
 D:`<path d="M50 6 L58 44 L92 78 L58 70 L50 84 L42 70 L8 78 L42 44 Z" fill="#cdd5e4" stroke="#141824" stroke-width="3" stroke-linejoin="round"/>
 <path d="M50 18 L55 46 L50 56 L45 46 Z" fill="#3aa9d9" stroke="#141824" stroke-width="3" stroke-linejoin="round"/>
 <path d="M42 70 L50 84 L58 70" fill="#e8892f" stroke="#141824" stroke-width="3" stroke-linejoin="round"/>
 <path d="M22 72 L12 76 M78 72 L88 76" stroke="#8a93a6" stroke-width="3" stroke-linecap="round"/><path d="M46 90 L50 98 L54 90" fill="#ffd84a" stroke="#e8892f" stroke-width="2"/>`
};

return { CRESTS, COLORS, DICE, HANDS };
})();
const CYBER_ART = (() => {
const o=(x='')=>`stroke="${ICON_OUTLINE}" stroke-width="1.2" stroke-linejoin="round" ${x}`;
const CRESTS={
 sunlit:(c)=>`<path d="M12 2 L21 5 V12 Q21 19 12 22 Q3 19 3 12 V5 Z" fill="${c}" ${o()}/><ellipse cx="12" cy="11.6" rx="5.4" ry="3.2" fill="#fff" ${o('stroke-width="1"')}/><circle cx="12" cy="11.6" r="1.9" fill="${ICON_OUTLINE}"/>`,
 frost:(c)=>`<path d="M5 21.4 V10 Q5 3 12 3 Q19 3 19 10 V21.4 L16.2 18.6 L13.8 21.2 L12 19 L10.2 21.2 L7.8 18.6 Z" fill="${c}" ${o()}/><circle cx="9.4" cy="10.4" r="1.7" fill="${ICON_OUTLINE}"/><circle cx="14.6" cy="10.4" r="1.7" fill="${ICON_OUTLINE}"/><path d="M10 14.4 Q12 15.8 14 14.4" fill="none" ${o('stroke-width="1"')}/>`,
 thistle:(c)=>`<g ${o()} fill="${c}">${Array.from({length:8},(_,i)=>`<rect x="10.2" y="1.4" width="3.6" height="5" transform="rotate(${i*45} 12 12)"/>`).join('')}<circle cx="12" cy="12" r="7"/></g><circle cx="12" cy="12" r="2.8" fill="${ICON_OUTLINE}"/>`,
 starlight:(c)=>`<path d="M12 2 L20.2 6.8 V17.2 L12 22 L3.8 17.2 V6.8 Z" fill="${c}" ${o()}/><path d="M12 7.4 V12 L8 14.4 M12 12 L16 14.4" fill="none" ${o('stroke-width="1.2"')}/><circle cx="12" cy="7.4" r="1.6" fill="${ICON_OUTLINE}"/><circle cx="8" cy="14.4" r="1.6" fill="${ICON_OUTLINE}"/><circle cx="16" cy="14.4" r="1.6" fill="${ICON_OUTLINE}"/>`,
 shadowbriar:(c)=>`<path d="M13.6 1.4 L5 13 H11 L9.4 22.6 L19 10.4 H13 Z" fill="${c}" ${o('stroke-width="1.3"')}/>`,
 throne:(c)=>`<g fill="none"><ellipse cx="12" cy="12" rx="10.4" ry="4" transform="rotate(-24 12 12)" stroke="${ICON_OUTLINE}" stroke-width="3.4"/><ellipse cx="12" cy="12" rx="10.4" ry="4" transform="rotate(-24 12 12)" stroke="${c}" stroke-width="1.5"/></g><circle cx="12" cy="12" r="4.8" fill="${c}" ${o()}/><circle cx="20" cy="7.6" r="1.8" fill="${c}" ${o('stroke-width="1"')}/>`
};
const COLORS={sunlit:'#22d3ee',frost:'#f4f8fb',thistle:'#fb923c',starlight:'#a3e635',shadowbriar:'#f472b6',throne:'#facc15'};
const HOOD={1:'#22d3ee',2:'#f472b6',3:'#a3e635'};
const HANDS=(n)=>`
 <path d="M12 98 Q12 70 50 70 Q88 70 88 98 Z" fill="#1d2233" stroke="#0a0d16" stroke-width="3"/>
 <path d="M30 80 L50 96 L70 80" fill="none" stroke="${HOOD[n]}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>
 <path d="M22 60 Q22 14 50 14 Q78 14 78 60 Q78 74 66 74 H34 Q22 74 22 60 Z" fill="#242a40" stroke="#0a0d16" stroke-width="3" stroke-linejoin="round"/>
 <ellipse cx="50" cy="52" rx="19" ry="21" fill="#e6b98f" stroke="#0a0d16" stroke-width="3"/>
 <rect x="29" y="43" width="42" height="14" rx="7" fill="#0b0f1a" stroke="#0a0d16" stroke-width="3"/>
 <path d="M35 49 H65" stroke="${HOOD[n]}" stroke-width="4" stroke-linecap="round"/>
 <path d="M42 66 H58" stroke="#0a0d16" stroke-width="3" stroke-linecap="round"/>
 <path d="M72 30 L82 22 M80 38 L90 36" stroke="${HOOD[n]}" stroke-width="2.6" stroke-linecap="round"/>`;
const DICE={
 M:`<path d="M14 98 Q14 78 50 76 Q86 78 86 98 Z" fill="#1d2233" stroke="#0a0d16" stroke-width="3"/><path d="M36 76 L50 92 L64 76 Z" fill="#f4f1e8" stroke="#0a0d16" stroke-width="2.4"/>
 <path d="M26 44 Q26 12 50 12 Q74 12 74 44 L72 66 Q60 80 50 80 Q40 80 28 66 Z" fill="#e6b98f" stroke="#0a0d16" stroke-width="3" stroke-linejoin="round"/>
 <path d="M24 40 Q26 10 50 10 Q76 10 76 40 Q64 22 50 24 Q36 22 24 40 Z" fill="#121626" stroke="#0a0d16" stroke-width="3" stroke-linejoin="round"/>
 <path d="M26 42 H46 Q47 58 36 58 Q27 58 26 42 Z M54 42 H74 Q73 58 64 58 Q53 58 54 42 Z" fill="#0b0f1a" stroke="#0a0d16" stroke-width="3" stroke-linejoin="round"/><path d="M46 44 H54" stroke="#0a0d16" stroke-width="3"/>
 <path d="M30 46 L40 46 M58 46 L68 46" stroke="#f472b6" stroke-width="3.4" stroke-linecap="round"/><path d="M40 70 Q52 76 64 66" fill="none" stroke="#0a0d16" stroke-width="3" stroke-linecap="round"/>`,
 B:`<defs><linearGradient id="cyIce" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#bff6ff"/><stop offset="1" stop-color="#22d3ee"/></linearGradient></defs>
 <path d="M50 4 L88 26 V70 L50 94 L12 70 V26 Z" fill="#0f2a3a" stroke="#22d3ee" stroke-width="4" stroke-linejoin="round"/>
 <path d="M30 50 V38 Q30 22 50 22 Q70 22 70 38 V50" fill="none" stroke="url(#cyIce)" stroke-width="8" stroke-linecap="round"/>
 <rect x="24" y="48" width="52" height="34" rx="6" fill="url(#cyIce)" stroke="#0a0d16" stroke-width="3"/>
 <path d="M52 48 L44 62 L56 62 L46 82" fill="none" stroke="#0a0d16" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round"/>`,
 D:`<path d="M8 70 Q10 52 30 50 L40 36 Q46 32 56 32 H68 Q80 34 86 50 Q94 52 94 66 V72 H8 Z" fill="#f472b6" stroke="#0a0d16" stroke-width="3" stroke-linejoin="round"/>
 <path d="M42 40 H58 L62 50 H36 Z M64 40 H72 L82 50 H66 Z" fill="#0b0f1a" stroke="#0a0d16" stroke-width="2.6" stroke-linejoin="round"/>
 <circle cx="28" cy="74" r="11" fill="#1d2233" stroke="#0a0d16" stroke-width="3"/><circle cx="28" cy="74" r="4" fill="#9aa4bd"/><circle cx="74" cy="74" r="11" fill="#1d2233" stroke="#0a0d16" stroke-width="3"/><circle cx="74" cy="74" r="4" fill="#9aa4bd"/>
 <path d="M10 86 H92" stroke="#22d3ee" stroke-width="4" stroke-linecap="round" opacity=".9"/><path d="M4 56 H18 M2 64 H12" stroke="#22d3ee" stroke-width="3" stroke-linecap="round"/>`
};

return { CRESTS, COLORS, DICE, HANDS };
})();
const FANTASY_ART = (() => {
const o=(x='')=>`stroke="${ICON_OUTLINE}" stroke-width="1.2" stroke-linejoin="round" ${x}`;
const CRESTS={
 sunlit:(c)=>{const rays=Array.from({length:8},(_,i)=>{const a=i*Math.PI/4,w=.33;const pt=(r,d)=>`${(12+r*Math.cos(a+d)).toFixed(1)},${(12+r*Math.sin(a+d)).toFixed(1)}`;return `<polygon points="${pt(7.4,-w)} ${pt(11.6,0)} ${pt(7.4,w)}"/>`}).join('');return `<g fill="${c}" ${o()}>${rays}<circle cx="12" cy="12" r="5.6"/></g><circle cx="12" cy="12" r="2.2" fill="${ICON_OUTLINE}" fill-opacity=".5"/>`},
 frost:(c)=>`<path d="M4.4 12 Q4.4 3.4 12 3.4 Q19.6 3.4 19.6 12 Q19.6 15 17.4 16.6 V19.6 H6.6 V16.6 Q4.4 15 4.4 12 Z" fill="${c}" ${o()}/><circle cx="8.8" cy="11.4" r="2.2" fill="${ICON_OUTLINE}"/><circle cx="15.2" cy="11.4" r="2.2" fill="${ICON_OUTLINE}"/><path d="M12 13.4 L10.8 15.4 H13.2 Z" fill="${ICON_OUTLINE}"/><path d="M9.6 17 V19.6 M12 17 V19.6 M14.4 17 V19.6" fill="none" ${o('stroke-width="1"')}/>`,
 thistle:(c)=>`<path d="M1.8 20.6 L8.6 7.4 L12.2 13.4 L15.4 9 L22.2 20.6 Z" fill="${c}" ${o()}/><path d="M6.4 11.6 L8.6 7.4 L10.8 11.2 L9 10.6 L7.8 12 Z" fill="#fff" ${o('stroke-width="1"')}/>`,
 starlight:(c)=>`<g ${o()} fill="${c}"><path d="M12 2.2 L18.2 10.6 H14.6 L19.6 17 H4.4 L9.4 10.6 H5.8 Z"/><rect x="10.4" y="17" width="3.2" height="4.4"/></g>`,
 shadowbriar:(c)=>`<g ${o()} fill="${c}"><path d="M5.6 21 V9 H4 V4.4 H7.4 V6.6 H9.4 V4.4 H14.6 V6.6 H16.6 V4.4 H20 V9 H18.4 V21 Z"/></g><path d="M12 21 V16.6 Q12 14.2 14 14.2 Q16 14.2 16 16.6 V21" fill="${ICON_OUTLINE}" transform="translate(-2 0)"/><rect x="10.4" y="9.6" width="3.2" height="3.6" rx="1.6" fill="${ICON_OUTLINE}"/>`,
 throne:(c)=>`<path d="M3.4 18.2 L3 7 L8.2 11.6 L12 4 L15.8 11.6 L21 7 L20.6 18.2 Z" fill="${c}" ${o('stroke-width="1.4"')}/><rect x="3" y="18.2" width="18" height="3.2" rx=".8" fill="${c}" ${o('stroke-width="1.4"')}/><circle cx="12" cy="3.4" r="1.5" fill="${c}" ${o('stroke-width="1"')}/><circle cx="3" cy="6.4" r="1.3" fill="${c}" ${o('stroke-width="1"')}/><circle cx="21" cy="6.4" r="1.3" fill="${c}" ${o('stroke-width="1"')}/>`
};
const COLORS={sunlit:'#facc15',frost:'#f4f8fb',thistle:'#fb923c',starlight:'#22a55b',shadowbriar:'#7b93c4',throne:'#e5484d'};
const TAB={1:'#e5484d',2:'#2f6fda',3:'#2fa862'};
const HANDS=(n)=>`
 <path d="M12 98 Q12 70 50 70 Q88 70 88 98 Z" fill="#9aa4b4" stroke="#1b202b" stroke-width="3"/>
 <path d="M28 98 Q28 78 50 78 Q72 78 72 98 Z" fill="${TAB[n]}" stroke="#1b202b" stroke-width="3"/>
 <circle cx="50" cy="52" r="20" fill="#e6b98f" stroke="#1b202b" stroke-width="3"/>
 <path d="M26 50 Q26 14 50 14 Q74 14 74 50 Z" fill="#aab4c4" stroke="#1b202b" stroke-width="3" stroke-linejoin="round"/>
 <path d="M18 50 H82" stroke="#1b202b" stroke-width="3" stroke-linecap="round"/><path d="M18 50 H82" stroke="#aab4c4" stroke-width="1.4" stroke-linecap="round"/>
 <rect x="46" y="40" width="8" height="22" rx="3" fill="#aab4c4" stroke="#1b202b" stroke-width="3"/>
 <circle cx="40" cy="58" r="2.8" fill="#1b202b"/><circle cx="60" cy="58" r="2.8" fill="#1b202b"/>
 <path d="M42 70 Q50 74 58 70" fill="none" stroke="#1b202b" stroke-width="2.6" stroke-linecap="round"/>`;
const DICE={
 M:`<defs><linearGradient id="ftGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe27a"/><stop offset="1" stop-color="#d9a520"/></linearGradient></defs>
 <path d="M24 56 Q2 52 6 12 Q18 30 28 36 Z" fill="#f1ead6" stroke="#2a2418" stroke-width="3" stroke-linejoin="round"/><path d="M76 56 Q98 52 94 12 Q82 30 72 36 Z" fill="#f1ead6" stroke="#2a2418" stroke-width="3" stroke-linejoin="round"/>
 <path d="M22 66 Q20 20 50 18 Q80 20 78 66 L72 80 H28 Z" fill="#7a8398" stroke="#1b202b" stroke-width="3" stroke-linejoin="round"/>
 <rect x="22" y="38" width="56" height="9" rx="2" fill="url(#ftGold)" stroke="#1b202b" stroke-width="3"/>
 <path d="M30 52 H70 V60 Q70 66 62 66 H38 Q30 66 30 60 Z" fill="#12151d" stroke="#1b202b" stroke-width="3" stroke-linejoin="round"/><path d="M36 58 H48 M52 58 H64" stroke="#ffb03a" stroke-width="3" stroke-linecap="round"/>
 <rect x="46" y="30" width="8" height="40" rx="2" fill="#9aa4b4" stroke="#1b202b" stroke-width="3"/>`,
 B:`<path d="M22 10 Q0 50 22 90" fill="none" stroke="#2a1a0c" stroke-width="12" stroke-linecap="round"/><path d="M22 10 Q0 50 22 90" fill="none" stroke="#9a6a3a" stroke-width="6" stroke-linecap="round"/><path d="M22 10 L22 90" stroke="#e8e2d0" stroke-width="2.4" opacity=".8"/>
 <path d="M16 50 H84" stroke="#2a1a0c" stroke-width="8" stroke-linecap="round"/><path d="M16 50 H84" stroke="#c9b28a" stroke-width="3.6" stroke-linecap="round"/><path d="M84 40 L98 50 L84 60 Z" fill="#cfd6e4" stroke="#1b202b" stroke-width="3" stroke-linejoin="round"/>
 <path d="M18 50 L8 40 M24 50 L14 40 M18 50 L8 60 M24 50 L14 60" stroke="#e5484d" stroke-width="3.4" stroke-linecap="round"/>`,
 D:`<path d="M44 52 Q20 30 4 40 Q16 44 12 58 Q22 52 22 66 Q32 56 40 68 Z" fill="#3aa9d9" stroke="#13222b" stroke-width="3" stroke-linejoin="round"/><path d="M12 58 L40 56 M22 66 L40 60" stroke="#13222b" stroke-width="2" opacity=".6"/>
 <path d="M42 90 V66 Q42 44 56 40 Q74 38 78 52 L96 62 L80 68 Q70 66 66 74 V90 Z" fill="#d9a520" stroke="#13222b" stroke-width="3" stroke-linejoin="round"/>
 <path d="M78 52 L98 62 L80 68 Z" fill="#fb923c" stroke="#13222b" stroke-width="3" stroke-linejoin="round"/>
 <path d="M52 42 L48 26 L60 38 L66 22 L68 40" fill="#e8892f" stroke="#13222b" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>
 <circle cx="64" cy="53" r="4" fill="#fff" stroke="#13222b" stroke-width="2"/><circle cx="65" cy="53.4" r="1.8" fill="#13222b"/>`
};

return { CRESTS, COLORS, DICE, HANDS };
})();

const SHIP_ART = (() => {
const o=(x='')=>`stroke="${ICON_OUTLINE}" stroke-width="1.2" stroke-linejoin="round" ${x}`;
const CRESTS={
 sunlit:(c)=>`<rect x="7.4" y="2.6" width="9.2" height="18.8" rx="3.4" fill="${c}" ${o()}/><path d="M7.4 8 H16.6 M7.4 12 H16.6 M7.4 16 H16.6" fill="none" ${o('stroke-width="1"')}/><path d="M7.4 7 L3 11 V17 L7.4 15 M16.6 7 L21 11 V17 L16.6 15" fill="${c}" ${o()}/>`,
 frost:(c)=>`<path d="M9 2.6 H15 V9 L20.4 19.6 Q20.8 21.4 19 21.4 H5 Q3.2 21.4 3.6 19.6 L9 9 Z" fill="${c}" ${o()}/><path d="M6.4 15.4 H17.6" fill="none" ${o('stroke-width="1"')}/><circle cx="10.4" cy="18" r="1" fill="${ICON_OUTLINE}" fill-opacity=".6"/><circle cx="14" cy="17.6" r="1.3" fill="${ICON_OUTLINE}" fill-opacity=".6"/>`,
 thistle:(c)=>`<path d="M8.4 3 H15.6 L19.4 17 H4.6 Z" fill="${c}" fill-opacity=".45" ${o('stroke-width="1"')}/><ellipse cx="12" cy="18.2" rx="8.6" ry="3.2" fill="${c}" ${o()}/><circle cx="9.4" cy="12.4" r="1.2" fill="${c}" ${o('stroke-width="1"')}/><circle cx="14.6" cy="9.4" r="1.2" fill="${c}" ${o('stroke-width="1"')}/><circle cx="12.2" cy="6.2" r="1" fill="${c}" ${o('stroke-width="1"')}/>`,
 starlight:(c)=>`<path d="M9.2 2.6 H14.8 V9.2 H21.4 V14.8 H14.8 V21.4 H9.2 V14.8 H2.6 V9.2 H9.2 Z" fill="${c}" ${o('stroke-width="1.4"')}/>`,
 shadowbriar:(c)=>`<path d="M12 2 L20.4 5 V12 Q20.4 18.6 12 22 Q3.6 18.6 3.6 12 V5 Z" fill="${c}" ${o('stroke-width="1.3"')}/><path d="M12 6.4 L13.6 10.4 L17.8 10.6 L14.5 13.2 L15.6 17.2 L12 14.9 L8.4 17.2 L9.5 13.2 L6.2 10.6 L10.4 10.4 Z" fill="${ICON_OUTLINE}" fill-opacity=".7"/>`,
 throne:(c)=>`<g ${o()} fill="${c}"><rect x="8" y="2.6" width="8" height="10" rx="2.4"/><rect x="5.4" y="9" width="3" height="7.4" rx="1"/><rect x="15.6" y="9" width="3" height="7.4" rx="1"/><rect x="7" y="12" width="10" height="4.6" rx="1.4"/><rect x="10.6" y="16.6" width="2.8" height="3"/><ellipse cx="12" cy="20.4" rx="6" ry="1.6"/></g>`
};
const COLORS={sunlit:'#fb923c',frost:'#4f95e8',thistle:'#facc15',starlight:'#22c58b',shadowbriar:'#e5484d',throne:'#f4f8fb'};
const SK={1:'#e0aa80',2:'#b97a50',3:'#f3c79e'}, HR={1:'#3b2a1e',2:'#111118',3:'#d9a520'};
const bust=(shirt,sk,hr,extra='')=>`
 <path d="M12 98 Q12 70 50 70 Q88 70 88 98 Z" fill="${shirt}" stroke="#14161f" stroke-width="3"/>
 <path d="M30 72 Q50 86 70 72 L70 69 Q50 81 30 69 Z" fill="#1b1b22"/>
 <circle cx="50" cy="48" r="21" fill="${sk}" stroke="#14161f" stroke-width="3"/>
 <path d="M28 46 Q28 20 50 20 Q72 20 72 46 Q60 34 50 36 Q40 34 28 46 Z" fill="${hr}" stroke="#14161f" stroke-width="3" stroke-linejoin="round"/>
 <circle cx="42" cy="50" r="3" fill="#14161f"/><circle cx="58" cy="50" r="3" fill="#14161f"/><path d="M42 61 Q50 67 58 61" fill="none" stroke="#14161f" stroke-width="3" stroke-linecap="round"/>${extra}`;
const HANDS=(n)=>bust('#d4373a',SK[n],HR[n],`<circle cx="68" cy="88" r="5.4" fill="#ffd84a" stroke="#14161f" stroke-width="2"/>`);
const DICE={
 M:bust('#e8b923','#e0aa80','#8a8a96',`<path d="M38 80 H44 M38 85 H44 M38 90 H44" stroke="#14161f" stroke-width="3" stroke-linecap="round"/><circle cx="68" cy="88" r="5.4" fill="#14161f" stroke="#ffd84a" stroke-width="2"/>`),
 B:`<g transform="rotate(35 50 50)"><rect x="44" y="6" width="12" height="62" rx="5" fill="#b9c3d6" stroke="#1b202b" stroke-width="3"/><path d="M36 6 Q36 -2 44 0 L50 12 L56 0 Q64 -2 64 6 Q64 20 50 24 Q36 20 36 6 Z" fill="#b9c3d6" stroke="#1b202b" stroke-width="3" stroke-linejoin="round"/></g>
 <g stroke-linejoin="round"><circle cx="38" cy="66" r="20" fill="#fb923c" stroke="#1b202b" stroke-width="3"/>${Array.from({length:8},(_,i)=>`<rect x="34" y="40" width="8" height="9" rx="2" fill="#fb923c" stroke="#1b202b" stroke-width="3" transform="rotate(${i*45} 38 66)"/>`).join('')}<circle cx="38" cy="66" r="19" fill="#fb923c"/><circle cx="38" cy="66" r="7.5" fill="#1b202b"/></g>`,
 D:`<defs><radialGradient id="shNuc" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#e6f6ff"/><stop offset="1" stop-color="#4f95e8"/></radialGradient></defs>
 <g fill="none" stroke="#1b202b" stroke-width="9"><ellipse cx="50" cy="50" rx="40" ry="14"/><ellipse cx="50" cy="50" rx="40" ry="14" transform="rotate(60 50 50)"/><ellipse cx="50" cy="50" rx="40" ry="14" transform="rotate(-60 50 50)"/></g>
 <g fill="none" stroke="#4f95e8" stroke-width="4.4"><ellipse cx="50" cy="50" rx="40" ry="14"/><ellipse cx="50" cy="50" rx="40" ry="14" transform="rotate(60 50 50)"/><ellipse cx="50" cy="50" rx="40" ry="14" transform="rotate(-60 50 50)"/></g>
 <circle cx="50" cy="50" r="10" fill="url(#shNuc)" stroke="#1b202b" stroke-width="3"/>`
};

return { CRESTS, COLORS, DICE, HANDS };
})();
// Away Teams reuses the Retake the Ship crew faces and dice (same four roles); only the planet crests differ.
const AWAY_ART = (() => {
const o=(x='')=>`stroke="${ICON_OUTLINE}" stroke-width="1.2" stroke-linejoin="round" ${x}`;
const CRESTS={
 sunlit:(c)=>`<circle cx="12" cy="12" r="9.2" fill="${c}" ${o()}/><path d="M6.6 7.4 Q9.8 5.6 11.4 8 Q10.4 10.6 8 11 Q6.2 10 6.6 7.4 Z M13 12.6 Q16.6 11.6 18.4 14.6 Q17 18 14 17.4 Q12.2 15 13 12.6 Z" fill="#2f9a52" ${o('stroke-width="1"')}/>`,
 frost:(c)=>`<circle cx="12" cy="12" r="9.2" fill="${c}" ${o()}/><path d="M5.6 18.4 L10.6 9 L13 13.4 L15 10.6 L18.6 18.4 Z" fill="${ICON_OUTLINE}" fill-opacity=".7"/>`,
 thistle:(c)=>`<circle cx="12" cy="12" r="9.2" fill="${c}" ${o()}/><path d="M5.8 8.6 Q12 20 18.2 8.6 L15.4 10.2 Q12 14.6 8.6 10.2 Z" fill="${ICON_OUTLINE}" fill-opacity=".8"/><path d="M5.8 8.6 L7.6 5.6 M18.2 8.6 L16.4 5.6" fill="none" stroke="${ICON_OUTLINE}" stroke-width="1.6" stroke-linecap="round"/>`,
 starlight:(c)=>`<circle cx="12" cy="12" r="9.2" fill="${c}" ${o()}/><path d="M12 6.8 A5.2 5.2 0 1 1 6.8 12 A3.2 3.2 0 1 1 12 8.8" fill="none" stroke="${ICON_OUTLINE}" stroke-width="1.6" stroke-linecap="round"/>`,
 shadowbriar:(c)=>`<circle cx="12" cy="12" r="9.2" fill="${c}" ${o()}/><path d="M12 5.8 L17.4 17 H6.6 Z" fill="${ICON_OUTLINE}" fill-opacity=".75"/><path d="M12 9.6 L14.2 14.6 H9.8 Z" fill="${c}"/>`,
 throne:(c)=>`<path d="M5.4 17.6 Q2.4 17.6 2.8 14.4 Q3.2 11.8 6 12 Q6.6 8.4 10.4 8.6 Q12.6 5.4 16 7.4 Q19.4 7 20 10.8 Q22.4 11.8 21.4 14.8 Q21 17.6 18.2 17.6 Z" fill="${c}" ${o()}/><path d="M10 17.6 V10.6 H14 V17.6 M11 8 V6 M13 8 V6" fill="none" ${o('stroke-width="1.2"')}/><rect x="11" y="12.4" width="2" height="2.4" fill="${ICON_OUTLINE}"/>`
};
const COLORS={sunlit:'#4f95e8',frost:'#fb923c',thistle:'#e5484d',starlight:'#b072d1',shadowbriar:'#a3c44a',throne:'#f4f8fb'};

return { CRESTS, COLORS, DICE: SHIP_ART.DICE, HANDS: SHIP_ART.HANDS };
})();
const SPACE_ART = (() => {
const o=(x='')=>`stroke="${ICON_OUTLINE}" stroke-width="1.2" stroke-linejoin="round" ${x}`;
const CRESTS={
 sunlit:(c)=>`<path d="M4 20.6 L6.6 9.4 H17.4 L20 20.6 Z" fill="${c}" ${o()}/><rect x="9.4" y="13.6" width="5.2" height="7" rx="1" fill="${ICON_OUTLINE}" fill-opacity=".7"/><path d="M12 2.4 Q16 5.6 13.4 8.6 Q12.6 7.4 12 8.6 Q9.2 6 12 2.4 Z" fill="#ffd84a" ${o('stroke-width="1"')}/>`,
 frost:(c)=>`<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M5 20.6 L9 12 L15 7.4 L19.4 4" stroke="${ICON_OUTLINE}" stroke-width="5"/><path d="M5 20.6 L9 12 L15 7.4 L19.4 4" stroke="${c}" stroke-width="2.6"/></g><g fill="${c}" ${o()}><circle cx="4.4" cy="20.6" r="2.4"/><circle cx="19.6" cy="4" r="2.2"/></g><g fill="${c}" ${o()}><rect x="4" y="15" width="6" height="3.2" rx="1" transform="rotate(-24 7 16.6)"/></g>`,
 thistle:(c)=>`<rect x="3.2" y="6" width="16" height="12.4" rx="2.4" fill="${c}" ${o()}/><rect x="19.2" y="9.4" width="2.2" height="5.6" rx=".8" fill="${c}" ${o()}/><path d="M12.6 8.2 L8.8 13.2 H11.8 L10.6 16.6 L15 11.2 H12 Z" fill="${ICON_OUTLINE}" fill-opacity=".8"/>`,
 starlight:(c)=>`<rect x="9.6" y="1.8" width="4.8" height="3" rx="1" fill="${c}" ${o()}/><rect x="6.6" y="4.4" width="10.8" height="17.4" rx="5" fill="${c}" ${o()}/><path d="M9.4 11.4 H14.6 M12 8.8 V14" fill="none" stroke="${ICON_OUTLINE}" stroke-width="1.8" stroke-linecap="round"/><rect x="8.6" y="16.4" width="6.8" height="2.4" rx="1.2" fill="${ICON_OUTLINE}" fill-opacity=".5"/>`,
 shadowbriar:(c)=>`<path d="M6.4 3 H17.6 L16 11 H8 Z" fill="${c}" ${o()}/><path d="M9 11 L7 16.6 H17 L15 11" fill="${c}" ${o()}/><path d="M8.4 17.6 Q9.4 20 10.4 17.6 Q12 22.6 13.6 17.6 Q14.6 20 15.6 17.6 Z" fill="#ffb03a" ${o('stroke-width="1"')}/>`,
 throne:(c)=>`<g fill="none"><circle cx="12" cy="12" r="8.6" stroke="${ICON_OUTLINE}" stroke-width="4.4"/><circle cx="12" cy="12" r="8.6" stroke="${c}" stroke-width="2.2"/><circle cx="12" cy="12" r="4" stroke="${ICON_OUTLINE}" stroke-width="3.4"/><circle cx="12" cy="12" r="4" stroke="${c}" stroke-width="1.4"/></g><circle cx="12" cy="12" r="1.4" fill="${c}"/>`
};
const COLORS={sunlit:'#fb923c',frost:'#4f95e8',thistle:'#facc15',starlight:'#22c58b',shadowbriar:'#e5484d',throne:'#b072d1'};
const lump=(cx,cy,r)=>`<path d="M${cx-r} ${cy} L${cx-r*.7} ${cy-r*.8} L${cx} ${cy-r} L${cx+r*.8} ${cy-r*.6} L${cx+r} ${cy+r*.2} L${cx+r*.6} ${cy+r*.8} L${cx-r*.3} ${cy+r} Z" fill="#8d8f9c" stroke="#1b1d26" stroke-width="3" stroke-linejoin="round"/><circle cx="${cx-r*.25}" cy="${cy-r*.2}" r="${r*.18}" fill="#c0643a"/><circle cx="${cx+r*.35}" cy="${cy+r*.25}" r="${r*.14}" fill="#c0643a"/><circle cx="${cx+r*.2}" cy="${cy-r*.45}" r="${r*.1}" fill="#c0643a"/>`;
const HANDS=(n)=>n===1?lump(50,52,30):n===2?lump(34,56,22)+lump(66,46,24):lump(50,30,20)+lump(28,66,22)+lump(72,66,22);
const DICE={
 M:`<defs><linearGradient id="spPl" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#9fb4d4"/></linearGradient></defs><path d="M20 38 L34 16 H66 L80 38 L50 86 Z" fill="url(#spPl)" stroke="#1b2033" stroke-width="3" stroke-linejoin="round"/><path d="M20 38 H80 M34 16 L42 38 L50 86 L58 38 L66 16 M42 38 L50 16 L58 38" fill="none" stroke="#1b2033" stroke-width="2.4" stroke-linejoin="round"/>`,
 B:`<path d="M14 66 L28 34 H72 L86 66 Z" fill="#c4d6c9" stroke="#1b2a22" stroke-width="3" stroke-linejoin="round"/><path d="M14 66 H86 V80 H14 Z" fill="#8aa596" stroke="#1b2a22" stroke-width="3" stroke-linejoin="round"/><path d="M34 42 H58" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".8"/>`,
 D:`<g stroke="#0e1a3a" stroke-width="3" stroke-linejoin="round"><path d="M30 88 L22 52 L36 30 L50 52 L44 88 Z" fill="#3b78e0"/><path d="M50 88 L50 40 L64 14 L78 44 L74 88 Z" fill="#2c5fc4"/><path d="M62 88 L70 62 L86 56 L90 88 Z" fill="#4f95e8"/></g><path d="M36 30 L36 70 M64 14 L64 60" stroke="#bfd8ff" stroke-width="3" stroke-linecap="round" opacity=".7"/>`
};

return { CRESTS, COLORS, DICE, HANDS };
})();

const THEMES = {
  fae: {
    title: 'Age of Fae',
    intro: 'Six Fae Courts are fighting over a fading wood. Roll your sprites, moonbeams, dragonflies and Monarchs, claim the Courts\' holdings, and lock whole Courts before your rivals steal them.',
    words: { N: 'Sprite', Np: 'Sprites', M: 'Monarch', B: 'Moonbeam', D: 'Dragonfly', Mp: 'Monarchs', Bp: 'Moonbeams', Dp: 'Dragonflies' },
    rules: { gale: 'Gale Strike', hunt: 'Wild Hunt', siege: 'Thorn Siege', overgrown: 'Overgrown', misdirection: 'Misdirection' },
  },
  pirate: {
    title: 'Age of Sail',
    intro: 'Six rival fleets and ports are ripe for plunder. Muster deckhands, cannons and grappling hooks under your captain, take a prize, and watch your back: your rivals are coming to take it from you.',
    words: { N: 'Deckhand', Np: 'Deckhands', M: 'Captain', B: 'Cannon', D: 'Grappling Hook', Mp: 'Captains', Bp: 'Cannons', Dp: 'Grappling Hooks' },
    rules: { gale: 'Broadside', hunt: 'The Chase', siege: 'Blockade', overgrown: 'Shipwrecked', misdirection: 'False Flag' },
    art: { M: PIRATE_ART.DICE.M, B: PIRATE_ART.DICE.B, D: PIRATE_ART.DICE.D },
    number: (n) => PIRATE_ART.HANDS(n),
    colors: { sunlit: '#facc15', frost: '#f4f8fb', thistle: '#e5484d', starlight: '#7b93c4', shadowbriar: '#b072d1', throne: '#22a55b' },
    crests: { sunlit: PIRATE_ART.CRESTS.treasure, frost: PIRATE_ART.CRESTS.ship, thistle: PIRATE_ART.CRESTS.swords, starlight: PIRATE_ART.CRESTS.wheel, shadowbriar: PIRATE_ART.CRESTS.bottle, throne: PIRATE_ART.CRESTS.crown },
    clans: { sunlit: 'Treasure Fleet', frost: 'Sea Dogs', thistle: 'Crimson Corsairs', starlight: 'Trade Company', shadowbriar: "Smuggler's Cove", throne: 'Royal Armada' },
    cards: { 3: 'Escort Brig', 1: 'Silver Sloop', 2: 'El Dorado Fort', 4: "Siren's Point", 6: "Kraken's Watch", 5: 'Cutlass Cay', 9: 'Tortuga Keep', 8: 'Sanctuary Galleon', 7: 'Shipwreck Shoals', 10: "Governor's Harbor", 11: 'Spice Warehouse', 13: 'Rumrunner Reef', 12: 'Driftwood Cay', 14: 'Fortress Sovereign' },
    tactics: { wild: 'All Hands', queen: 'Double Shot', pixie: 'Lucky Doubloon', sidestep: 'Boarding Swing', rekindle: 'Overboard Rescue', hollow: "Davy Jones' Ward" },
  },
  fleet: {
    title: 'Age of Fleets',
    intro: 'The solar system is carved into six fleets, and every station, dock and refinery is up for grabs. Throw marines, railguns, recon skiffs and your admiral to seize each position, then lock down a whole fleet.',
    words: { N: 'Marine', Np: 'Marines', M: 'Fleet Admiral', B: 'Railgun', D: 'Recon Skiff', Mp: 'Fleet Admirals', Bp: 'Railguns', Dp: 'Recon Skiffs' },
    rules: { gale: 'Alpha Strike', hunt: 'Fleet Sweep', siege: 'Blockade', overgrown: 'Derelict', misdirection: 'Decoy' },
    art: { M: FLEET_ART.DICE.M, B: FLEET_ART.DICE.B, D: FLEET_ART.DICE.D },
    number: (n) => FLEET_ART.HANDS(n),
    colors: FLEET_ART.COLORS,
    crests: FLEET_ART.CRESTS,
    clans: { sunlit: 'Terran Hegemony', frost: 'Outer Rim Armada', thistle: 'Jovian Syndicate', starlight: 'Martian Republic', shadowbriar: 'Belt Mining Coalition', throne: 'Sol Central Command' },
    cards: { 3: 'Luna Relay', 1: 'Valkyrie Dock', 2: 'New Geneva Citadel', 4: 'Triton Outpost', 6: 'Enceladus Spire', 5: 'Titan Foundry', 9: 'Ganymede Gate', 8: 'Aegis Belt', 7: 'Europa Array', 10: 'Tharsis Bastion', 11: 'Phobos Shipyards', 13: 'Ceres Refinery', 12: 'Vesta Garrison', 14: 'Olympus Flagship' },
    tactics: { wild: 'Hard Reset', queen: 'Double Burn', pixie: 'Course Correction', sidestep: 'Flanking Maneuver', rekindle: 'Rescue Beacon', hollow: 'Point Defense Grid' },
  },
  cyber: {
    title: 'Age of Chrome',
    intro: "Six megacorps and gangs hold the city's vaults and servers. Send your netrunners, breach ICE, line up a getaway rig and call your fixer to crack one target at a time, before the other crews beat you to it.",
    words: { N: 'Netrunner', Np: 'Netrunners', M: 'Fixer', B: 'Breach ICE', D: 'Getaway Rig', Mp: 'Fixers', Bp: 'Breach ICE', Dp: 'Getaway Rigs' },
    rules: { gale: 'Zero-Day', hunt: 'Daisy Chain', siege: 'Lockdown', overgrown: 'Blacked Out', misdirection: 'Decoy Signal' },
    art: { M: CYBER_ART.DICE.M, B: CYBER_ART.DICE.B, D: CYBER_ART.DICE.D },
    number: (n) => CYBER_ART.HANDS(n),
    colors: CYBER_ART.COLORS,
    crests: CYBER_ART.CRESTS,
    clans: { sunlit: 'Apex Security', frost: 'Ghost Collective', thistle: 'Kurosawa Heavy', starlight: 'Biodyne Corp', shadowbriar: 'Neon Slums', throne: 'Orbital Zaibatsu' },
    cards: { 3: 'Precinct 9', 1: 'Drone Bay 12', 2: 'The Black Vault', 4: 'Zero-Day Cache', 6: 'Data Haven', 5: 'Undercity Node', 9: 'Launchpad 04', 8: 'Panopticon Grid', 7: 'Mecha Foundry', 10: 'Gene-Vault', 11: 'Synth-Lab Nexus', 13: 'Chrome Clinic', 12: 'Night Market', 14: 'Aether Mainframe' },
    tactics: { wild: 'Full Reboot', queen: 'Dual Exploit', pixie: 'Lucky Packet', sidestep: 'Side Channel', rekindle: 'Restore Backup', hollow: 'Black ICE' },
  },
  fantasy: {
    title: 'Age of Crowns',
    intro: 'Six realms stand against each other, and every keep and citadel is worth taking. Send footmen, rangers and griffins behind your warlord, storm the walls, and hold a whole realm before the siege turns on you.',
    words: { N: 'Footman', Np: 'Footmen', M: 'Warlord', B: 'Ranger', D: 'Griffin', Mp: 'Warlords', Bp: 'Rangers', Dp: 'Griffins' },
    rules: { gale: 'Lightning Assault', hunt: 'Pursuit', siege: 'Siege', overgrown: 'Ruined', misdirection: 'Feint' },
    art: { M: FANTASY_ART.DICE.M, B: FANTASY_ART.DICE.B, D: FANTASY_ART.DICE.D },
    number: (n) => FANTASY_ART.HANDS(n),
    colors: FANTASY_ART.COLORS,
    crests: FANTASY_ART.CRESTS,
    clans: { sunlit: 'Suncrest Empire', frost: 'Ashen Wastes', thistle: 'Ironpeak Clans', starlight: 'Emerald Wood', shadowbriar: 'Borderland Barony', throne: 'High Crown' },
    cards: { 3: 'Vanguard Post', 1: 'Sunstone Tower', 2: 'Grand Cathedral', 4: 'Skullcrag', 6: 'Obsidian Keep', 5: 'Cinder Outpost', 9: 'Deepforge Gate', 8: 'Golden Bastion', 7: 'Anvil Hall', 10: 'Elderwood Hold', 11: 'Starfall Sanctum', 13: 'Millbrook Keep', 12: 'Stonebridge Watch', 14: 'Dragonspire Citadel' },
    tactics: { wild: 'War Horn', queen: 'Twin Banners', pixie: 'Lucky Arrow', sidestep: 'Flanking March', rekindle: 'Rally the Fallen', hollow: 'Shield Wall' },
  },
  ship: {
    title: 'Age of Warp',
    intro: 'A virus has taken the ship, and your teams must win it back section by section. Security, engineering, science and command each take a post, and a fully recovered department is locked for good.',
    words: { N: 'Security', Np: 'Security', M: 'Command', B: 'Engineering', D: 'Science', Mp: 'Command', Bp: 'Engineering', Dp: 'Science' },
    rules: { gale: 'Override', hunt: 'Section Sweep', siege: 'Infection', overgrown: 'Quarantined', misdirection: 'Diversion' },
    art: { M: SHIP_ART.DICE.M, B: SHIP_ART.DICE.B, D: SHIP_ART.DICE.D },
    number: (n) => SHIP_ART.HANDS(n),
    colors: SHIP_ART.COLORS,
    crests: SHIP_ART.CRESTS,
    clans: { sunlit: 'Engineering', frost: 'Science', thistle: 'Operations', starlight: 'Medical', shadowbriar: 'Security', throne: 'Bridge' },
    cards: { 3: 'Maintenance', 1: 'Life Support', 2: 'Warp Core', 4: 'Laboratories', 6: 'Stellar Cartography', 5: 'Astrometrics', 9: 'Transporter Rooms', 8: 'Shuttlebay', 7: 'Computer Core', 10: 'Counselor\'s Office', 11: 'Sickbay', 13: 'Brig', 12: 'Armory', 14: 'Battle Bridge' },
    tactics: { wild: 'Reboot', queen: 'Dual Reroute', pixie: 'Quick Patch', sidestep: 'Side Door', rekindle: 'Restore from Backup', hollow: 'Force Field' },
  },
  away: {
    title: 'Age of Assimilation',
    intro: 'The Borg have assimilated whole planets. Send away teams of security, engineering, science and command down to retake each city, and liberate a whole planet before a rival task force gets there first.',
    words: { N: 'Security', Np: 'Security', M: 'Command', B: 'Engineering', D: 'Science', Mp: 'Command', Bp: 'Engineering', Dp: 'Science' },
    rules: { gale: 'Decisive Strike', hunt: 'Liberation Chain', siege: 'Assimilation', overgrown: 'Assimilated', misdirection: 'Subspace Decoy' },
    art: { M: AWAY_ART.DICE.M, B: AWAY_ART.DICE.B, D: AWAY_ART.DICE.D },
    number: (n) => AWAY_ART.HANDS(n),
    colors: AWAY_ART.COLORS,
    crests: AWAY_ART.CRESTS,
    clans: { sunlit: 'Earth', frost: 'Vulcan', thistle: 'Qo\'noS', starlight: 'Bajor', shadowbriar: 'Cardassia Prime', throne: 'Ardana' },
    cards: { 3: 'La Barre', 1: 'Paris', 2: 'San Francisco', 4: 'T\'Paal', 6: 'Vulcana Regar', 5: 'ShiKahr', 9: 'Quin\'lat', 8: 'Tong Vey', 7: 'First City', 10: 'Dahkur City', 11: 'Bajor City', 13: 'Lakat', 12: 'Lakarian City', 14: 'Stratos' },
    tactics: { wild: 'Re-Transport', queen: 'Dual Scan', pixie: 'Quick Scan', sidestep: 'Split the Team', rekindle: 'Emergency Beam-Out', hollow: 'Shields Up' },
  },
  space: {
    title: 'Age of Engineers',
    intro: 'Your crew is stranded in an asteroid field with a dying ship. Mine iron, nickel, cobalt and platinum, build the machines that keep you alive, and grind your rivals\' parts if you have to. Finish a whole machine and it is locked down for good.',
    words: { N: 'Iron', Np: 'Iron', M: 'Platinum', B: 'Nickel', D: 'Cobalt', Mp: 'Platinum', Bp: 'Nickel', Dp: 'Cobalt' },
    rules: { gale: 'Blueprint Build', hunt: 'Assembly Line', siege: 'Meteor Shower', overgrown: 'Wreckage', misdirection: 'Decoy' },
    art: { M: SPACE_ART.DICE.M, B: SPACE_ART.DICE.B, D: SPACE_ART.DICE.D },
    number: (n) => SPACE_ART.HANDS(n),
    colors: SPACE_ART.COLORS,
    crests: SPACE_ART.CRESTS,
    clans: { sunlit: 'Refinery', frost: 'Assembler', thistle: 'Power Plant', starlight: 'Life Support', shadowbriar: 'Propulsion', throne: 'Jump Drive' },
    cards: { 3: 'Steel Plate', 1: 'Motor', 2: 'Large Steel Tube', 4: 'Interior Plate', 6: 'Construction Component', 5: 'Display', 9: 'Solar Cell', 8: 'Power Cell', 7: 'Reactor Component', 10: 'Detector Component', 11: 'Medical Component', 13: 'Girder', 12: 'Thruster Component', 14: 'Gravity Component' },
    tactics: { wild: 'Resurvey', queen: 'Double Scan', pixie: 'Ore Detector', sidestep: 'Parallel Build', rekindle: 'Salvage', hollow: 'Auto-Turret' },
  },
};
const T = THEMES[THEME_ID];
const W = T.words, R = T.rules;
// Slots in the generic How to play and quick reference text, e.g. "{Monarch}": filled from the active theme so the text is written once.
const SLOTS = { Monarch: W.M, Moonbeam: W.B, Dragonfly: W.D, 'Number die': W.N, 'Number dice': W.Np, 'Gale Strike': R.gale, 'Wild Hunt': R.hunt, 'Thorn Siege': R.siege, Overgrown: R.overgrown, Misdirection: R.misdirection };
const fillSlots = (text) => text.replace(/\{([^}]+)\}/g, (m, k) => (k in SLOTS ? SLOTS[k] : m));
// Rename in place: names are cosmetic (the engine only uses ids), so saved games and bots are unaffected.
if (T.cards) fae.CARDS.forEach((c) => { if (T.cards[c.id]) c.name = T.cards[c.id]; });
if (T.clans) Object.keys(T.clans).forEach((k) => { fae.CLANS[k].name = T.clans[k]; });
if (T.tactics) fae.TACTICS.forEach((t) => { if (T.tactics[t.id]) t.name = T.tactics[t.id]; });
if (T.colors) Object.assign(CLAN_COLORS, T.colors);
document.documentElement.dataset.theme = THEME_ID; // the stylesheet's per-theme background hangs off this
// The six symbol pictures (Queue #24, art from reference/dice-*-simple.svg), each drawn on a 100x100 board with its own gradients.
// They are only ever used as image data (CSS backgrounds below), so the gradient ids of one never collide with another's.
const ART = {
  M: `<defs><linearGradient id="crGold" x1="0%" y1="0%" x2="100%" y2="0%"><stop offset="0%" stop-color="#e29a08"/><stop offset="30%" stop-color="#ffd84a"/><stop offset="55%" stop-color="#ffbf1a"/><stop offset="100%" stop-color="#d98a06"/></linearGradient><linearGradient id="crBack" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#e0a020"/><stop offset="100%" stop-color="#b8740a"/></linearGradient><radialGradient id="crOrb" cx="36%" cy="30%" r="65%"><stop offset="0%" stop-color="#fffbe0"/><stop offset="45%" stop-color="#ffd83a"/><stop offset="100%" stop-color="#d98a06"/></radialGradient><radialGradient id="crEm" cx="35%" cy="32%" r="68%"><stop offset="0%" stop-color="#52d6a6"/><stop offset="100%" stop-color="#066e4b"/></radialGradient><radialGradient id="crRuby" cx="35%" cy="32%" r="68%"><stop offset="0%" stop-color="#ff6a6a"/><stop offset="100%" stop-color="#a30000"/></radialGradient></defs><g stroke="#6b3a00" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M 16.5 39.5 C 22 37.5 26.8 28 28.5 16.5 L 32 16.5 C 34.5 28.5 40.5 36.8 49.5 37.2 C 58.5 36.8 64.5 28.5 67 16.5 L 70.5 16.5 C 72.2 28 77 37.5 82.5 39.5 L 79 56 L 20 56 Z" fill="url(#crBack)"/><circle cx="30.2" cy="11.2" r="5.5" fill="url(#crOrb)"/><circle cx="68.8" cy="11.2" r="5.5" fill="url(#crOrb)"/><path d="M 8.5 23 L 12.6 23 C 15.8 39.2 20.2 52 29.2 52 C 38.5 52 43.8 39.8 47 26.5 L 52 26.5 C 55.2 39.8 60.5 52 69.8 52 C 78.8 52 83.2 39.2 86.4 23 L 90.5 23 L 81.8 75.5 C 74.5 81.8 62.5 84.5 49.5 84.5 C 36.5 84.5 24.5 81.8 17.2 75.5 Z" fill="url(#crGold)"/><ellipse cx="10.2" cy="17.2" rx="4.8" ry="6.2" transform="rotate(-10 10.2 17.2)" fill="url(#crOrb)"/><circle cx="49.5" cy="20.4" r="6.3" fill="url(#crOrb)"/><ellipse cx="88.8" cy="17.2" rx="4.8" ry="6.2" transform="rotate(10 88.8 17.2)" fill="url(#crOrb)"/><path d="M 15.8 74.8 C 24.5 81.8 37.2 84.4 49.5 84.4 C 61.8 84.4 74.5 81.8 83.2 74.8 L 83.2 83.2 C 74.5 90.2 61.8 93.2 49.5 93.2 C 37.2 93.2 24.5 90.2 15.8 83.2 Z" fill="url(#crGold)"/><ellipse cx="25" cy="64" rx="5.5" ry="8" fill="url(#crRuby)" stroke-width="1.6"/><ellipse cx="49.5" cy="66" rx="8" ry="10" fill="url(#crEm)" stroke-width="1.6"/><ellipse cx="74" cy="64" rx="5.5" ry="8" fill="url(#crRuby)" stroke-width="1.6"/></g>`,
  B: `<defs><radialGradient id="mnBody" cx="28%" cy="32%" r="72%"><stop offset="0%" stop-color="#fff59a"/><stop offset="60%" stop-color="#f7cf3a"/><stop offset="100%" stop-color="#e3a01a"/></radialGradient></defs><path d="M 48.5 3.8 C 49.8 3.6 50.4 4.8 49.4 6.2 C 38.5 19.2 35.8 34.5 43.2 45.5 C 45.6 49.0 49.2 50.0 52.5 50.6 C 54.4 51.0 54.8 53.6 53.2 55.8 C 51.8 57.6 50.2 58.6 48.2 59.0 C 49.4 60.4 49.4 62.0 48.0 63.2 C 49.6 64.4 49.5 66.2 48.2 67.4 C 57.2 75.5 74.5 77.2 92.8 70.6 C 94.6 70.0 95.8 71.2 94.8 72.8 C 85.2 87.2 68.5 95.2 50.2 94.5 C 23.2 93.4 3.5 71.0 5.2 44.2 C 6.8 21.5 24.8 6.8 48.5 3.8 Z" fill="url(#mnBody)" stroke="#7a4a05" stroke-width="2.2" stroke-linejoin="round"/><path d="M 21 45 C 25 40 33 40 38 44" fill="none" stroke="#7a4a05" stroke-width="2" stroke-linecap="round"/><ellipse cx="30.5" cy="48.5" rx="3.4" ry="3.1" fill="#3a1d08"/><circle cx="29.2" cy="47.3" r="1" fill="#fff"/><path d="M 37.5 62 C 41 64.5 45.5 64.3 48.5 62.2" fill="none" stroke="#7a4a05" stroke-width="2" stroke-linecap="round"/>`,
  D: `<defs><linearGradient id="dfWU" x1="100%" y1="100%" x2="0%" y2="0%"><stop offset="0%" stop-color="#1f7fb5"/><stop offset="55%" stop-color="#4fc3d9"/><stop offset="100%" stop-color="#9be0a8"/></linearGradient><linearGradient id="dfWL" x1="100%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="#2b6fb0"/><stop offset="55%" stop-color="#6fb4ec"/><stop offset="100%" stop-color="#c4b0e6"/></linearGradient><radialGradient id="dfHead" cx="50%" cy="35%" r="62%"><stop offset="0%" stop-color="#5da8db"/><stop offset="100%" stop-color="#1b4f78"/></radialGradient><linearGradient id="dfTeal" x1="0%" y1="0%" x2="100%" y2="0%"><stop offset="0%" stop-color="#1d6672"/><stop offset="50%" stop-color="#4fb3c0"/><stop offset="100%" stop-color="#1d6672"/></linearGradient><linearGradient id="dfBronze" x1="0%" y1="0%" x2="100%" y2="0%"><stop offset="0%" stop-color="#7a5528"/><stop offset="50%" stop-color="#d9a45a"/><stop offset="100%" stop-color="#7a5528"/></linearGradient><radialGradient id="dfGold" cx="38%" cy="32%" r="65%"><stop offset="0%" stop-color="#fff099"/><stop offset="60%" stop-color="#f7b731"/><stop offset="100%" stop-color="#a86808"/></radialGradient></defs><g stroke="#1a3b52" stroke-width="1.6" stroke-linejoin="round"><path d="M 45 38 C 33 27 14 15 5 16 C 2 16 4 25 13 32 C 22 38 34 41 45 41 Z" fill="url(#dfWU)"/><path d="M 55 38 C 67 27 86 15 95 16 C 98 16 96 25 87 32 C 78 38 66 41 55 41 Z" fill="url(#dfWU)"/><path d="M 45 42 C 33 41 15 38 7 41 C 2 43 5 50 14 54 C 25 58 37 56 45 45 Z" fill="url(#dfWL)"/><path d="M 55 42 C 67 41 85 38 93 41 C 98 43 95 50 86 54 C 75 58 63 56 55 45 Z" fill="url(#dfWL)"/></g><g fill="none" stroke="#1a3b52" stroke-width="1.1" stroke-linecap="round" opacity="0.75"><path d="M 44 39.5 C 31 30 16 20 6 17.5"/><path d="M 56 39.5 C 69 30 84 20 94 17.5"/><path d="M 44 43 C 31 43 17 42 8 43.5"/><path d="M 56 43 C 69 43 83 42 92 43.5"/></g><g stroke="#2a1d10" stroke-width="1"><path d="M 45.5 45 L 54.5 45 L 54 55 L 46 55 Z" fill="url(#dfBronze)"/><path d="M 46 55 L 54 55 L 53.4 65 L 46.6 65 Z" fill="url(#dfTeal)"/><path d="M 46.6 65 L 53.4 65 L 52.8 75 L 47.2 75 Z" fill="url(#dfBronze)"/><path d="M 47.2 75 L 52.8 75 L 52.2 85 L 47.8 85 Z" fill="url(#dfTeal)"/><path d="M 47.8 85 L 52.2 85 L 50 94 Z" fill="url(#dfBronze)"/></g><path d="M 44.5 34 C 47 32.5 53 32.5 55.5 34 C 57 38 56.5 44 53.5 46.5 L 46.5 46.5 C 43.5 44 43 38 44.5 34 Z" fill="url(#dfBronze)" stroke="#2a1d10" stroke-width="1.1"/><g fill="none" stroke="#1a2024" stroke-width="1.4" stroke-linecap="round"><path d="M 47 25 C 46.5 20 44 17 40 15"/><path d="M 53 25 C 53.5 20 56 17 60 15"/></g><circle cx="39.5" cy="14.6" r="2.4" fill="url(#dfGold)" stroke="#7a4b04" stroke-width="0.6"/><circle cx="60.5" cy="14.6" r="2.4" fill="url(#dfGold)" stroke="#7a4b04" stroke-width="0.6"/><path d="M 42 28 C 44 23.5 56 23.5 58 28 C 59.5 31.5 57.5 34.5 53.5 35 L 46.5 35 C 42.5 34.5 40.5 31.5 42 28 Z" fill="url(#dfHead)" stroke="#102d45" stroke-width="1"/>`,
  // Sprite 2 is the base fairy (pink hair, purple suit, medium-brown skin below); 1 and 3 recolour its hair, suit and skin.
  S: `<defs><linearGradient id="fyWing" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#8be8e0"/><stop offset="55%" stop-color="#b9dcff"/><stop offset="100%" stop-color="#f1b4ec"/></linearGradient><linearGradient id="fyHair" x1="20%" y1="0%" x2="80%" y2="100%"><stop offset="0%" stop-color="#f257bc"/><stop offset="100%" stop-color="#a81b74"/></linearGradient><linearGradient id="fySuit" x1="30%" y1="0%" x2="70%" y2="100%"><stop offset="0%" stop-color="#a533eb"/><stop offset="100%" stop-color="#c8169e"/></linearGradient><linearGradient id="fyStar" x1="20%" y1="10%" x2="80%" y2="90%"><stop offset="0%" stop-color="#fff46b"/><stop offset="100%" stop-color="#f0a800"/></linearGradient></defs><g stroke="#3d1a4a" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"><path d="M 43 32 C 29 19 6 15 3 24 C 0 33 17 42 36 45 Z" fill="url(#fyWing)"/><path d="M 38 43 C 23 45 10 54 14 63 C 18 70 33 63 42 54 Z" fill="url(#fyWing)"/><path d="M 56 32 C 70 19 93 15 96 24 C 99 33 82 42 63 45 Z" fill="url(#fyWing)"/><path d="M 61 43 C 76 45 89 54 85 63 C 81 70 66 63 57 54 Z" fill="url(#fyWing)"/><path d="M 39 7 C 33 7 31 12 27 13 C 25.5 13.3 25.5 11.5 25.2 10.6 C 24 11.5 23.5 13 22.2 13 C 19.5 13 16.5 12.2 15.5 15.5 C 17.5 14 20 15.2 22 17.5 C 25.5 21.5 33 22.5 38 18 Z" fill="url(#fyHair)"/><path d="M 54 50 L 61 50 L 61 65 C 61 68 59.5 70 57 70.5 L 41 73.5 L 36.5 72.5 C 34.5 71.5 34.2 69.2 35.8 68.2 L 41 66.5 L 52.5 63.5 L 49 54 Z" fill="#eebd90"/><path d="M 38.5 51 L 37.5 68 L 36 86 L 35.2 91.5 C 35 93.8 36 95.2 38.2 95.5 C 40.2 95.8 41.2 94.6 40.9 92.2 L 40.3 87 L 45.2 68.5 L 49.5 55 Z" fill="#f3c79e"/><path d="M 33.5 34 L 22 49 C 20.8 50.5 19.5 51 17.5 51 L 12 51 C 10.2 51 9 52 9.2 53 C 10.5 53.2 11.8 53 12.8 52.8 C 11.8 53.6 10.8 54.4 11.2 55.3 C 12.4 55.3 13.8 54.3 14.8 53.5 L 16.5 53.5 C 15.2 54.5 14 55.2 14.3 56.2 C 15.6 56.5 17.5 55.5 19.5 55.5 C 21.8 55.5 23.5 54.5 25.5 52.2 L 38.5 39 Z" fill="#f3c79e"/><path d="M 64.5 34 L 71 42 L 78.5 36.5 C 80 35 81.5 34 83.2 34.5 L 85.8 35.5 C 86.8 36 86.5 37.2 85.3 37.3 L 86.4 38 C 87.2 38.6 86.8 39.7 85.5 39.7 L 86 40.4 C 86.6 41 86 42 84.5 41.8 L 81.8 41.2 L 73 48.5 C 71 50 68.5 49.8 66.8 47.8 L 59.5 39 Z" fill="#f3c79e"/><path d="M 45.5 25 L 45.5 30.5 C 43 31 40 31.2 38.5 31.2 L 49.5 37.5 L 60.5 31.2 C 59 31.2 56 31 53.5 30.5 L 53.5 25 Z" fill="#f3c79e"/><path d="M 39.5 30.5 C 36 30.5 34 32.5 32.3 35.2 L 38.3 40.5 L 38.3 52.2 L 48.2 57.5 C 49.2 58 50.2 58 51.2 57.5 L 60.5 52.2 L 60.5 40.5 L 66.2 35.2 C 64.5 32.5 62.5 30.5 59.2 30.5 C 57.5 34.2 53.8 36 49.5 36 C 45.2 36 41.5 34.2 39.5 30.5 Z" fill="url(#fySuit)"/><line x1="81.2" y1="47.2" x2="88.8" y2="16.2" stroke-width="2.6"/><line x1="81.2" y1="47.2" x2="88.8" y2="16.2" stroke="#8a5a36" stroke-width="1.1"/><polygon points="90.1,5.5 91.9,11.6 98,12.2 92.9,15.8 94.4,21.8 89.2,18.4 83.4,21 85.4,14.8 81.2,10.4 87.6,10.8" fill="url(#fyStar)"/><path d="M 38.5 14 C 38.5 7 60.1 7 60.1 14 L 60.1 18.5 C 60.1 24.8 55.2 28.5 49.3 28.5 C 43.4 28.5 38.5 24.8 38.5 18.5 Z" fill="#f3c79e"/><path d="M 38.4 18.8 C 36.5 14.5 36.8 8.5 41.5 5.2 C 44.8 2.8 49.2 2.4 51.3 4.0 C 53.5 2.4 57.5 3.2 59.8 6.5 C 62.2 10.0 61.8 15.2 60.2 18.8 C 59.6 16.5 59.2 14.8 58.6 13.8 C 55.5 13.0 52.8 11.4 51.2 9.5 C 48.2 11.8 43.8 13.2 39.8 14.2 C 39.2 15.2 38.8 16.8 38.4 18.8 Z" fill="url(#fyHair)"/></g><circle cx="44.4" cy="17.6" r="1.5" fill="#2a1630"/><circle cx="54.2" cy="17.6" r="1.5" fill="#2a1630"/><path d="M 46 22.6 Q 49.3 24.6 52.6 22.6" fill="none" stroke="#a8403c" stroke-width="1.2" stroke-linecap="round"/>`,
};
if (T.art) Object.assign(ART, T.art); // a theme's dice faces replace Monarch / Moonbeam / Dragonfly
const SPRITE_BASE = { hairA: '#f257bc', hairB: '#a81b74', suitA: '#a533eb', suitB: '#c8169e', skinA: '#f3c79e', skinB: '#eebd90' };
const SPRITE_LOOKS = {
  1: { hairA: '#3b3b4a', hairB: '#111118', suitA: '#4f95e8', suitB: '#2456b0', skinA: '#e0aa80', skinB: '#d29a70' }, // black hair, blue dress, tan skin
  2: { hairA: '#f257bc', hairB: '#a81b74', suitA: '#a533eb', suitB: '#c8169e', skinA: '#b97a50', skinB: '#aa6c44' }, // as drawn, medium-brown skin
  3: { hairA: '#ffe27a', hairB: '#d9a520', suitA: '#4fc27a', suitB: '#1f8a52', skinA: '#f3c79e', skinB: '#eebd90' }, // blonde hair, green dress, light skin
};
// Each colour is swapped through one distinct placeholder first, so a new colour can never be mistaken for one still to be replaced.
const spriteArt = (n) => Object.keys(SPRITE_BASE).reduce((s, k, i) => s.split(SPRITE_BASE[k]).join(`@@${i}@@`), ART.S)
  .replace(/@@(\d)@@/g, (_, i) => SPRITE_LOOKS[n][Object.keys(SPRITE_BASE)[i]]);
const numberArt = (n) => (T.number ? T.number(n) : spriteArt(n)); // the numbered die: Fae sprites unless the theme draws its own
const artUri = (inner) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${inner}</svg>`)}")`;
// A symbol as a small picture in text (lines, tiles, steal badge). The rules for .k-* are written into the page once, below.
const iconSvg = (key) => `<span class="symimg k-${key}" aria-hidden="true"></span>`;
const SYMBOLS = { M: { html: iconSvg('M'), name: W.M }, B: { html: iconSvg('B'), name: W.B }, D: { html: iconSvg('D'), name: W.D } };
const SPRITE_ICON = iconSvg('S'); // in a line a Sprite is any Sprite, so it shows the base fairy

// The dice: faces 1-3 are Sprites (their own fairy plus the number), 4 Moonbeam, 5 Dragonfly, 6 Monarch: the same key as the physical d6.
// Every face is a picture; the rules for .img-* and .k-* are written into the page once, from ART.
const FACE_IMAGES = ['img-s1', 'img-s2', 'img-s3', 'img-b', 'img-d', 'img-m'];
const FACE_LABELS = [`${W.N} 1`, `${W.N} 2`, `${W.N} 3`, W.B, W.D, W.M];
{
  // A Sprite face shrinks the fairy to make room for its number underneath.
  const sprite = (n) => `<g transform="translate(16 0) scale(.68)">${numberArt(n)}</g><text x="50" y="97" text-anchor="middle" font-family="sans-serif" font-weight="900" font-size="38" fill="${ICON_OUTLINE}">${n}</text>`;
  const faces = [['img-s1', sprite(1)], ['img-s2', sprite(2)], ['img-s3', sprite(3)], ['img-b', ART.B], ['img-d', ART.D], ['img-m', ART.M]]
    .map(([cls, inner]) => `.symface.${cls} { background-image: ${artUri(inner)}; }`);
  const inline = [['M', ART.M], ['B', ART.B], ['D', ART.D], ['S', numberArt(2)]].map(([k, inner]) => `.symimg.k-${k} { background-image: ${artUri(inner)}; }`);
  document.head.appendChild(Object.assign(document.createElement('style'), { textContent: faces.concat(inline).join('\n') }));
}
// Clan crests (art pass B): one flat bold emblem per court, same outline as the symbol icons. Used as a small badge (label, piles)
// and, faint, as the watermark on each card (`--crest`). Drawn in the clan colour `c`.
const CLAN_CRESTS = {
  sunlit: (c) => {
    // Eight rays round a disc.
    const rays = Array.from({ length: 8 }, (_, i) => {
      const a = (i * Math.PI) / 4, w = 0.33;
      const pt = (r, d) => `${(12 + r * Math.cos(a + d)).toFixed(1)},${(12 + r * Math.sin(a + d)).toFixed(1)}`;
      return `<polygon points="${pt(7.4, -w)} ${pt(11.6, 0)} ${pt(7.4, w)}"/>`;
    }).join('');
    return `<g fill="${c}" stroke="${ICON_OUTLINE}" stroke-width="1.2" stroke-linejoin="round">${rays}<circle cx="12" cy="12" r="5.6"/></g>`;
  },
  frost: (c) => {
    // Ice crystal: three crossing spokes. A stroke needs a wider dark one under it to get the outline.
    const spokes = 'M12 2.5v19M3.8 7.2l16.4 9.6M3.8 16.8l16.4-9.6';
    return `<g fill="none" stroke-linecap="round"><path d="${spokes}" stroke="${ICON_OUTLINE}" stroke-width="4.8"/><path d="${spokes}" stroke="${c}" stroke-width="2.4"/></g><circle cx="12" cy="12" r="3" fill="${c}" stroke="${ICON_OUTLINE}" stroke-width="1.2"/>`;
  },
  thistle: (c) => `<g fill="none" stroke-linecap="round"><path d="M12 15v7M12 19.5l-4.2-2.6M12 19.5l4.2-2.6" stroke="${ICON_OUTLINE}" stroke-width="4.4"/><path d="M12 15v7M12 19.5l-4.2-2.6M12 19.5l4.2-2.6" stroke="${c}" stroke-width="2"/></g><path d="M6 9.5h12c0 4.9-2.7 8-6 8s-6-3.1-6-8z" fill="${c}" stroke="${ICON_OUTLINE}" stroke-width="1.3" stroke-linejoin="round"/><path d="M5.4 9.5L7 2.6l2.5 4.2L12 1.8l2.5 5 2.5-4.2 1.6 6.9z" fill="${c}" stroke="${ICON_OUTLINE}" stroke-width="1.3" stroke-linejoin="round"/>`,
  starlight: (c) => `<path d="M12 1.5l3 7.5 7.5 3-7.5 3-3 7.5-3-7.5-7.5-3 7.5-3z" fill="${c}" stroke="${ICON_OUTLINE}" stroke-width="1.4" stroke-linejoin="round"/>`,
  shadowbriar: (c) => `<g fill="${c}" stroke="${ICON_OUTLINE}" stroke-width="1.2" stroke-linejoin="round"><path d="M5.6 17.4l3.2-2.8-6.4-3.6z"/><path d="M9.4 14.4l4-1-1.6 8z"/><path d="M14.4 11.6l3.4-2.4-4.6-6.6z"/></g><g fill="none" stroke-linecap="round"><path d="M4 20.5C7 11 15 16 20 3.5" stroke="${ICON_OUTLINE}" stroke-width="4.6"/><path d="M4 20.5C7 11 15 16 20 3.5" stroke="${c}" stroke-width="2.2"/></g>`,
  throne: (c) => `<path d="M6.5 21.5V8.4l2.7 2.2L12 4l2.8 6.6 2.7-2.2v13.1z" fill="${c}" stroke="${ICON_OUTLINE}" stroke-width="1.4" stroke-linejoin="round"/><path d="M4.2 14.8h15.6v3.6H4.2z" fill="${c}" stroke="${ICON_OUTLINE}" stroke-width="1.4" stroke-linejoin="round"/>`,
};
if (T.crests) Object.assign(CLAN_CRESTS, T.crests);
const crestSvg = (clan) => `<svg class="crest" viewBox="0 0 24 24" aria-hidden="true">${CLAN_CRESTS[clan](CLAN_COLORS[clan])}</svg>`;
// The card watermark: the same crest, faint, as a CSS background value.
const crestUri = (clan) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><g opacity="0.16">${CLAN_CRESTS[clan](CLAN_COLORS[clan])}</g></svg>`)}")`;
// A clan name with its crest in front.
function clanLabel(tag, clan) {
  const n = el(tag, 'ccl');
  n.innerHTML = `${crestSvg(clan)}<span>${fae.CLANS[clan].name}</span>`;
  return n;
}

// A die face as small markup (for dice already placed on a line).
const faceHtml = (v) => (v <= 3 ? `${SPRITE_ICON}<b>${v}</b>` : SYMBOLS[{ 4: 'B', 5: 'D', 6: 'M' }[v]].html);

// One battle line: a symbol line is its icons in one box, a number line is "N" plus the Sprite icon (Sprite dice summing to at least N).
function lineEl(line) {
  const box = el('span', 'fln' + (typeof line === 'number' ? ' spr' : ''));
  if (typeof line === 'number') box.innerHTML = `<b>${line}</b>${SPRITE_ICON}`;
  else box.innerHTML = line.map((s) => SYMBOLS[s].html).join('');
  return box;
}
const lineText = (line) => (typeof line === 'number' ? `${line} ${W.Np}` : line.map((s) => SYMBOLS[s].name).join(' and '));

// A card in the centre. With `onPick` it is a target the player can tap.
// ---- Where the centre cards lie on the table (presentation only; the rules know nothing about it) ----
// 14 fixed slots in rows of three. Cards are grouped by height (most lines first) so a tall card never stretches a row of short ones, and
// shuffled within each row. A captured card leaves a gap, so the others stay put. A card that busts goes back to a random slot, but
// only one that does not make the table taller. Everything is seeded from the game seed and the move count, so a resumed game shows the same table.
function mulberry(a) { return () => { a = (a + 0x6d2b79f5) | 0; let x = Math.imul(a ^ (a >>> 15), 1 | a); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }
const seedBase = (s) => (Array.isArray(s.seed) ? s.seed[0] : s.seed) >>> 0;
const seedMix = (base, n) => Math.imul(base ^ Math.imul(n + 1, 0x9e3779b1), 0x85ebca6b) >>> 0;
const COLS = 3;
function initialLayout(base) {
  const rnd = mulberry(seedMix(base, -1));
  const keyed = fae.CARDS.map((c) => ({ id: c.id, n: c.lines.length, r: rnd() })).sort((a, b) => b.n - a.n || a.r - b.r).map((c) => c.id);
  const out = [];
  for (let i = 0; i < keyed.length; i += COLS) {
    const row = keyed.slice(i, i + COLS);
    for (let k = row.length - 1; k > 0; k--) { const j = Math.floor(rnd() * (k + 1)); [row[k], row[j]] = [row[j], row[k]]; }
    out.push(...row);
  }
  return out;
}
// Table height in lines: each row is as tall as its tallest card still in the centre.
function tableHeight(layout, centre) {
  let sum = 0;
  for (let i = 0; i < layout.length; i += COLS) sum += Math.max(0, ...layout.slice(i, i + COLS).filter((id) => centre.has(id)).map((id) => CARD_BY_ID[id].lines.length));
  return sum;
}
// The two 4-line cards (6 and 14) must share a row for as long as both are in the centre.
const PAIR = fae.CARDS.filter((c) => c.lines.length === 4).map((c) => c.id);
function pairOk(layout, centre) {
  if (PAIR.length !== 2 || !PAIR.every((id) => centre.has(id))) return true;
  return Math.floor(layout.indexOf(PAIR[0]) / COLS) === Math.floor(layout.indexOf(PAIR[1]) / COLS);
}
function relocate(layout, card, centre, seed) {
  const i = layout.indexOf(card);
  const base = tableHeight(layout, centre);
  const moves = [];
  for (let j = 0; j < layout.length; j++) {
    if (j === i) continue;
    const next = layout.slice();
    [next[i], next[j]] = [next[j], next[i]]; // swapping with a gap is a move into the gap
    if (tableHeight(next, centre) <= base && pairOk(next, centre)) moves.push(next);
  }
  return moves.length ? moves[Math.floor(mulberry(seed)() * moves.length)] : layout;
}
const rowsUsed = (layout, centre) => { const r = new Set(); layout.forEach((id, i) => { if (centre.has(id)) r.add(Math.floor(i / COLS)); }); return r; };
// Squeeze the table: while the cards left would fit in fewer rows, empty the thinnest row by moving its cards into gaps elsewhere
// (the combination that leaves the table shortest, pair rule kept; seeded pick among ties). Rendering skips an emptied row.
function compact(layout, centre, seed) {
  const rnd = mulberry(seed);
  for (;;) {
    const used = rowsUsed(layout, centre);
    if (used.size <= Math.ceil(centre.size / COLS)) return layout;
    const rows = [...used].map((r) => ({ r, ids: layout.slice(r * COLS, r * COLS + COLS).filter((id) => centre.has(id)) })).sort((a, b) => a.ids.length - b.ids.length || b.r - a.r);
    let best = null, ties = 0;
    for (const { r, ids } of rows) {
      const gaps = [];
      layout.forEach((id, j) => { if (Math.floor(j / COLS) !== r && !centre.has(id)) gaps.push(j); });
      const walk = (k, cur, taken) => {
        if (k === ids.length) {
          if (!pairOk(cur, centre)) return;
          const h = tableHeight(cur, centre);
          if (!best || h < best.h) { best = { h, layout: cur }; ties = 1; } else if (h === best.h && rnd() < 1 / ++ties) best = { h, layout: cur };
          return;
        }
        for (const g of gaps) {
          if (taken.has(g)) continue;
          const next = cur.slice(); const from = next.indexOf(ids[k]);
          [next[from], next[g]] = [next[g], next[from]];
          walk(k + 1, next, new Set(taken).add(g));
        }
      };
      walk(0, layout, new Set());
      if (best) break; // thinnest workable row wins
    }
    if (!best) return layout;
    layout = best.layout;
  }
}
// After a dispatched action: a bust on a centre card sends that card to a new slot; a capture may let the table drop a row.
// `target` and `centre` are what stood before the action.
function nextLayout(layout, sess, target, centre, events) {
  const seed = seedMix(seedBase(sess), sess.log.length);
  if (target && target.from === -1 && events.some((e) => e.type === 'BUST')) return relocate(layout, target.card, centre, seed);
  const now = new Set(sess.state.center);
  return now.size < centre.size ? compact(layout, now, seed) : layout;
}
// The table for a game in progress (new or resumed): replay its log on a fresh session and apply every bust.
function buildLayout(sess) {
  let layout = initialLayout(seedBase(sess));
  const s = createSession(fae, sess.options, sess.seed);
  for (const a of sess.log) {
    const target = s.state.turn.target;
    const centre = new Set(s.state.center);
    layout = nextLayout(layout, s, target, centre, s.dispatch(a));
  }
  return layout;
}

// A centre card as an information tile (art pass: all 14 fit on screen). Tapping it opens the full card (see `drawCardView`).
function tileEl(card, onPick, picked, siege = 0) {
  const clan = fae.CLANS[card.clan];
  const tile = el(onPick ? 'button' : 'div', 'ctile' + (onPick ? ' target' : '') + (picked ? ' picked' : ''));
  tile.style.setProperty('--cc', CLAN_COLORS[card.clan]);
  tile.dataset.card = card.id;
  const label = `${card.name}, ${card.pts} ${card.pts === 1 ? 'point' : 'points'}, ${clan.name}: ${card.lines.map(lineText).join('; ')}`;
  tile.setAttribute('aria-label', onPick ? `Open ${label}` : label);
  const left = el('div', 'tl');
  left.innerHTML = crestSvg(card.clan);
  left.appendChild(el('span', 'cpts', String(card.pts)));
  const right = el('div', 'tr');
  card.lines.forEach((ln) => right.appendChild(lineEl(ln)));
  tile.append(left, right);
  if (siege) { // Thorn Siege: one turn per failed attack, shown as a badge on the card
    const sb = el('span', 'siegebadge', `\u21BA ${siege}/4`);
    sb.setAttribute('aria-label', `${R.siege} ${siege} of 4`);
    tile.appendChild(sb);
  }
  if (onPick) {
    tile.type = 'button';
    tile.dataset.key = `c${card.id}`;
    tile.addEventListener('click', onPick);
  }
  return tile;
}

// A captured card in a player's pile (a button when it can be taken), and a locked (face-down) clan set.
function miniCard(card, onPick, picked) {
  const m = el(onPick ? 'button' : 'span', 'mini' + (onPick ? ' target' : '') + (picked ? ' picked' : ''));
  m.style.setProperty('--cc', CLAN_COLORS[card.clan]);
  m.insertAdjacentHTML('afterbegin', crestSvg(card.clan));
  m.append(el('span', 'mn', card.name), el('b', null, String(card.pts)));
  if (onPick) {
    m.type = 'button';
    m.dataset.key = `c${card.id}`;
    m.setAttribute('aria-label', `Take ${card.name} from this player`);
    m.addEventListener('click', onPick);
  }
  return m;
}
function lockedSet(clanKey) {
  const m = el('span', 'mini down');
  m.style.setProperty('--cc', CLAN_COLORS[clanKey]);
  m.setAttribute('aria-label', `${fae.CLANS[clanKey].name}, complete and locked, worth ${fae.CLANS[clanKey].set}`);
  m.insertAdjacentHTML('afterbegin', crestSvg(clanKey));
  m.append(el('span', 'mn', `\u{1F512} ${fae.CLANS[clanKey].name}`), el('b', null, String(fae.CLANS[clanKey].set)));
  return m;
}

/* ---------- turn flow ---------- */
const sched = createScheduler();
let busy = false; // true while the dice are rolling: nothing that depends on the roll shows or works until they settle
let sel = new Set(); // dice the player has tapped
let layout = []; // slot order of the centre cards (see initialLayout)
let inspectId = null; // the card the human has opened to look at; it only joins the turn when a line is filled (or a die sacrificed) on it
// A floating note (no layout space, so nothing jumps): shows a few seconds, then fades. Screen readers get it through announce().
let toastTimer = 0;
function showToast(text) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = text;
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), fastMode() ? 300 : 3500);
}
let note = ''; // what the last action ended in ("Zed captured Amber Spire"), shown until the next action
let throwFrom = -1e9; // when the current dice throw began
const fastMode = () => document.body.classList.contains('fast'); // ?-less test switch: no waits, no throws
const settleMs = () => (fastMode() ? 0 : reduced() ? REVEAL_MS : SETTLE_MS);
const announce = (text) => { const live = document.getElementById('live'); if (live) { live.textContent = ''; setTimeout(() => (live.textContent = text), 20); } };

// Dice sounds (files in sounds/, saved for offline use by sw.js). Silent when switched off in Settings and in the test fast mode;
// a blocked or failed play (autoplay rules, file not saved yet) is swallowed, since nothing useful can be done about it.
function playSound(file) {
  if (!settings.sound || fastMode()) return;
  try {
    const p = new Audio(`sounds/${file}`).play();
    if (p && p.catch) p.catch(() => {});
  } catch { /* no audio available */ }
}
const sfxShake = () => playSound('dice_shake.mp3');
const sfxRoll = (n) => playSound(`dice_roll${Math.min(Math.max(n, 1), 6)}.mp3`); // one file per dice count, 7 dice use the 6 file

// What the finished turn became, from the events (a capture, a clan lock, a bust).
// Tactic cards: names for the toasts and the dock/badge (TACTICS comes from the rules module).
let tipSeat = null; // seat whose tactic quick reference is open, or null
const TACTIC_NAME = (id) => fae.TACTICS.find((t) => t.id === id).name;
// The purple diamond only says "special card" (not a clan); Hollow Guardian, the one card that plays itself, gets a shield.
const TACTIC_ICON = (id) => (id === 'hollow' ? '\u{1F6E1}\uFE0F' : '\u2726');
// Quick reference shown when a purple badge is tapped: [one-line summary, detailed how-to]. One table so the text lives in one place.
const TACTIC_HELP = {
  wild: ['Reroll all your free dice.', 'Tap Play in the dock after you have rolled, while you are attacking a card. Every die you still hold (not placed on a line, not lost) is thrown again. A first roll recast this way still counts as your first roll, so {Gale Strike} and {Wild Hunt} still work on it. The card goes back to the pool when played.'],
  queen: ['Reroll 2 free dice.', 'Tap two of your free dice, then tap Play in the dock. Only those two are thrown again. The button stays grey until exactly two dice are picked. The card goes back to the pool when played.'],
  pixie: ['Reroll 1 free die.', 'Tap one of your free dice, then tap Play in the dock. Only that die is thrown again. The button stays grey until exactly one die is picked. The card goes back to the pool when played.'],
  sidestep: ['Fill a 2nd line this roll.', 'Normally one roll fills one line. Play this card after a roll and you may fill a second line from the same roll. After your first line a "Skip 2nd line" button appears if you would rather just roll on. The card goes back to the pool when played.'],
  rekindle: ['Return the die you just lost.', 'When you burn a die (sacrifice) you can tap Play to take that die back and roll it with the rest. It also works as a last stand: if you run out of dice and have to roll with none left, this card brings the lost die back. Tap "Give up" instead to decline. The card goes back to the pool when played.'],
  hollow: ['Plays itself when a steal on you would succeed.', 'There is no button. When another player fills every line to steal a card from you, this card plays itself: the thief must also fill one extra line, a single {Number die} of any value, using the dice they have left. No dice left, no steal. It is only spent when a steal would otherwise have worked, so a failed attack never burns it. It does not protect cards in the centre.']
};
const TACTIC_HELP_GENERAL = 'You hold one tactic card at a time, face-up. You start with one, earn one when every die you roll shows the same kind (seven on a first roll, six on a later roll), and draw one when a card is stolen from you (if you already hold one you choose to keep it or swap). Played cards return to the pool.';
function describe(events) {
  const name = (i) => session.state.seats[i].name;
  const out = [];
  events.forEach((e) => {
    if (e.type === 'CAPTURED') out.push(`${name(e.seat)} captured ${CARD_BY_ID[e.card].name}${e.from === -1 ? '' : e.from === -2 ? ` from the ${R.overgrown} cards` : ` from ${name(e.from)}`}.`);
    else if (e.type === 'CLAN_LOCKED') out.push(`${fae.CLANS[e.clan].name} is locked.`);
    else if (e.type === 'BUST') out.push(`${name(e.seat)} busted and took nothing.`);
    else if (e.type === 'GALE_STRIKE') out.push(`${name(e.seat)} used ${R.gale}: the first roll covered every line!`);
    else if (e.type === 'SIEGE') out.push(`${R.siege}: ${CARD_BY_ID[e.card].name} turns (${e.n} of 4).`);
    else if (e.type === 'OVERGROWN') out.push(`${CARD_BY_ID[e.card].name} is ${R.overgrown}! It is set aside: capture it with an extra ${W.M} line.`);
    else if (e.type === 'HUNT_DECLARED') out.push(`${name(e.seat)} declared ${R.hunt} on the ${fae.CLANS[e.clan].name}!`);
    else if (e.type === 'CHAIN') out.push(`${name(e.seat)} hunts on: another ${fae.CLANS[e.clan].name} card.`);
    else if (e.type === 'TACTIC_PLAYED') out.push(`${name(e.seat)} played ${TACTIC_NAME(e.tactic)}.`);
    else if (e.type === 'TACTIC_EARNED') out.push(e.same ? `${name(e.seat)} drew ${TACTIC_NAME(e.tactic)} again.` : e.choose ? `${name(e.seat)} drew ${TACTIC_NAME(e.tactic)} and may swap.` : `${name(e.seat)} earned ${TACTIC_NAME(e.tactic)}.`);
  });
  return out.join(' ');
}

let rerollOnly = null; // the dice a tactic card rerolled (only those tumble); null = every free die
let keepOpen = false; // the keep-or-swap sheet is on screen
function act(action) {
  if (busy || !session || session.isOver() || session.state.seats[session.state.current].isBot) return;
  run(action);
}

// Apply one action (a human's tap or the AI's choice), show what it led to, then move on.
function run(action) {
  let events;
  const target = session.state.turn.target;
  const centre = new Set(session.state.center);
  try {
    events = session.dispatch(action);
  } catch {
    note = 'That move is not allowed.';
    showToast(note);
    drawGame();
    return;
  }
  layout = nextLayout(layout, session, target, centre, events);
  persistSession();
  sel = new Set();
  const rolledEv = events.find((e) => e.type === 'ROLLED');
  rerollOnly = rolledEv && rolledEv.only ? new Set(rolledEv.only) : null;
  note = describe(events);
  if (note) { announce(note); showToast(note); }
  if (events.some((e) => e.type === 'ROLLED')) {
    const now = performance.now();
    throwFrom = now;
    startThrow(now, throwDirection());
    sfxShake(); // on the roll, before the dice change; the roll sound follows as they land (one sound per roll, the AI's included)
    const rolled = rerollOnly ? rerollOnly.size : session.state.turn.dice.filter((d) => d.state === 'free').length;
    sched.after(fastMode() ? 0 : ROLL_MS, () => sfxRoll(rolled));
    busy = true;
    drawGame();
    sched.after(settleMs(), () => { busy = false; afterEvents(); }); // the choices a roll leads to appear only after the dice settle
  } else afterEvents();
}

// Tap a line: use the tapped dice if they can fill it (extra Sprites are trimmed), otherwise pick the cheapest way automatically.
// On a card that is only opened, the first line also chooses the card: checked on a copy of the state first, so a line nothing fills changes nothing.
function onLine(i) {
  const st0 = session.state;
  const opening = !st0.turn.target && inspectId != null;
  if (!st0.turn.target && !opening) return;
  const pre = opening ? fae.apply(st0, { type: 'CHOOSE', card: inspectId }, null) : null;
  if (pre && pre.events.some((e) => e.type === 'GALE_STRIKE')) { run({ type: 'CHOOSE', card: inspectId }); return; } // the roll covers every line: choosing the card captures it
  const st = opening ? pre.state : st0;
  const opts = fae.legalActions(st, st.current).filter((a) => a.type === 'PLACE' && a.line === i);
  const dice = st.turn.dice;
  const pool = sel.size ? opts.filter((a) => a.ids.every((id) => sel.has(id))) : opts;
  if (!pool.length) { note = sel.size ? 'Those dice do not fill that line.' : 'Nothing you rolled fills that line.'; showToast(note); drawGame(); return; }
  const cost = (a) => [a.ids.length, a.ids.reduce((t, id) => t + dice[id].value, 0)];
  const best = pool.reduce((b, a) => { const x = cost(a), y = cost(b); return x[0] < y[0] || (x[0] === y[0] && x[1] < y[1]) ? a : b; });
  if (opening) run({ type: 'CHOOSE', card: inspectId });
  act(best);
}

function dieButton(d, canPick, tumble) {
  const b = el('button', 'dieBtn' + (sel.has(d.id) ? ' sel' : ''));
  b.type = 'button';
  b.dataset.key = `d${d.id}`;
  b.disabled = !canPick || d.value == null;
  b.setAttribute('aria-pressed', String(sel.has(d.id)));
  b.appendChild(renderDie(d.value, { tumble: tumble && (!rerollOnly || rerollOnly.has(d.id)), danger: false, images: FACE_IMAGES, labels: FACE_LABELS }));
  b.addEventListener('click', () => { if (sel.has(d.id)) sel.delete(d.id); else sel.add(d.id); drawGame(); });
  return b;
}

// The opened card as a portrait card (name and points on top, clan tab and size boxes, crest art left, lines right) over a dimmed table.
// It is the card being looked at (X, fixed at the window's top-right, puts it back) or, once a line is placed, the card in play.
function drawCardView(st) {
  const layer = ui.cardlayer;
  layer.innerHTML = '';
  const t = st.turn;
  const human = !st.seats[st.current].isBot;
  const committed = !!t.target;
  const id = fae.isOver(st) ? null : committed ? t.target.card : inspectId;
  layer.hidden = id == null;
  if (id == null) return;
  const card = CARD_BY_ID[id];
  const clan = fae.CLANS[card.clan];
  const from = committed ? t.target.from : (st.center.includes(id) ? -1 : st.overgrown.includes(id) ? -2 : st.seats.findIndex((s) => s.captured.includes(id)));
  const lines = committed ? t.lines : [...card.lines, ...(from === -2 || (from >= 0 && card.steal) ? [['M']] : [])]; // the steal's (or an Overgrown card's) extra Monarch line, as apply() adds it (a Hollow Guardian's extra line appears only once the rest is filled)
  const filled = committed ? t.filled : lines.map(() => false);
  const playable = human && !busy && (committed ? t.phase === 'act' : t.phase === 'choose');
  const view = el('div', 'cardview');
  view.style.setProperty('--cc', CLAN_COLORS[card.clan]);
  view.setAttribute('role', 'group');
  view.setAttribute('aria-label', `${card.name}, ${card.pts} ${card.pts === 1 ? 'point' : 'points'}, ${clan.name}`);
  const head = el('div', 'cvhead');
  head.appendChild(el('div', 'cvname', card.name));
  const tab = el('div', 'cvclan');
  tab.innerHTML = `${crestSvg(card.clan)}<span>${clan.name}</span>`;
  const size = el('div', 'cvsize');
  // One box per card in the clan; the first `held` are filled for the cards the player to move already holds in it (set progress).
  const held = st.seats[st.current].captured.filter((cid) => CARD_BY_ID[cid].clan === card.clan).length;
  for (let i = 0; i < clan.cards; i++) size.appendChild(el('i', i < held ? 'on' : null));
  size.setAttribute('aria-label', `${clan.cards} ${clan.cards === 1 ? 'card' : 'cards'} in the set`);
  const mark = el('div', 'cvmark'); // the clan crest as a watermark behind the whole card; absolutely placed, so nothing moves it
  mark.innerHTML = crestSvg(card.clan);
  mark.setAttribute('aria-hidden', 'true');
  view.appendChild(mark);
  const art = el('div', 'cvart');
  art.appendChild(el('span', 'cvnum', String(card.pts)));
  const box = el('div', 'cvlines');
  const lineBtn = (ln, i) => {
    const done = filled[i];
    const b = el('button', 'tline' + (done ? ' done' : '') + (i >= card.lines.length ? ' extra' : ''));
    b.type = 'button';
    b.dataset.key = `l${i}`;
    b.disabled = done || !playable;
    b.setAttribute('aria-label', `${i >= card.lines.length ? 'Extra steal line: ' : 'Line: '}${lineText(ln)}${done ? ', filled' : ''}`);
    // The check mark only; its slot is always there (hidden until the line is filled) so a line never changes width and the points number never shifts.
    b.append(el('span', 'tused', '\u2713'), lineEl(ln));
    b.addEventListener('click', () => onLine(i));
    return b;
  };
  // The steal's extra crown line is a separate badge in the card's top-left corner, well away from line one, so it never reads as part of it.
  // Extra lines (a steal's or Overgrown card's Monarch, then a Hollow Guardian's 1-Sprite line) stack down the corner as separate badges.
  card.lines.forEach((ln, i) => {
    const row = el('div', 'cvrow');
    row.appendChild(lineBtn(ln, i));
    box.appendChild(row);
  });
  const body = el('div', 'cvbody');
  body.append(art, box);
  for (let k = card.lines.length; k < lines.length; k++) { const sb = lineBtn(lines[k], k); sb.classList.add('stealbadge'); sb.style.top = `${8 + (k - card.lines.length) * 44}px`; body.appendChild(sb); }
  view.append(head, tab, size, body);
  const wrap = el('div', 'cardwrap');
  wrap.appendChild(view);
  layer.appendChild(wrap);
  if (!committed && human) {
    const x = el('button', 'cardx', '\u2715');
    x.type = 'button';
    x.dataset.key = 'close';
    x.setAttribute('aria-label', 'Put the card back');
    x.addEventListener('click', () => { inspectId = null; drawGame(); });
    wrap.appendChild(x);
  }
}

// The text part of the turn: whose turn, what just happened, what to do next.
function drawTurn(st, legal, targets) {
  const p = ui.turn;
  p.innerHTML = '';
  p.hidden = false;
  if (fae.isOver(st)) {
    p.appendChild(el('h2', null, 'Game over'));
    p.appendChild(el('p', 'turnnote', winnerText(fae.result(st))));
    const again = el('button', 'primary', 'Show results');
    again.type = 'button';
    again.addEventListener('click', showGameOver);
    p.appendChild(again);
    return;
  }
  // During play there is no panel: whose turn it is shows on the highlighted chip, notes float as a toast and the AI's status sits in the dock.
  p.hidden = true;
}

// The dock, fixed to the bottom of the viewport: Roll / Sacrifice and the free dice in one row.
function drawDock(st) {
  const d = ui.dock;
  d.innerHTML = '';
  d.hidden = fae.isOver(st);
  if (d.hidden) return;
  const t = st.turn;
  const human = !st.seats[st.current].isBot;
  const free = t.dice.filter((x) => x.state === 'free');
  const bar = el('div', 'dockbar');
  // Row 1 always holds exactly one button of the same size: the action that fits now, or a disabled status label.
  const slot = (cls, label, onClick, key) => {
    const b = el('button', cls, label);
    b.type = 'button';
    if (key) b.dataset.key = key;
    if (onClick) b.addEventListener('click', onClick); else b.disabled = true;
    return b;
  };
  const giveUp = human && !busy && fae.legalActions(st, st.current).some((a) => a.type === 'GIVEUP');
  let main = null; // the Roll or Sacrifice button, set below
  if (!human) bar.appendChild(slot('secondary statusbtn', `${st.seats[st.current].name} is thinking...`));
  else if (busy) bar.appendChild(slot('secondary statusbtn', 'Rolling...'));
  else if (t.phase === 'roll' && free.length === 0) main = slot('secondary statusbtn', 'No dice left'); // a last stand: Rekindle or Give up
  else if (t.phase === 'roll') main = slot('primary rollbtn', `Roll ${free.length === 7 ? 'all 7 dice' : `${free.length} ${free.length === 1 ? 'die' : 'dice'}`}`, () => act({ type: 'ROLL' }), 'roll');
  else {
    // Sacrificing on a card that is only opened picks that card too (the choice is made with the first die lost or line filled).
    const out = t.dice.filter((x) => x.state === 'out').length;
    const sac = slot('secondary sacbtn', `Sacrifice & Roll${out ? ` (${out} out)` : ''}`, () => {
      const ids = [...sel];
      if (!t.target && inspectId != null) { run({ type: 'CHOOSE', card: inspectId }); if (!session.state.turn.target) return; } // a Gale Strike capture already ended the turn
      act({ type: 'SACRIFICE', ids });
      // Nothing happens between a sacrifice and the next roll, so roll at once (only if the sacrifice went through and dice remain).
      const ns = session.state;
      if (ns.turn.phase === 'roll' && ns.seats[ns.current].tactic !== 'rekindle' && !ns.seats[ns.current].isBot && !session.isOver()) act({ type: 'ROLL' }); // holding Rekindle keeps the pause so it can be played before the reroll
    }, 'sac');
    sac.disabled = sel.size !== 1 || (!t.target && inspectId == null);
    main = sac;
  }
  if (main) {
    if (giveUp) {
      // Give up takes the left 20% beside the normal button (never instead of it), so a wrong "cannot finish" calculation can never trap a player.
      const row = el('div', 'dockrow');
      row.append(slot('secondary giveupbtn', 'Give up', () => act({ type: 'GIVEUP' }), 'giveup'), main);
      bar.appendChild(row);
    } else bar.appendChild(main);
  }
  // Tactic card in hand: a Play button for the human whose turn it is (queen needs 2 dice picked, pixie 1, wild none).
  const mine = st.seats[st.current].tactic;
  const legalNow = human && !busy ? fae.legalActions(st, st.current) : [];
  // Wild Hunt: offered on the first roll against a centre card, also while the card is only opened (checked on a copy where it is chosen).
  const hv = human && !busy && t.phase !== 'roll' ? (t.target ? st : inspectId != null ? fae.apply(st, { type: 'CHOOSE', card: inspectId }, null).state : null) : null;
  const hunts = hv ? fae.legalActions(hv, hv.current).filter((a) => a.type === 'HUNT') : [];
  if (hunts.length) {
    const pickId = hunts.some((a) => sel.size === 1 && a.ids[0] === [...sel][0]) ? [...sel][0] : hunts[0].ids[0]; // the selected Monarch if it is one, else the first
    bar.appendChild(slot('secondary tacbtn', `${R.hunt}: give up a ${W.M}`, () => { if (!t.target) run({ type: 'CHOOSE', card: inspectId }); act({ type: 'HUNT', ids: [pickId] }); }, 'hunt'));
  }
  if (t.chain) bar.appendChild(el('div', 'huntnote', `${R.hunt}: take a ${fae.CLANS[t.chain].name} card`));
  if (human && !busy && mine && (t.phase !== 'roll' || mine === 'rekindle')) {
    const need = { wild: 0, queen: 2, pixie: 1, sidestep: 0, rekindle: 0 }[mine]; // Hollow Guardian has no button: it plays itself when a steal is declared on its holder
    const ids = mine === 'rekindle' ? (t.lastLost !== null ? [t.lastLost] : null) : need ? [...sel].sort((a, b) => a - b) : null;
    const action = { type: 'TACTIC', ...(ids ? { ids } : {}) };
    const ok = need !== undefined && legalNow.some((a) => a.type === 'TACTIC' && JSON.stringify(a.ids || null) === JSON.stringify(ids));
    const label = need === undefined ? `${TACTIC_ICON(mine)} ${TACTIC_NAME(mine)} (plays itself)` : `Play ${TACTIC_NAME(mine)}${need ? ` (pick ${need})` : ''}`;
    bar.appendChild(slot('secondary tacbtn', label, ok ? () => act(action) : null, 'tactic'));
  }
  // After Sidestep's first line the second is optional: roll on instead.
  if (human && !busy && t.phase === 'act' && t.side2) bar.appendChild(slot('secondary tacbtn', `Skip 2nd line, roll ${free.length}`, () => act({ type: 'ROLL' }), 'skip2'));
  const tumble = performance.now() - throwFrom < ROLL_MS && !fastMode() && !reduced();
  beginDice();
  const tray = el('div', 'dice fae');
  const canPick = human && !busy && (t.phase === 'act' || t.phase === 'choose');
  free.forEach((x) => tray.appendChild(dieButton(x, canPick, tumble)));
  bar.appendChild(tray);
  d.appendChild(bar);
}

// Redraw every changing part from the session state; called after each action.
function drawGame() {
  const keep = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.key : null; // keep keyboard focus across the redraw
  const st = session.state;
  const opts = session.options.seats;
  const human = !st.seats[st.current].isBot;
  const legal = human && !busy ? fae.legalActions(st, st.current) : [];
  const targets = new Set(legal.filter((a) => a.type === 'CHOOSE').map((a) => a.card));
  if (!(human && !busy && st.turn.phase === 'choose' && targets.has(inspectId))) inspectId = null; // an opened card lives only while the human is choosing
  const picked = st.turn.target ? st.turn.target.card : inspectId;
  const open = (id) => () => { inspectId = id; drawGame(); };

  ui.scores.innerHTML = '';
  st.seats.forEach((s, i) => {
    const chip = el('div', 'chip' + (i === st.current ? ' active' : ''));
    const name = el('div', 'name');
    const sw = el('span', 'swatch');
    sw.style.background = opts[i].color;
    const who = el('span', null);
    who.append(faceNode(opts[i].avatar, 18), ` ${s.name}`);
    name.append(who, sw);
    // Captured cards live in the chip (compact: crest + points; locked sets show a lock), so each player appears once, at the top.
    const pile = el('div', 'pile');
    s.locked.forEach((k) => pile.appendChild(lockedSet(k)));
    s.captured.filter((id) => !s.locked.includes(CARD_BY_ID[id].clan)).forEach((id) => pile.appendChild(miniCard(CARD_BY_ID[id], targets.has(id) ? open(id) : null, id === picked)));
    // Bright when this card can be played right now (the same legal-action check as the dock button), dark otherwise. Only the seat whose turn it is can be bright.
    const ready = s.tactic && i === st.current && human && !busy && s.tactic !== 'hollow' && fae.legalActions(st, i).some((a) => a.type === 'TACTIC');
    const badge = s.tactic ? el('button', 'tacbadge' + (ready ? ' ready' : ''), `${TACTIC_ICON(s.tactic)} ${TACTIC_NAME(s.tactic)}`) : null;
    if (badge) { badge.type = 'button'; badge.setAttribute('aria-label', `${TACTIC_NAME(s.tactic)}: how it works${ready ? ' (playable now)' : ''}`); badge.addEventListener('click', () => { tipSeat = tipSeat === i ? null : i; drawGame(); }); }
    chip.append(name, el('div', 'total', String(fae.score(st, i))), el('div', 'tp', `${s.captured.length} ${s.captured.length === 1 ? 'card' : 'cards'}${s.isBot ? ` · ${PRESETS[s.preset].label} AI` : ''}`), ...(badge ? [badge] : []), pile);
    ui.scores.appendChild(chip);
  });
  ui.status.textContent = fae.isOver(st) ? 'Game over' : '';
  // Quick reference panel under the chips: summary on top, a scrolling detailed explanation below it (capped so it never covers the table).
  ui.tip.innerHTML = '';
  const tipCard = tipSeat !== null && st.seats[tipSeat] ? st.seats[tipSeat].tactic : null;
  ui.tip.hidden = !tipCard;
  if (!tipCard) tipSeat = null;
  else {
    const h = TACTIC_HELP[tipCard];
    ui.tip.append(el('div', 'tiphead', `${TACTIC_ICON(tipCard)} ${TACTIC_NAME(tipCard)} \u00B7 ${st.seats[tipSeat].name}`), el('div', 'tipsum', fillSlots(h[0])), el('div', 'tipmore', 'Detailed explanation \u2193'), el('p', null, fillSlots(h[1])), el('p', null, fillSlots(TACTIC_HELP_GENERAL)));
  }

  drawTurn(st, legal, targets);
  drawDock(st);
  drawCardView(st);

  ui.centerHead.textContent = `Centre · ${st.center.length} left`;
  ui.center.innerHTML = '';
  const live = rowsUsed(layout, new Set(st.center)); // a row with no cards left is skipped, so the table shrinks
  layout.forEach((id, i) => { if (live.has(Math.floor(i / COLS))) ui.center.appendChild(st.center.includes(id) ? tileEl(CARD_BY_ID[id], targets.has(id) ? open(id) : null, id === picked, st.siege[id] || 0) : el('div', 'cgap')); }); // a gap keeps its slot within a live row
  // Overgrown cards (4 failed attacks) wait here, outside the centre: anyone may attack one, with an extra Monarch line.
  ui.overgrown.innerHTML = '';
  ui.overgrown.hidden = !st.overgrown.length;
  if (st.overgrown.length) {
    ui.overgrown.appendChild(el('div', 'ovhead', `${R.overgrown} \u00B7 ${st.overgrown.length} (needs an extra ${W.M})`));
    const row = el('div', 'cards');
    st.overgrown.forEach((id) => row.appendChild(tileEl(CARD_BY_ID[id], targets.has(id) ? open(id) : null, id === picked)));
    ui.overgrown.appendChild(row);
  }

  if (keep) { const e = app.querySelector(`[data-key="${keep}"]`); if (e && !e.disabled) e.focus(); }
  // A drawn tactic card while already holding one: the owner keeps one of the two (asked once, at their own turn).
  const cur = st.seats[st.current];
  if (human && !busy && !keepOpen && cur.choice !== null && !fae.isOver(st)) {
    keepOpen = true;
    const pick = (card, close) => { close(); run({ type: 'KEEP', card }); };
    openSheet((sheet, close) => {
      // Why the sheet opened (Queue #32): a rolled bonus names the matching dice, a steal says a card was lost.
      const cw = cur.choiceWhy;
      const lot = cw && cw.why === 'roll' ? `That's a LOT of ${cw.kind === 's' ? W.Np : W[cw.kind + 'p']}! You've earned a Tactic card! ` : cw && cw.why === 'stolen' ? 'You lost a card, so you drew a tactic card. ' : '';
      sheet.append(el('h2', null, 'Keep which card?'), el('p', null, `${lot}You can hold only one tactic card.`));
      // Each card has an (i) button on its right that opens its summary and detailed explanation inline (Queue #33); one open at a time.
      const panels = [];
      [cur.tactic, cur.choice].forEach((id, k) => {
        const b = el('button', k ? 'primary' : 'secondary', `${k ? 'Swap for' : 'Keep'} ${TACTIC_NAME(id)}`);
        b.type = 'button';
        b.addEventListener('click', () => pick(id, close));
        const info = el('button', 'infobtn', 'i');
        info.type = 'button';
        info.setAttribute('aria-label', `${TACTIC_NAME(id)}: how it works`);
        const h = TACTIC_HELP[id];
        const panel = el('div', 'tip');
        panel.hidden = true;
        panel.append(el('div', 'tipsum', fillSlots(h[0])), el('div', 'tipmore', 'Detailed explanation \u2193'), el('p', null, fillSlots(h[1])));
        panels.push(panel);
        info.addEventListener('click', () => { const was = panel.hidden; panels.forEach((x) => { x.hidden = true; }); panel.hidden = !was; });
        const row = el('div', 'keeprow');
        row.append(b, info);
        sheet.append(row, panel);
      });
    }, () => { keepOpen = false; });
  }
}

// ---- 6d: the AI's turns, the "Pass the phone" cover and the results ----
// Where an AI's dice are thrown from (its chip's side of the screen); a human throws from the bottom.
const BOT_THROWS = [[-0.7, 0.7], [1, 0], [-1, 0]];
function throwDirection() {
  const st = session.state;
  return st.seats[st.current].isBot ? BOT_THROWS[(((st.current - 1) % 3) + 3) % 3] : [0, -1];
}

let coverSeat = -1; // the seat the phone was last handed to
let passCover = null;
let passDetach = null; // stops the large avatar's blink/glance when the cover goes
function removePassCover() { if (passDetach) { passDetach(); passDetach = null; } if (passCover) { passCover.remove(); passCover = null; } }
// Only when several humans share the phone, and only when the player to move changed since the last cover.
function needsPassCover() {
  const seats = session.options.seats || [];
  return seats.length > 1 && seats.every((s) => !s.isBot) && session.state.current !== coverSeat && !session.isOver();
}
// The cover shows only who is next and hides the screen until they take the phone.
function showPassCover(idx) {
  removePassCover();
  busy = true; // nothing can be done under the cover
  const seat = session.options.seats[idx];
  const cover = el('div', 'passcover');
  cover.setAttribute('role', 'dialog');
  cover.setAttribute('aria-modal', 'true');
  cover.setAttribute('aria-label', `Pass the phone to ${seat.name}`);
  cover.style.setProperty('--pc', seat.color || '#888');
  cover.append(el('div', 'pcbar'), el('div', 'pclab', 'Pass the phone to'), el('div', 'pcface'), el('div', 'pcname', seat.name), el('div', 'pcnote', 'Do not look at the screen until you take the phone.'));
  const ready = el('button', 'primary pcready', "I'm ready");
  ready.type = 'button';
  ready.addEventListener('click', () => {
    removePassCover();
    coverSeat = idx;
    busy = false;
    drawGame();
  });
  cover.appendChild(ready);
  document.body.appendChild(cover);
  passCover = cover;
  const face = cover.querySelector('.pcface');
  if (seat.avatar && typeof seat.avatar === 'object') { // a player: the large bust, blinking and glancing; an AI or an old save keeps its emoji
    face.innerHTML = AVCore.avatarSVG(cleanAvatar(seat.avatar), { size: 140, label: null });
    passDetach = avatarAnimator().attach(face.querySelector('svg'));
  } else face.textContent = seat.avatar || '';
  ready.focus();
  announce(`Pass the phone to ${seat.name}`);
}

// After every action: redraw, then hand over to whoever moves next (the results, the cover, or the AI).
function afterEvents() {
  const st = session.state;
  if (session.isOver()) { drawGame(); showGameOver(); return; }
  const seat = st.seats[st.current];
  if (!seat.isBot) {
    drawGame();
    if (needsPassCover()) showPassCover(st.current);
    return;
  }
  busy = true; // the AI is thinking: the human can do nothing
  drawGame();
  const obs = session.observe(st.current);
  const base = Array.isArray(session.seed) ? session.seed[0] : session.seed;
  const seed = (base ^ (session.log.length * 7919) ^ (st.current * 104729)) >>> 0; // a different seed for every decision
  const d = decide(fae, obs, st.current, seat.preset, seed);
  // A forced move (only one legal action, like rolling) is quick; a close call takes longer.
  const hold = fastMode() ? 0 : d.margin === null ? 400 : reduced() ? 300 : thinkMs(1 - Math.min(1, Math.abs(d.margin) / 5));
  sched.after(hold, () => { busy = false; run(d.actions[0]); }); // Fae plans are one action long
}

// Standings text: which tiebreaker decided it (points, then most cards, then most completed clans).
function tiebreakText(res) {
  const [a, b] = res.standings;
  if (!b || a.total !== b.total) return '';
  if (a.cards !== b.cards) return `Tied on points: most cards wins (${a.cards} to ${b.cards}).`;
  if (a.clans !== b.clans) return 'Tied on points and cards: most completed clans wins.';
  return 'Tied on everything: shared victory.';
}
// Where a player's points came from: a completed clan scores its set value, the rest score card by card.
function breakdown(st, i) {
  const me = st.seats[i];
  const parts = Object.keys(fae.CLANS).map((k) => {
    if (me.locked.includes(k)) return `${fae.CLANS[k].name} set ${fae.CLANS[k].set}`;
    const pts = me.captured.filter((id) => CARD_BY_ID[id].clan === k).reduce((t, id) => t + CARD_BY_ID[id].pts, 0);
    return pts ? `${fae.CLANS[k].name} ${pts}` : null;
  }).filter(Boolean);
  return parts.join(' · ') || 'No cards';
}
function winnerText(res) {
  const st = session.state;
  const opts = session.options.seats;
  if (res.winner === null) return `Shared victory: ${res.winners.map((i) => st.seats[i].name).join(' & ')}`;
  return isMe(opts[res.winner]) ? 'You win!' : `${st.seats[res.winner].name} wins!`;
}

function showGameOver() {
  const st = session.state;
  const opts = session.options.seats;
  const res = fae.result(st);
  announce(`Game over. ${winnerText(res)}`);
  openSheet((sheet, close) => {
    sheet.classList.add('resultsheet');
    sheet.appendChild(el('h2', null, 'Game over'));
    sheet.appendChild(el('p', 'winner', winnerText(res)));
    const tb = tiebreakText(res);
    if (tb) sheet.appendChild(el('p', 'note', tb));
    const list = el('div', 'results');
    res.standings.forEach((r) => {
      const row = el('div', 'r' + (res.winners.includes(r.seat) ? ' win' : ''));
      const who = el('span', null);
      who.append(faceNode(opts[r.seat].avatar, 20), ` ${r.name}`);
      row.append(who, el('b', null, `${r.total} pts`));
      const sub = el('div', 'rsub', `${r.cards} ${r.cards === 1 ? 'card' : 'cards'} · ${r.clans} ${r.clans === 1 ? 'clan' : 'clans'} · ${breakdown(st, r.seat)}`);
      list.append(row, sub);
    });
    sheet.appendChild(list);
    const again = el('button', 'primary', 'New game');
    again.type = 'button';
    again.addEventListener('click', () => { close(); startNew(); });
    const menu = el('button', 'secondary', 'Menu');
    menu.type = 'button';
    menu.addEventListener('click', () => { close(); renderMenu(); });
    sheet.append(again, menu);
  });
}

function enterGame() {
  sched.cancelAll();
  removePassCover();
  coverSeat = -1; // a new or resumed game: the first player gets the cover too
  busy = false;
  sel = new Set();
  inspectId = null;
  layout = buildLayout(session);
  note = '';
  app.innerHTML = '';
  const screen = el('section', 'screen ingame');
  tipSeat = null;
  screen.addEventListener('click', (e) => { if (tipSeat !== null && !e.target.closest('.tacbadge, .tip')) { tipSeat = null; drawGame(); } }); // tap anywhere else closes the quick reference
  const bar = el('header', 'bar');
  const brand = el('div', 'brand');
  brand.append(fairyIcon(), titleEl());
  bar.append(brand);
  const menu = el('button', 'icon-btn', 'Menu');
  menu.type = 'button';
  menu.addEventListener('click', renderMenu);
  bar.append(menu);
  ui = { scores: el('div', 'scores'), status: el('div', 'turnline'), turn: el('div', 'panel turnpanel'), tip: el('div', 'tip'), center: el('div', 'cards'), overgrown: el('div', 'overgrown'), centerHead: el('h2'), dock: el('div', 'dock'), cardlayer: el('div', 'cardlayer') };
  const centerPanel = el('div', 'panel cpanel');
  centerPanel.append(ui.centerHead, ui.center, ui.overgrown);
  const toast = el('div', 'toast');
  toast.id = 'toast';
  toast.setAttribute('aria-hidden', 'true');
  screen.append(bar, ui.scores, ui.tip, ui.status, ui.turn, centerPanel, ui.cardlayer, ui.dock, toast);
  app.appendChild(screen);
  if (!storageAvailable()) showSaveWarning();
  afterEvents(); // draws, then the cover, the AI or the results
}

// ==== 6a2: Players screen, Avatar Builder and Settings (ported from the main.js excerpt; helpers below replace what main.js owned) ====
const persistSettings = () => writeSettings(settings);
const reduced = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

// A modal sheet: builds its content with build(sheet, close); `full` makes it a full-screen sheet; onClose runs once when it closes (Escape closes too).
function openSheet(build, onClose, full, focusSheet) {
  const back = el('div', 'sheet-back' + (full ? ' full' : ''));
  const sheet = el('div', 'sheet');
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-modal', 'true');
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    back.remove();
    if (onClose) onClose();
  };
  back.appendChild(sheet);
  back.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  document.body.appendChild(back);
  build(sheet, close);
  // focusSheet (Settings): focus the dialog itself, not the first control, so no text box takes focus and the phone keyboard stays down.
  if (focusSheet) { sheet.tabIndex = -1; sheet.focus(); } else {
    const first = sheet.querySelector('button, input');
    if (first) first.focus();
  }
  return close;
}

// A flat die picture for "Roll for first player" (the 3D dice come with the table in 6b).
function flatDieSvg(v) {
  const P = { 1: [[22, 22]], 2: [[13, 13], [31, 31]], 3: [[13, 13], [22, 22], [31, 31]], 4: [[13, 13], [31, 13], [13, 31], [31, 31]], 5: [[13, 13], [31, 13], [22, 22], [13, 31], [31, 31]], 6: [[13, 12], [31, 12], [13, 22], [31, 22], [13, 32], [31, 32]] };
  return `<svg viewBox="0 0 44 44" aria-hidden="true"><rect x="2" y="2" width="40" height="40" rx="8" fill="#fff" stroke="#0f172a" stroke-width="2"/>${P[v].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.6" fill="#0f172a"/>`).join('')}</svg>`;
}

// ---- the stored players of Pass & Play ----
// A player as a pill: the colour swatch, the face and the name (the greyed "Player N" when unnamed). The same pill is used in the menu and in the list.
function playerPill(pl, extra) {
  const pill = el('span', 'pl' + (!pl.you && !pl.name ? ' ph' : '') + (extra ? ` ${extra}` : ''));
  const sw = el('i', 'swatch');
  sw.style.background = COLORS.find((c) => c.key === pl.color).hex;
  pill.append(sw, faceNode(pl.avatar, 24, 'plface'), el('span', 'plnm', displayName(pl)));
  return pill;
}

// The one line on the menu: who is playing (the same pills) and a button that opens the full-screen Players screen.
function renderPlayersLine(panel) {
  const max = MAX_SEATS;
  if (enforceMax(settings, max)) persistSettings(); // a game with fewer seats unchecks players from the bottom
  if (fixColorClashes(settings)) persistSettings(); // a colour picked in Solo vs AI may match a stored player: the later seat gets the first free one
  const box = el('div', 'plline');
  box.appendChild(el('div', 'avlab', 'Players'));
  const pills = el('div', 'plpills');
  const playing = listPlayers(settings).filter((p) => p.playing);
  if (playing.length) playing.forEach((p) => pills.appendChild(playerPill(p))); else pills.appendChild(el('span', 'plnone', 'Nobody is playing yet'));
  box.appendChild(pills);
  const choose = el('button', 'secondary plchoose', 'Choose players');
  choose.type = 'button';
  choose.addEventListener('click', openPlayersScreen);
  box.appendChild(choose);
  panel.appendChild(box);
}

function confirmDeletePlayer(name, onDelete) {
  openSheet((sheet, close) => {
    sheet.appendChild(el('h2', null, `Delete ${name}?`));
    sheet.appendChild(el('p', null, 'This stored player will be removed. This can\'t be undone.'));
    const row = el('div', 'confirmrow');
    const keep = el('button', 'secondary', 'Cancel');
    const del = el('button', 'danger', 'Delete');
    keep.addEventListener('click', close);
    del.addEventListener('click', () => { close(); onDelete(); });
    row.append(keep, del);
    sheet.appendChild(row);
    sheet.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  });
}

// The player block shared by Settings and the Pass & Play editor: Name and the avatar picker (its Favorite colour is the player's colour).
// `getName` gives what the field shows ('' when the player has no name yet), `setName(raw)` stores it, `getAvatar()` / `setAvatar(a)` read and save the avatar,
// `takenFavorites()` gives the Favorites other playing players hold. The picker's own name box is hidden: this Name row is the one name. Returns { node, refresh }.
function buildPlayerBlock(o) {
  const node = el('div', 'plblock');
  const nameRow = el('div', 'setrow');
  const label = el('label', null, 'Name:');
  label.htmlFor = 'setname';
  const input = el('input', 'namefield');
  input.id = 'setname';
  input.type = 'text';
  input.maxLength = 12;
  input.value = o.getName();
  input.placeholder = o.placeholder; // the faded suggestion: gone as soon as a letter is typed
  input.autocomplete = 'off';
  input.setAttribute('autocapitalize', 'words');
  input.addEventListener('input', () => o.setName(input.value));
  nameRow.append(label, input);
  node.appendChild(nameRow);
  const host = el('div', 'avhost');
  node.appendChild(host);
  const withName = (a) => ({ ...a, name: cleanRosterName(o.getName()) });
  let detach = null; // the preview bust's animation; the picker hands over a new svg at every redraw
  const picker = AVPick.createAvatarPicker(host, {
    player: withName(o.getAvatar()),
    takenFavorites: o.takenFavorites(),
    onChange: (p) => o.setAvatar(withName(p)),
    onPreview: (svg) => { if (detach) detach(); detach = svg ? avatarAnimator().attach(svg) : null; },
  });
  const pickerName = host.querySelector('.dv-name');
  if (pickerName && pickerName.closest('label')) pickerName.closest('label').hidden = true;
  input.addEventListener('change', () => { input.value = o.getName(); picker.setPlayer(withName(o.getAvatar())); });
  avTeardown.push(() => { if (detach) detach(); detach = null; picker.destroy(); });
  return { node, refresh: () => {} };
}

// The full-screen Players screen: who plays (a checkbox), the seating order (drag the handle), tap a pill to edit that player, a red X deletes, "Add player",
// and "Roll for first player".
function openPlayersScreen() {
  let sel = null; // the id of the player whose editor is open
  openSheet((sheet, close) => {
    sheet.classList.add('full');
    const head = el('div', 'plhead');
    const done = el('button', 'secondary small', 'Done');
    done.addEventListener('click', close);
    head.append(el('h2', null, 'Players'), done);
    sheet.appendChild(head);
    sheet.appendChild(el('div', 'avlab', 'Who plays · drag the handle to set the order'));
    const listBox = el('div', 'pllist');
    sheet.appendChild(listBox);
    const add = el('button', 'secondary pladd', '＋ Add player');
    add.type = 'button';
    const rollBtn = el('button', 'secondary plrollbtn', '\u{1F3B2} Roll for first player');
    rollBtn.type = 'button';
    const hint = el('p', 'note plhint');
    const rollBox = el('div', 'plroll');
    rollBox.hidden = true;
    sheet.append(add, rollBtn, hint, rollBox);

    const maxPlayers = () => MAX_SEATS;
    const render = () => {
      destroyAvatarBlocks(); // the editor below is rebuilt, so its picker and animation go first
      if (enforceMax(settings, maxPlayers())) persistSettings();
      const players = listPlayers(settings);
      const count = playingCount(settings);
      if (sel !== null && !players.some((p) => p.id === sel)) sel = null;
      listBox.innerHTML = '';
      players.forEach((pl, k) => {
        const row = el('div', 'plrow' + (sel === pl.id ? ' sel' : ''));
        row.dataset.id = pl.id;
        const grip = el('button', 'plgrip', '⠿');
        grip.type = 'button';
        grip.setAttribute('aria-label', `Move ${displayName(pl)} (drag, or use the up and down arrow keys)`);
        const chkWrap = el('label', 'rostchk');
        const chk = el('input');
        chk.type = 'checkbox';
        chk.checked = pl.playing;
        chk.disabled = !pl.playing && count >= maxPlayers(); // the game's maximum is reached
        chk.setAttribute('aria-label', `${displayName(pl)} plays`);
        chk.addEventListener('change', () => {
          if (pl.you) settings.youPlay = chk.checked; else settings.roster[pl.index].playing = chk.checked;
          if (chk.checked) fixColorClashes(settings);
          persistSettings();
          render();
        });
        chkWrap.appendChild(chk);
        const pillBtn = el('button', 'plpillbtn');
        pillBtn.type = 'button';
        pillBtn.setAttribute('aria-expanded', String(sel === pl.id));
        const pill = playerPill(pl, pl.playing ? '' : 'off');
        pillBtn.appendChild(pill);
        pillBtn.addEventListener('click', () => { sel = sel === pl.id ? null : pl.id; render(); });
        row.append(grip, chkWrap, pillBtn);
        if (!pl.you) {
          const del = el('button', 'rostdel', '✕');
          del.type = 'button';
          del.setAttribute('aria-label', `Delete ${displayName(pl)}`);
          del.addEventListener('click', () => confirmDeletePlayer(displayName(pl), () => {
            settings.roster.splice(pl.index, 1);
            settings.order = cleanOrder(settings.order, settings.roster);
            if (sel === pl.id) sel = null;
            persistSettings();
            render();
          }));
          row.appendChild(del);
        }
        // dragging the handle (and the arrow keys) set the seating order
        grip.addEventListener('keydown', (e) => {
          if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
          e.preventDefault();
          const ids = listPlayers(settings).map((p) => p.id);
          const at = ids.indexOf(pl.id);
          const to = e.key === 'ArrowUp' ? at - 1 : at + 1;
          if (to < 0 || to >= ids.length) return;
          moveBefore(settings, pl.id, e.key === 'ArrowUp' ? ids[to] : ids[to + 1] || null);
          persistSettings();
          render();
          listBox.querySelector(`[data-id="${pl.id}"] .plgrip`).focus();
        });
        grip.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          grip.setPointerCapture(e.pointerId);
          listBox.querySelectorAll('.pled').forEach((x) => x.remove()); // close the editor while dragging
          row.classList.add('drag');
          // The rows are not moved in the page while dragging (that would drop the pointer capture): the dragged row follows the finger and the rows it passes
          // slide one place; the order is set once, when the finger lifts.
          const all = [...listBox.querySelectorAll('.plrow')];
          const from = all.indexOf(row);
          const step = all.length > 1 ? all[1].getBoundingClientRect().top - all[0].getBoundingClientRect().top : row.offsetHeight;
          const startY = e.clientY;
          let to = from;
          const move = (ev) => {
            const dy = ev.clientY - startY;
            row.style.transform = `translateY(${dy}px)`;
            to = Math.max(0, Math.min(all.length - 1, Math.round(from + dy / step)));
            all.forEach((r, k) => {
              if (r === row) return;
              r.style.transform = k > from && k <= to ? `translateY(${-step}px)` : k < from && k >= to ? `translateY(${step}px)` : '';
            });
          };
          const up = () => {
            grip.removeEventListener('pointermove', move);
            grip.removeEventListener('pointerup', up);
            grip.removeEventListener('pointercancel', up);
            const ids = all.map((r) => r.dataset.id);
            ids.splice(to, 0, ids.splice(from, 1)[0]);
            settings.order = ids;
            persistSettings();
            sel = null;
            render();
          };
          grip.addEventListener('pointermove', move);
          grip.addEventListener('pointerup', up);
          grip.addEventListener('pointercancel', up);
        });
        listBox.appendChild(row);
        if (sel === pl.id) {
          const ed = el('div', 'pled');
          const block = buildPlayerBlock({
            getName: () => (pl.you ? (settings.name === 'You' ? '' : settings.name) : settings.roster[pl.index].name),
            setName: (raw) => {
              if (pl.you) settings.name = cleanName(raw); else settings.roster[pl.index].name = cleanRosterName(raw);
              persistSettings();
              const shown = pl.you ? settings.name : settings.roster[pl.index].name;
              const nm = row.querySelector('.plnm');
              nm.textContent = shown || `Player ${pl.n}`;
              nm.parentElement.classList.toggle('ph', !pl.you && !shown);
            },
            placeholder: pl.you ? 'You' : `Player ${pl.n}`,
            getAvatar: () => (pl.you ? settings.avatar : settings.roster[pl.index].avatar),
            setAvatar: (a) => {
              const t = pl.you ? settings : settings.roster[pl.index];
              applyAvatar(t, a);
              persistSettings();
              row.querySelector('.plface').replaceWith(faceNode(t.avatar, 24, 'plface'));
              row.querySelector('.swatch').style.background = COLORS.find((c) => c.key === t.color).hex;
            },
            takenFavorites: () => takenFavs(settings, pl.id),
          });
          ed.appendChild(block.node);
          listBox.appendChild(ed);
        }
      });
      add.disabled = players.length >= MAX_ROSTER + 1;
      rollBtn.disabled = count < MIN_PLAYERS;
      hint.textContent = count < MIN_PLAYERS ? 'Pick at least 2 players' : '';
    };
    add.addEventListener('click', () => {
      const id = nextId(settings.roster);
      settings.roster.push({ id, name: '', avatar: { ...DEFAULT_AVATAR }, color: firstFreeColor(takenColors(settings, null)), playing: playingCount(settings) < maxPlayers() }); // at the maximum the new player is stored but not checked
      settings.order = cleanOrder(settings.order, settings.roster);
      sel = id;
      persistSettings();
      render();
    });
    // Roll for first player: everybody who plays rolls a die, the highest starts (a tie is rolled again between the tied players); the seating turns so they are first
    const rand6 = () => Math.floor(((newSeed()[0] >>> 0) / 4294967296) * 6) + 1;
    rollBtn.addEventListener('click', () => {
      const players = listPlayers(settings).filter((p) => p.playing);
      const byId = Object.fromEntries(players.map((p) => [p.id, p]));
      const result = rollForFirst(players.map((p) => p.id), rand6);
      rollBox.hidden = false;
      rollBtn.disabled = true;
      const instant = reduced() || document.body.classList.contains('fast');
      const show = (round, final, k) => {
        rollBox.innerHTML = '';
        rollBox.appendChild(el('div', 'avlab', round.length === players.length ? 'Roll for first player' : 'Tie: rolled again'));
        const tiles = el('div', 'pltiles');
        round.forEach((r) => {
          const t = el('div', 'pltile' + (final && r.id === result.winner ? ' win' : ''));
          t.append(faceNode(byId[r.id].avatar, 40, 'plface'));
          const die = el('div', 'pldie');
          die.innerHTML = flatDieSvg(r.value);
          t.append(die, el('span', 'plnm', displayName(byId[r.id])));
          tiles.appendChild(t);
        });
        rollBox.appendChild(tiles);
        if (final) {
          rollBox.appendChild(el('div', 'plwinner', `${displayName(byId[result.winner])} starts!`));
          rotateToFirst(settings, result.winner);
          persistSettings();
          rollBtn.disabled = false;
          rollBtn.textContent = '\u{1F3B2} Roll again';
          render();
        }
        void k;
      };
      if (instant) { result.rounds.forEach((r, i) => show(r, i === result.rounds.length - 1, i)); return; }
      let i = 0;
      const next = () => {
        if (!rollBox.isConnected) return;
        const round = result.rounds[i];
        let ticks = 0;
        const timer = setInterval(() => { // the dice spin through random faces, then settle
          if (!rollBox.isConnected) { clearInterval(timer); return; }
          ticks++;
          if (ticks < 10) { show(round.map((r) => ({ id: r.id, value: rand6() })), false, i); return; }
          clearInterval(timer);
          const last = i === result.rounds.length - 1;
          show(round, last, i);
          if (!last) { i++; setTimeout(next, 1100); }
        }, 90);
      };
      next();
    });
    render();
  }, () => { destroyAvatarBlocks(); renderMenu(); }, true); // redraw the menu when the screen closes: its line shows who is playing
}

// Settings: your name, avatar and favorite color. Redraws the menu on close so Solo vs AI shows the new face.
function openSettings() {
  openSheet((sheet, close) => {
    sheet.classList.add('settings');
    sheet.appendChild(el('h2', null, 'Settings'));
    const block = buildPlayerBlock({
      getName: () => (settings.name === 'You' ? '' : settings.name),
      setName: (raw) => { settings.name = cleanName(raw); persistSettings(); },
      placeholder: 'You',
      getAvatar: () => settings.avatar,
      setAvatar: (a) => { applyAvatar(settings, a); persistSettings(); },
      takenFavorites: () => (settings.mode === 'pass' ? takenFavs(settings, YOU) : []), // Favorites only have to differ in Pass & Play; AI seats take the leftover colours
    });
    const done = el('button', 'secondary', 'Done');
    done.type = 'button';
    done.addEventListener('click', close);
    // Sound on/off, saved with the other settings.
    const soundRow = el('div', 'setrow');
    const drawSound = () => {
      soundRow.innerHTML = '';
      soundRow.append(el('label', null, 'Sound:'), segment([[true, 'On'], [false, 'Off']], settings.sound, (v) => { settings.sound = v; persistSettings(); drawSound(); }));
    };
    drawSound();
    // Card set: the data is read once at load, so a change is saved and the page reloads (an unfinished game is already autosaved).
    const setRow = el('div', 'setrow');
    setRow.append(el('label', null, 'Card set:'), segment([['original', 'Original'], ['a', 'New (A)']], settings.cardSet, (v) => {
      if (v === settings.cardSet) return;
      settings.cardSet = v;
      if (v === 'original') settings.theme = 'fae'; // themes need card set A
      persistSettings(); location.reload();
    }));
    sheet.append(block.node, soundRow, setRow, done);
  }, () => { destroyAvatarBlocks(); renderMenu(); }, false, true);
}

// Theme sheet (Queue #34), opened from the header icon on the menu. Tapping a tile only previews it (highlight plus the theme's intro);
// nothing is saved or reloaded until Apply. Cancel closes and drops the pick. A theme other than Fae needs card set A, so Apply switches it too.
function openThemeSheet() {
  let pick = settings.theme;
  openSheet((sheet, close) => {
    const grid = el('div', 'themegrid');
    const note = el('p', 'themenote', THEMES[pick].intro);
    const apply = el('button', 'primary', 'Apply');
    apply.type = 'button';
    const refresh = () => {
      grid.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === pick)));
      note.textContent = THEMES[pick].intro;
      apply.disabled = pick === settings.theme;
    };
    THEME_IDS.forEach((id) => {
      const b = el('button', 'themetile');
      b.type = 'button';
      b.dataset.id = id;
      b.append(fairyIcon(id), el('span', null, THEMES[id].title));
      b.addEventListener('click', () => { pick = id; refresh(); });
      grid.appendChild(b);
    });
    const cancel = el('button', 'secondary', 'Cancel');
    cancel.type = 'button';
    cancel.addEventListener('click', close);
    apply.addEventListener('click', () => {
      if (pick === settings.theme) return;
      settings.theme = pick;
      if (pick !== 'fae') settings.cardSet = 'a';
      persistSettings();
      location.reload();
    });
    const row = el('div', 'confirmrow');
    row.append(cancel, apply);
    sheet.append(el('h2', null, 'Theme'), grid, note, row);
    refresh();
  });
}

// Offline: sw.js saves this page and the sounds. Skipped where there is no service worker (a file opened from disk, old browsers); a failure changes nothing.
try {
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => {
      const wasControlled = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.register('sw.js')
        .then(() => navigator.serviceWorker.ready)
        .then((reg) => {
          // First visit: this page loaded before the worker was active, so hand it the list of what loaded to save now.
          if (!wasControlled && reg.active) {
            const urls = [location.origin + location.pathname].concat(performance.getEntriesByType('resource').map((e) => e.name).filter((n) => n.indexOf(location.origin) === 0));
            reg.active.postMessage({ type: 'cache-urls', urls });
          }
        })
        .catch(() => {});
    });
  }
} catch { /* nothing to do */ }

renderMenu();
