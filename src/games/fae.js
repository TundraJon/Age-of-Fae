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

export function legalActions(state, seat) {
  if (state.over || seat !== state.current) return [];
  const t = state.turn;
  if (t.phase === 'roll') return [{ type: 'ROLL' }];
  if (t.phase === 'choose') return targets(state, seat).map((c) => ({ type: 'CHOOSE', card: c.id }));
  // 'act': fill one line, or sacrifice one free die (forced when nothing fits, allowed by choice otherwise).
  const sacrifices = t.dice.filter((d) => d.state === 'free').map((d) => ({ type: 'SACRIFICE', ids: [d.id] }));
  return [...placeOptions(t), ...sacrifices];
}

const same = (a, b) => a.type === b.type && a.card === b.card && a.line === b.line && JSON.stringify(a.ids || null) === JSON.stringify(b.ids ? b.ids.slice().sort((x, y) => x - y) : null);

// ---- Applying actions ----

function nextTurn(s, events) {
  events.push({ type: 'TURN_ENDED', seat: s.current });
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
