import { powerups, roster, stages } from './content.js';

export const STEP = 1 / 60;
const MIN_X = -7.2;
const MAX_X = 7.2;
const clip = (value, min, max) => Math.min(max, Math.max(min, value));

export const emptyInput = () => ({
  move: 0, up: false, down: false, punch: false, kick: false,
  grab: false, super: false, style: false, power: false,
});

export const moves = {
  jab:       { wind: 0.085, end: 0.27, range: 1.43, damage: 6, energy: 15, push: 0.11 },
  lowJab:    { wind: 0.090, end: 0.27, range: 1.32, damage: 5, energy: 15, push: 0.09, low: true },
  kick:      { wind: 0.150, end: 0.36, range: 1.89, damage: 9, energy: 18, push: 0.19 },
  lunge:     { wind: 0.158, end: 0.41, range: 1.86, damage: 11, energy: 20, push: 0.24, step: 0.46, label: 'LUNGE STRIKE' },
  spin:      { wind: 0.202, end: 0.50, range: 2.10, damage: 13, energy: 22, push: 0.44, step: 0.28, label: 'ROUNDHOUSE' },
  sweep:     { wind: 0.160, end: 0.46, range: 1.82, damage: 11, energy: 18, push: 0.32, knock: true, low: true, label: 'SWEEP' },
  uppercut:  { wind: 0.116, end: 0.36, range: 1.48, damage: 10, energy: 17, push: 0.31, knock: true, label: 'UPPERCUT' },
  finisher:  { wind: 0.145, end: 0.40, range: 1.80, damage: 12, energy: 20, push: 0.36, knock: true, label: 'COMBO FINISH' },
  throw:     { wind: 0.117, end: 0.51, range: 1.08, damage: 14, energy: 22, push: 0.65, knock: true, label: 'THROW' },
  super:     { wind: 0.450, end: 0.82, range: 4.9, damage: 34, energy: 0, push: 0.88, knock: true },
  style:     { wind: 0.450, end: 0.82, range: 4.9, damage: 34, energy: 0, push: 0.88, knock: true },
};

function newFighter(id, index, rule) {
  return {
    id, x: index === 0 ? -2.35 : 2.35, y: 0, vy: 0,
    face: index === 0 ? 1 : -1, hp: rule.hp ?? 100, maxHp: rule.hp ?? 100,
    meter: rule.meter ?? 0, wins: 0, move: 0, crouch: false, block: false,
    attack: null, stun: 0, downed: 0, hitFlash: 0, chain: '', chainTime: 0, combo: 0, comboTime: 0,
    carrying: null, shield: 0, boost: 0,
  };
}

export function createMatch(config) {
  const rule = config.rule ?? {};
  return {
    config: {
      ids: config.ids.map((id, index) => roster[id] ? id : ['ember', 'volt'][index]),
      stage: Object.hasOwn(stages, config.stage) ? config.stage : 'foundry',
      difficulty: config.difficulty ?? 'normal',
      mode: config.mode ?? 'cpu',
      rule,
      styles: config.styles ?? [false, false],
    },
    fighters: config.ids.map((id, index) => newFighter(roster[id] ? id : ['ember', 'volt'][index], index, rule)),
    round: 1, time: rule.seconds ?? 60, phase: 'ready', wait: 2.25,
    winner: null, roundWinner: null, reason: '', serial: 0, events: [],
    freeze: 0, pickup: null, pickupClock: 8, pickupIndex: 0,
    ai: { time: 0, intent: emptyInput() },
  };
}

function emit(match, type, detail = {}) {
  match.events.push({ seq: ++match.serial, type, ...detail });
  if (match.events.length > 18) match.events.shift();
}

function resetRound(match) {
  match.round++;
  match.time = match.config.rule.seconds ?? 60;
  match.pickup = null;
  match.pickupClock = 8;
  match.fighters = match.fighters.map(({ id, wins }, index) => ({
    ...newFighter(id, index, match.config.rule), wins,
  }));
  match.phase = 'ready';
  match.wait = 2.25;
  match.roundWinner = null;
  match.reason = '';
  match.ai = { time: 0, intent: emptyInput() };
  emit(match, 'round', { round: match.round });
}

function endRound(match, reason) {
  const [p1, p2] = match.fighters;
  match.roundWinner = p1.hp === p2.hp ? null : p1.hp > p2.hp ? 0 : 1;
  if (match.roundWinner !== null) match.fighters[match.roundWinner].wins++;
  const need = match.config.rule.wins ?? 2;
  const decided = p1.wins >= need || p2.wins >= need;
  const roundLimit = need === 1 ? 1 : 3;
  match.winner = decided || match.round >= roundLimit
    ? p1.wins === p2.wins ? null : p1.wins > p2.wins ? 0 : 1
    : null;
  match.phase = 'roundOver';
  match.finished = decided || match.round >= roundLimit;
  match.reason = reason;
  match.wait = 2.45;
  emit(match, 'roundOver', { reason, winner: match.roundWinner });
}

function chooseAttack(fighter, input) {
  if (input.super || input.style) return input.style ? 'style' : 'super';
  if (input.grab || (input.punch && input.kick)) return 'throw';
  const forward = input.move === fighter.face;
  const chain = fighter.chainTime ? fighter.chain : '';
  if (input.punch) {
    if (input.down) return 'lowJab';
    if (chain === 'L') return 'uppercut';
    if (chain === 'JJ') return 'finisher';
    if (chain === 'J') return 'jab';
    return forward ? 'lunge' : 'jab';
  }
  if (input.kick) {
    if (input.down) return 'sweep';
    if (['JJ', 'JK', 'K', 'L'].includes(chain)) return 'finisher';
    if (chain === 'J') return 'kick';
    return forward ? 'spin' : 'kick';
  }
  return null;
}

function startAttack(match, fighter, input, index) {
  const kind = chooseAttack(fighter, input);
  if (!kind) return;
  const isSuper = kind === 'super' || kind === 'style';
  if (isSuper && (match.config.rule.noSuper || fighter.meter < 100 || (kind === 'style' && !match.config.styles[index]))) return;
  if (kind === 'throw' && fighter.y > 0) return;

  fighter.attack = { kind, elapsed: 0, active: false, queued: null };
  fighter.block = false;
  fighter.crouch = kind === 'lowJab' || kind === 'sweep';
  if (input.punch && !input.kick && kind === 'jab') fighter.chain = (fighter.chain === 'J' && fighter.chainTime) ? 'JJ' : 'J';
  else if (kind === 'lowJab') fighter.chain = 'L';
  else if (kind === 'kick') fighter.chain = fighter.chain === 'J' && fighter.chainTime ? 'JK' : 'K';
  else fighter.chain = '';
  fighter.chainTime = 0.61;

  if (isSuper) {
    fighter.meter = 0;
    emit(match, 'super', { side: index, style: kind === 'style', text: roster[fighter.id][kind === 'style' ? 'style' : 'super'] });
  }

  fighter.x = clip(fighter.x + (moves[kind].step ?? 0) * fighter.face, MIN_X, MAX_X);
}

function usePower(match, fighter, index) {
  const item = powerups.find(power => power.id === fighter.carrying);
  if (!item) return;
  fighter.hp = Math.min(fighter.maxHp, fighter.hp + (item.health ?? 0));
  fighter.meter = Math.min(100, fighter.meter + (item.meter ?? 0));
  fighter.shield = item.shield ?? fighter.shield;
  fighter.boost = item.boost ?? fighter.boost;
  fighter.carrying = null;
  emit(match, 'power', { side: index, text: item.name, color: item.color });
}

function tickFighter(match, fighter, input, dt, index) {
  for (const key of ['stun', 'downed', 'hitFlash', 'chainTime', 'comboTime', 'shield', 'boost']) {
    fighter[key] = Math.max(0, fighter[key] - dt);
  }
  if (fighter.y || fighter.vy) {
    fighter.vy -= 19 * dt;
    fighter.y = Math.max(0, fighter.y + fighter.vy * dt);
    if (!fighter.y) fighter.vy = 0;
  }
  if (fighter.stun || fighter.downed) {
    fighter.move = 0;
    fighter.block = false;
    return;
  }
  if (input.power) usePower(match, fighter, index);

  if (fighter.attack) {
    const attack = fighter.attack;
    if (attack.elapsed > 0.07 && chooseAttack(fighter, input)) attack.queued = { ...input };
    attack.elapsed += dt;
    if (attack.elapsed > moves[attack.kind].end * roster[fighter.id].tempo) {
      fighter.attack = null;
      if (attack.queued) startAttack(match, fighter, attack.queued, index);
    }
    fighter.move = 0;
    return;
  }

  const opponent = match.fighters[1 - index];
  if (Math.abs(opponent.x - fighter.x) > 0.05) fighter.face = opponent.x > fighter.x ? 1 : -1;
  fighter.crouch = Boolean(input.down && !fighter.y);
  fighter.block = Boolean(!fighter.y && input.move === -fighter.face);
  fighter.move = fighter.crouch ? 0 : input.move;
  if (input.up && !fighter.y && !fighter.crouch) {
    fighter.vy = 7.65;
    fighter.y = 0.01;
    fighter.block = false;
  }
  if (fighter.move) {
    const guardSpeed = fighter.block ? 0.37 : 1;
    fighter.x = clip(fighter.x + fighter.move * roster[fighter.id].speed * guardSpeed * dt, MIN_X, MAX_X);
  }
  startAttack(match, fighter, input, index);
}

function activeHit(fighter, opponent) {
  const attack = fighter.attack;
  if (!attack || attack.active) return null;
  const move = moves[attack.kind];
  if (attack.elapsed < move.wind * roster[fighter.id].tempo) return null;
  attack.active = true;
  const delta = opponent.x - fighter.x;
  if (Math.abs(delta) > move.range || delta * fighter.face < -0.12) return null;
  if (attack.kind === 'throw' && opponent.y > 0.12) return null;
  if (opponent.y - fighter.y > (attack.kind === 'uppercut' ? 1.6 : move.low ? 0.54 : 1.03)) return null;
  if (fighter.y - opponent.y > 0.95) return null;
  return { kind: attack.kind, move };
}

function applyHit(match, index, hit, simultaneous) {
  const [fighter, opponent] = [match.fighters[index], match.fighters[1 - index]];
  const { kind, move } = hit;
  const guarded = opponent.block && !opponent.y && kind !== 'throw' && (!move.low || opponent.crouch);
  const superAttack = kind === 'super' || kind === 'style';
  const reduction = opponent.shield ? 0.48 : 1;
  const amount = guarded && superAttack ? 0 : Math.max(1, Math.round(
    move.damage * (match.config.rule.damage ?? 1) * (fighter.boost ? 1.35 : 1) * reduction * (guarded ? 0.19 : 1),
  ));
  opponent.hp = Math.max(0, opponent.hp - amount);
  fighter.meter = Math.min(100, fighter.meter + move.energy * (guarded ? 0.45 : 1));
  opponent.meter = Math.min(100, opponent.meter + (superAttack ? 3 : 7));
  opponent.x = clip(opponent.x + fighter.face * move.push * (guarded ? 0.45 : 1), MIN_X, MAX_X);
  opponent.hitFlash = guarded ? 0.075 : 0.17;
  if (!guarded) {
    fighter.combo = (fighter.comboTime > 0 ? fighter.combo : 0) + 1;
    fighter.comboTime = 0.55;
    opponent.combo = 0;
    opponent.chain = '';
    opponent.chainTime = 0;
    if (!simultaneous) opponent.attack = null;
    opponent.stun = kind === 'throw' ? 0.28 : 0.19;
    if (move.knock) opponent.downed = 0.47;
  }
  match.freeze = Math.max(match.freeze, guarded ? 0.033 : superAttack ? 0.13 : 0.055);
  emit(match, guarded ? 'block' : 'hit', {
    side: index, damage: amount, combo: guarded ? 0 : fighter.combo,
    text: guarded ? 'BLOCK' : move.label ?? (superAttack ? roster[fighter.id][kind === 'style' ? 'style' : 'super'] : ''),
    x: opponent.x, y: opponent.y,
  });
}

function separateFighters(fighters) {
  const [first, second] = fighters;
  if (Math.abs(first.y - second.y) > 0.9) return;
  const gap = second.x - first.x;
  if (Math.abs(gap) >= 0.72) return;
  const direction = Math.sign(gap) || first.face;
  const middle = (first.x + second.x) / 2;
  first.x = clip(middle - direction * 0.36, MIN_X, MAX_X);
  second.x = clip(first.x + direction * 0.72, MIN_X, MAX_X);
  first.x = second.x - direction * 0.72;
}

function tickPickup(match, dt) {
  if (match.config.rule.noPickups) return;
  if (!match.pickup) {
    match.pickupClock -= dt;
    if (match.pickupClock > 0) return;
    const index = match.pickupIndex++;
    const item = powerups[(index + match.round - 1) % powerups.length];
    match.pickup = { id: item.id, x: [0, -3.3, 3.3, 0][index % 4], ttl: 8 };
    emit(match, 'pickupReady', { text: item.name });
  }
  const pickup = match.pickup;
  pickup.ttl -= dt;
  const index = match.fighters.findIndex(fighter => !fighter.carrying && fighter.y < 0.6 && Math.abs(fighter.x - pickup.x) < 0.58);
  if (index !== -1) {
    match.fighters[index].carrying = pickup.id;
    emit(match, 'pickup', { side: index, text: powerups.find(power => power.id === pickup.id).name });
  }
  if (index !== -1 || pickup.ttl <= 0) {
    match.pickup = null;
    match.pickupClock = 9;
  }
}

export function tickMatch(match, inputs, dt = STEP) {
  if (match.phase === 'over') return;
  if (match.phase !== 'fight') {
    match.wait -= dt;
    if (match.wait > 0) return;
    if (match.phase === 'ready') {
      match.phase = 'fight';
      emit(match, 'fight');
    } else if (match.finished) {
      match.phase = 'over';
      emit(match, 'matchOver', { winner: match.winner });
    } else resetRound(match);
    return;
  }
  if (match.freeze > 0) {
    match.freeze -= dt;
    for (let index = 0; index < 2; index++) {
      const fighter = match.fighters[index];
      if (fighter.attack && chooseAttack(fighter, inputs[index])) fighter.attack.queued = { ...inputs[index] };
    }
    return;
  }
  match.time = Math.max(0, match.time - dt);
  match.fighters.forEach((fighter, index) => tickFighter(match, fighter, inputs[index], dt, index));
  separateFighters(match.fighters);
  const [p1, p2] = match.fighters;
  const hits = [activeHit(p1, p2), activeHit(p2, p1)];
  hits.forEach((hit, index) => { if (hit) applyHit(match, index, hit, Boolean(hits[1 - index])); });
  if (!p1.hp || !p2.hp) endRound(match, 'K.O.');
  else if (!match.time) endRound(match, 'TIME UP');
  else tickPickup(match, dt);
}

const aiLevels = {
  easy: { think: 0.28, guard: 0.13, attack: 0.45 },
  normal: { think: 0.17, guard: 0.33, attack: 0.7 },
  hard: { think: 0.105, guard: 0.61, attack: 0.86 },
};

export function cpuInput(match, dt = STEP, random = Math.random) {
  const ai = match.ai;
  if (match.phase !== 'fight' || match.freeze > 0) return emptyInput();
  const [target, fighter] = match.fighters;
  const level = aiLevels[match.config.difficulty] ?? aiLevels.normal;
  ai.time -= dt;
  const input = { ...emptyInput(), move: ai.intent.move, down: ai.intent.down };
  if (ai.time > 0) return input;
  ai.time = level.think + random() * level.think * 0.47;
  const delta = target.x - fighter.x;
  const toward = Math.sign(delta) || fighter.face;
  const gap = Math.abs(delta);
  input.move = gap > 1.28 ? toward : 0;
  if (fighter.carrying && (fighter.carrying !== 'repair' || fighter.hp < 75)) input.power = true;
  if (target.attack && !fighter.attack && gap < 2.75 && random() < level.guard) {
    input.move = -toward;
    input.down = target.attack.kind === 'sweep';
  } else if (fighter.meter >= 100 && gap < 3.8 && !target.block && random() < level.attack && !match.config.rule.noSuper) {
    input.super = true;
  } else if (gap < 1.82 && random() < level.attack && !fighter.attack) {
    const option = random();
    if (gap < 1.05 && (target.block || option < 0.14)) input.grab = true;
    else if (option < 0.59) input.kick = true;
    else input.punch = true;
    input.down = option > 0.47 && option < 0.59;
  } else if (gap > 2 && gap < 4 && random() < 0.08) input.up = true;
  ai.intent = { move: input.move, down: input.down };
  return input;
}
