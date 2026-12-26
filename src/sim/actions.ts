import { DT, activeSkaters, attackDir, emit } from './state';
import { foulOf } from './penalties';
import { GOAL } from './rink';
import type { Command, MatchState, Skater } from './types';
import { angleOf, clamp, dist, fromAngle, length, normalize, sub, type Vec } from './vec';

function release(state: MatchState, from: Skater, velocity: Vec) {
  state.puck.owner = null;
  state.puck.vel = velocity;
  state.puck.lastTouch = from.id;
  from.pickupLock = 0.35;
}

function aimDirection(s: Skater, command: Command): Vec {
  return length(command.move) > 0.2 ? normalize(command.move) : fromAngle(s.facing);
}

export function passTarget(state: MatchState, from: Skater, aim: Vec): Skater | null {
  let best: Skater | null = null;
  let bestScore = -Infinity;
  for (const mate of activeSkaters(state, from.team)) {
    if (mate === from || mate.leaving >= 0) continue;
    const to = normalize(sub(mate.pos, from.pos));
    const cos = to.x * aim.x + to.z * aim.z;
    if (cos < 0.3) continue;
    const score = cos * 2 - dist(from.pos, mate.pos) / 40;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

export function pass(state: MatchState, s: Skater, command: Command) {
  const aim = aimDirection(s, command);
  const target = command.passTo
    ? activeSkaters(state, s.team).find((m) => m.id === command.passTo) ?? null
    : passTarget(state, s, aim);
  let dir = aim;
  let speed = 14;
  if (target) {
    speed = clamp(9 + dist(state.puck.pos, target.pos) * 0.8, 11, 24);
    const time = dist(state.puck.pos, target.pos) / speed;
    const lead = { x: target.pos.x + target.vel.x * time * 0.85, z: target.pos.z + target.vel.z * time * 0.85 };
    dir = normalize(sub(lead, state.puck.pos));
  }
  const touch = clamp(1 - (s.skills.passing - 60) / 80, 0.4, 2);
  const angle = angleOf(dir) + (state.rng.next() - 0.5) * 0.06 * (1.6 - s.energy) * touch;
  release(state, s, { x: Math.cos(angle) * speed, z: Math.sin(angle) * speed });
  state.puck.passFrom = s.id;
  state.puck.intended = target?.id ?? null;
  state.puck.shooter = null;
  s.anim = 'pass';
  s.animTime = 0;
  s.charge = -1;
  emit(state, 'pass', s.team, { actor: s.id, target: target?.id });
}

export function shoot(state: MatchState, s: Skater, command: Command) {
  const end = attackDir(state, s.team);
  const chosen = command.aimZ ?? (length(command.move) > 0.2 ? command.move.z * 0.75 : (state.rng.next() - 0.5) * 1.2);
  const target = { x: end * GOAL.line, z: clamp(chosen, -0.78, 0.78) };
  const toGoal = sub(target, state.puck.pos);
  const backhand = fromAngle(s.facing).x * end < -0.2;
  const speed = (19 + 15 * s.charge) * (backhand ? 0.72 : 1) * (1 + (s.skills.shooting - 60) / 300);
  const touch = clamp(1 - (s.skills.shooting - 60) / 80, 0.4, 2);
  const error = (state.rng.next() - 0.5) * (0.02 + 0.07 * (1 - s.energy) + 0.02 * s.charge + (backhand ? 0.07 : 0)) * touch;
  const angle = angleOf(toGoal) + error;
  release(state, s, { x: Math.cos(angle) * speed, z: Math.sin(angle) * speed });
  state.puck.shooter = s.id;
  state.puck.passFrom = null;
  state.puck.intended = null;
  s.anim = 'shoot';
  s.animTime = 0;
  s.charge = -1;
  if (length(toGoal) < 34) emit(state, 'shot', s.team, { actor: s.id });
}

export function check(state: MatchState, s: Skater) {
  const f = fromAngle(s.facing);
  s.vel.x += f.x * 3;
  s.vel.z += f.z * 3;
  s.checkCooldown = 1.3;
  s.energy = Math.max(0, s.energy - 0.035);
  s.anim = 'check';
  s.animTime = 0;
  let target: Skater | null = null;
  let best = 1.7;
  for (const foe of activeSkaters(state, s.team === 0 ? 1 : 0)) {
    const d = dist(s.pos, foe.pos);
    const to = normalize(sub(foe.pos, s.pos));
    if (d < best && to.x * f.x + to.z * f.z > 0.4) {
      best = d;
      target = foe;
    }
  }
  if (!target) return;
  const onCarrier = state.puck.owner === target.id;
  const reason = foulOf(state, s, target, onCarrier);
  if (reason) state.foul = { actor: s.id, target: target.id, reason, z: s.pos.z };
  target.stun = 0.8;
  target.charge = -1;
  target.vel = { x: f.x * 5, z: f.z * 5 };
  emit(state, 'check', s.team, { actor: s.id, target: target.id, onCarrier });
  if (onCarrier) {
    release(state, target, { x: f.x * 5 + (state.rng.next() - 0.5) * 3, z: f.z * 5 + (state.rng.next() - 0.5) * 3 });
    target.pickupLock = 1;
    state.puck.intended = null;
    state.puck.passFrom = null;
  }
}

/** Applies the button part of a command; skating is handled by movement. */
export function act(state: MatchState, s: Skater, command: Command) {
  if (s.stun > 0 || s.role === 'G') return;
  if (command.check && s.checkCooldown <= 0 && state.puck.owner !== s.id) check(state, s);
  if (state.puck.owner !== s.id) {
    s.charge = -1;
    const carrier = state.puck.owner ? state.skaters.find((m) => m.id === state.puck.owner) : null;
    if (command.pass && carrier && carrier.team === s.team && s.calling <= 0) {
      s.calling = 1.6;
      emit(state, 'call', s.team, { actor: s.id });
    }
    return;
  }
  if (command.pass) pass(state, s, command);
  else if (command.shoot) s.charge = Math.min(1, Math.max(0, s.charge) + DT / 0.8);
  else if (s.charge >= 0) shoot(state, s, command);
}
