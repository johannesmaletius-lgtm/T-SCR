import { DT, active } from './state';
import { GOAL, bounceOffBoards } from './rink';
import type { Command, MatchState, Skater } from './types';
import { angleOf, clamp, length, wrapAngle } from './vec';

export const SKATER_RADIUS = 0.45;

export function moveSkater(state: MatchState, s: Skater, command: Command) {
  let { x, z } = command.move;
  const l = Math.hypot(x, z);
  if (l > 1) {
    x /= l;
    z /= l;
  }
  const driving = s.stun <= 0 && Math.hypot(x, z) > 0.08;
  const carrying = state.puck.owner === s.id;
  const sprinting = driving && command.sprint && s.energy > 0.05;
  const goalie = s.role === 'G';
  const legs = 1 + (s.skills.skating - 60) / 250;
  const max = (goalie ? 2.2 : 7.2) * legs * (0.72 + 0.28 * s.energy) * (sprinting ? 1.28 : 1) * (carrying ? 0.93 : 1);
  let braking = false;

  if (driving) {
    const dvx = x * max - s.vel.x;
    const dvz = z * max - s.vel.z;
    braking = s.vel.x * x + s.vel.z * z < -1;
    const limit = (goalie ? 20 : braking ? 16 : 9) * DT;
    const dv = Math.hypot(dvx, dvz);
    const k = dv > limit ? limit / dv : 1;
    s.vel.x += dvx * k;
    s.vel.z += dvz * k;
  } else {
    const drag = Math.exp(-(s.stun > 0 ? 2.5 : goalie ? 8 : 0.7) * DT);
    s.vel.x *= drag;
    s.vel.z *= drag;
  }

  s.pos.x += s.vel.x * DT;
  s.pos.z += s.vel.z * DT;
  bounceOffBoards(s, SKATER_RADIUS, 0.15);
  if (!goalie) keepOutOfNets(s);

  let turn = 0;
  if (s.stun <= 0 && !goalie) {
    const speed = length(s.vel);
    const target = driving ? angleOf({ x, z }) : speed > 0.8 ? angleOf(s.vel) : s.facing;
    turn = clamp(wrapAngle(target - s.facing), -8 * DT, 8 * DT);
    s.facing = wrapAngle(s.facing + turn);
  }

  animate(state, s, driving, braking, turn);

  const load = 1 / 110 + (sprinting ? 1 / 25 : 0);
  s.energy = clamp(s.energy - load * DT, 0, 1);
}

function animate(state: MatchState, s: Skater, driving: boolean, braking: boolean, turn: number) {
  s.animTime += DT;
  const oneShot = (s.anim === 'pass' || s.anim === 'shoot' || s.anim === 'check') && s.animTime < 0.35;
  if (s.role === 'G') {
    const butterfly = s.anim === 'butterfly' && s.animTime < 0.6;
    if (!butterfly) s.anim = 'ready';
    return;
  }
  const next =
    s.stun > 0 ? 'recovery'
    : oneShot ? s.anim
    : s.charge >= 0 && state.puck.owner === s.id ? 'shotCharge'
    : braking ? 'stop'
    : Math.abs(turn) > 5 * DT ? (turn > 0 ? 'turnRight' : 'turnLeft')
    : driving ? 'push'
    : length(s.vel) > 0.5 ? 'glide'
    : 'idle';
  if (next !== s.anim) {
    s.anim = next;
    s.animTime = 0;
  }
}

function keepOutOfNets(s: Skater) {
  const minX = GOAL.line - 0.25;
  const maxX = GOAL.line + GOAL.depth + SKATER_RADIUS;
  const halfZ = GOAL.halfMouth + SKATER_RADIUS * 0.7;
  const ax = Math.abs(s.pos.x);
  if (ax <= minX || ax >= maxX || Math.abs(s.pos.z) >= halfZ) return;
  const end = Math.sign(s.pos.x);
  const front = ax - minX;
  const behind = maxX - ax;
  const side = halfZ - Math.abs(s.pos.z);
  if (side <= front && side <= behind) {
    s.pos.z = (Math.sign(s.pos.z) || 1) * halfZ;
    s.vel.z = 0;
  } else {
    s.pos.x = end * (front < behind ? minX : maxX);
    s.vel.x = 0;
  }
}

export function separateSkaters(state: MatchState) {
  const list = active(state);
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i];
      const b = list[j];
      const dx = b.pos.x - a.pos.x;
      const dz = b.pos.z - a.pos.z;
      const d = Math.hypot(dx, dz);
      const min = SKATER_RADIUS * 2;
      if (d >= min || d < 1e-6) continue;
      const nx = dx / d;
      const nz = dz / d;
      const overlap = min - d;
      const aw = a.role === 'G' ? 0 : b.role === 'G' ? 1 : 0.5; // goalies hold their ground
      a.pos.x -= nx * overlap * aw;
      a.pos.z -= nz * overlap * aw;
      b.pos.x += nx * overlap * (1 - aw);
      b.pos.z += nz * overlap * (1 - aw);
      const closing = (b.vel.x - a.vel.x) * nx + (b.vel.z - a.vel.z) * nz;
      if (closing < 0) {
        a.vel.x += nx * closing * aw;
        a.vel.z += nz * closing * aw;
        b.vel.x -= nx * closing * (1 - aw);
        b.vel.z -= nz * closing * (1 - aw);
      }
    }
  }
}
