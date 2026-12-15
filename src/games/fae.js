// Fae Courts: pure rules module (Age of War 1:1 clone). No DOM, no timers, no Math.random.
// Same module contract as pig.js: meta, setup, legalActions, apply -> { state, events }, observe, isOver, result.
import { createPool, rollPool } from '../blocks/dice-pool.js';
import { CARDS, CLANS } from './fae-data.js';

const clone = (v) => JSON.parse(JSON.stringify(v));
const DICE = 7;
// Face key = the physical d6 key from DESIGN_NOTES: 1-3 Sprite (value = pips), 4 Moonbeam, 5 Dragonfly, 6 Monarch.
const FACE = { B: 4, D: 5, M: 6 };
const SPRITE_MAX = 3;
const CARD = Object.fromEntries(CARDS.map((c) => [c.id, c]));

export const meta = {
  id: 'fae',
  name: 'Fae Courts',
  players: { min: 2, max: 5 }, // "solo" = you + one AI seat
  soloOK: false,
  houseRules: [],
};

const freshTurn = () => ({ phase: 'roll', dice: createPool(DICE, 6), target: null, lines: [], filled: [] });

export function setup(options) {
  const opts = { ...options };
  const seats = (opts.seats || [{ name: 'You', isBot: false }, { name: 'Bot', isBot: true }]).map((s) => ({
    name: s.name,
    isBot: !!s.isBot,
    preset: s.preset || null,
    captured: [], // card ids, face-up or locked
    locked: [], // clan keys that are complete (face-down, cannot be stolen)
    turns: 0, // finished turns; the bot's rollout stops when this goes up
  }));
  return {
    options: { ...opts, seats: seats.map(({ name, isBot, preset }) => ({ name, isBot, preset })) },
    seats,
    current: 0,
    center: CARDS.map((c) => c.id),
    turn: freshTurn(),
    over: false,
  };
}

export function observe(state) {
  return state; // No hidden information.
}

export function isOver(state) {
  return state.over;
}

// ---- Legal actions ----

// Cards the current seat may go after: everything in the centre, plus opponents' cards whose clan is not locked.
function targets(state, seat) {
  const list = state.center.map((id) => ({ id, from: -1 }));
  state.seats.forEach((s, i) => {
    if (i === seat) return;
    s.captured.forEach((id) => {
      if (!s.locked.includes(CARD[id].clan)) list.push({ id, from: i });
    });
  });
  return list;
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
export function cannotFinish(state) {
  const t = state.turn;
  if (!t.target) return false;
  const need = t.lines.reduce((n, ln, i) => n + (t.filled[i] ? 0 : typeof ln === 'number' ? Math.ceil(ln / SPRITE_MAX) : ln.length), 0);
  const free = t.dice.filter((d) => d.state === 'free').length;
  if (free < need) return true;
  // After a roll where nothing fits, the only move is to sacrifice a die; if that would leave too few dice, the card is already lost.
  return t.phase === 'act' && placeOptions(t).length === 0 && free - 1 < need;
}

export function legalActions(state, seat) {
  if (state.over || seat !== state.current) return [];
  const t = state.turn;
  // GIVEUP ends the turn as a bust; it is only offered when the card can no longer be finished, so nobody has to sacrifice every die by hand.
  const giveUp = cannotFinish(state) ? [{ type: 'GIVEUP' }] : [];
  if (t.phase === 'roll') return [{ type: 'ROLL' }, ...giveUp];
  if (t.phase === 'choose') return targets(state, seat).map((c) => ({ type: 'CHOOSE', card: c.id }));
  // 'act': fill one line, or sacrifice one free die (forced when nothing fits, allowed by choice otherwise).
  const sacrifices = t.dice.filter((d) => d.state === 'free').map((d) => ({ type: 'SACRIFICE', ids: [d.id] }));
  return [...placeOptions(t), ...sacrifices, ...giveUp];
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

function capture(s, events) {
  const me = s.seats[s.current];
  const { card, from } = s.turn.target;
  if (from === -1) s.center = s.center.filter((id) => id !== card);
  else s.seats[from].captured = s.seats[from].captured.filter((id) => id !== card);
  me.captured.push(card);
  events.push({ type: 'CAPTURED', seat: s.current, card, from });
  // Clan complete: lock it. A 1-card clan therefore locks the instant it is captured.
  const clan = CARD[card].clan;
  if (me.captured.filter((id) => CARD[id].clan === clan).length === CLANS[clan].cards) {
    me.locked.push(clan);
    events.push({ type: 'CLAN_LOCKED', seat: s.current, clan });
  }
  if (s.center.length === 0) {
    s.over = true;
    events.push({ type: 'GAME_OVER' });
  } else nextTurn(s, events);
}

function bust(s, events) {
  events.push({ type: 'BUST', seat: s.current });
  nextTurn(s, events);
}

export function apply(state, action, rng) {
  const s = clone(state);
  const events = [];
  if (s.over) throw new Error('Game is over');
  if (!legalActions(s, s.current).some((a) => same(a, action))) throw new Error(`Illegal action ${action.type}`);
  const t = s.turn;
  if (action.type === 'ROLL') {
    t.dice = rollPool(t.dice, rng); // first roll = all 7 dice; later rolls = only the dice still free
    t.phase = t.target ? 'act' : 'choose';
    events.push({ type: 'ROLLED', seat: s.current, dice: t.dice.map((d) => ({ id: d.id, value: d.value, state: d.state })) });
  } else if (action.type === 'CHOOSE') {
    const from = s.center.includes(action.card) ? -1 : s.seats.findIndex((x) => x.captured.includes(action.card));
    const c = CARD[action.card];
    // Stealing adds the card's extra standalone Monarch line (if it has one) on top of the printed lines.
    t.target = { card: c.id, from };
    t.lines = [...clone(c.lines), ...(from !== -1 && c.steal ? [['M']] : [])];
    t.filled = t.lines.map(() => false);
    t.phase = 'act';
    events.push({ type: 'TARGETED', seat: s.current, card: c.id, from });
  } else if (action.type === 'PLACE') {
    t.dice.forEach((d) => {
      if (action.ids.includes(d.id)) {
        d.state = 'placed';
        d.line = action.line;
      }
    });
    t.filled[action.line] = true;
    events.push({ type: 'PLACED', seat: s.current, line: action.line, ids: action.ids });
    if (t.filled.every(Boolean)) capture(s, events);
    else if (!t.dice.some((d) => d.state === 'free')) bust(s, events);
    else t.phase = 'roll';
  } else if (action.type === 'GIVEUP') {
    events.push({ type: 'GAVE_UP', seat: s.current });
    bust(s, events);
  } else {
    // SACRIFICE
    t.dice.find((d) => d.id === action.ids[0]).state = 'out';
    events.push({ type: 'SACRIFICED', seat: s.current, id: action.ids[0] });
    if (!t.dice.some((d) => d.state === 'free')) bust(s, events);
    else t.phase = 'roll';
  }
  return { state: s, events };
}

// ---- Scoring ----

// A completed clan scores its set value INSTEAD of its cards' printed points.
export function score(state, seat) {
  const me = state.seats[seat];
  return Object.keys(CLANS).reduce((tot, clan) => {
    if (me.locked.includes(clan)) return tot + CLANS[clan].set;
    return tot + me.captured.filter((id) => CARD[id].clan === clan).reduce((p, id) => p + CARD[id].pts, 0);
  }, 0);
}

// Tiebreakers: 1) score, 2) most cards, 3) most completed clans, else shared victory (winner = null, winners lists all).
export function result(state) {
  const standings = state.seats
    .map((s, i) => ({ seat: i, name: s.name, total: score(state, i), cards: s.captured.length, clans: s.locked.length }))
    .sort((a, b) => b.total - a.total || b.cards - a.cards || b.clans - a.clans);
  const top = standings[0];
  const winners = standings.filter((x) => x.total === top.total && x.cards === top.cards && x.clans === top.clans).map((x) => x.seat);
  return { winner: winners.length === 1 ? winners[0] : null, winners, standings };
}

// ---- Bot hooks (used by brain.js) ----
// Value scale here is a few points, not Pig's tens, so the presets' noise is scaled down to match.
export const botHints = { riskScale: 1, noiseScale: 0.5 };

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
const cardLines = (id, from) => [...CARD[id].lines, ...(from !== -1 && CARD[id].steal ? [['M']] : [])];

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
export function candidatePlans(obs, seat) {
  if (obs.turn.phase === 'choose') {
    const id = pickTarget(obs, seat);
    if (id !== null) return [[{ type: 'CHOOSE', card: id }]]; // a single plan: brain.decide skips the search
  }
  const seen = new Set();
  const val = (id) => obs.turn.dice[id].value;
  // A lost card: give up at once (same bust as sacrificing to the end, minus the dead time). One plan, so no search runs.
  if (cannotFinish(obs)) return [[{ type: 'GIVEUP' }]];
  return legalActions(obs, seat)
    .filter((a) => a.type !== 'GIVEUP') // the search itself keeps its old action set
    .filter((a) => {
      const key = a.type === 'PLACE' ? `P${a.line}:${a.ids.map(val).sort().join('')}` : a.type === 'SACRIFICE' ? `S${val(a.ids[0])}` : `${a.type}${a.card}`;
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
  const acts = legalActions(state, state.current).filter((a) => a.type !== 'GIVEUP');
  const t = state.turn;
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
  return acts.reduce((best, a) => (keepValue(t.dice[a.ids[0]], t) < keepValue(t.dice[best.ids[0]], t) ? a : best));
}

// Play the rest of the bot's own turn (capture or bust) with the policy above.
export function rollout(state, seat, rng, turnsAtStart) {
  let s = state;
  for (let i = 0; i < 400 && !s.over && s.current === seat && s.seats[seat].turns === turnsAtStart; i++) {
    s = apply(s, botAction(s), rng).state;
  }
  return s;
}

// Score lead over the best opponent. A steal moves points from them to me, so it counts twice; clan locks come through score().
export function turnValue(state, seat) {
  const mine = score(state, seat);
  const best = Math.max(...state.seats.map((_, i) => (i === seat ? -Infinity : score(state, i))));
  return mine - best;
}
