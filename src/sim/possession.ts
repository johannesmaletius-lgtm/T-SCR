import { DT, active, attackDir, blade, emit, skaterById } from './state';
import { evade } from './actions';
import { stepPuck } from './rink';
import type { MatchState, Skater, TeamId } from './types';
import { dist } from './vec';

/** Moves the puck and returns the attacking team if it went in. */
export function movePuck(state: MatchState): TeamId | null {
  const puck = state.puck;
  const carrier = puck.owner ? skaterById(state, puck.owner) : null;
  if (carrier) {
    // The blade pulls the puck along at finite speed; it is never snapped into place.
    const target = blade(carrier);
    let vx = carrier.vel.x + (target.x - puck.pos.x) * 16;
    let vz = carrier.vel.z + (target.z - puck.pos.z) * 16;
    const v = Math.hypot(vx, vz);
    if (v > 18) {
      vx *= 18 / v;
      vz *= 18 / v;
    }
    puck.vel = { x: vx, z: vz };
    if (!carrier.onIce || dist(puck.pos, carrier.pos) > 2.4) puck.owner = null;
  }
  const end = stepPuck(puck, DT, puck.owner ? 0 : 0.45);
  if (!end) return null;
  return attackDir(state, 0) === end ? 0 : 1;
}

export function gainPuck(state: MatchState, s: Skater) {
  const puck = state.puck;
  const passer = puck.passFrom ? skaterById(state, puck.passFrom) : null;
  // Receiving during your own delayed offside will be whistled, not a completed pass.
  const illegalReceive = state.config.rules && state.offside === s.team;
  if (!illegalReceive && passer && passer.id !== s.id) {
    if (passer.team === s.team) emit(state, 'passComplete', s.team, { actor: passer.id, target: s.id });
    else emit(state, 'interception', s.team, { actor: s.id, target: passer.id });
  }
  s.oneTimer = !illegalReceive && s.armed && passer?.team === s.team && passer.id !== s.id;
  puck.owner = s.id;
  puck.lastTouch = s.id;
  puck.passFrom = null;
  puck.intended = null;
  puck.shooter = null;
  const previous = state.chain.length ? skaterById(state, state.chain[state.chain.length - 1]) : null;
  if (previous && previous.team !== s.team) state.chain = [];
  if (state.chain[state.chain.length - 1] !== s.id) state.chain.push(s.id);
}

export function contestPuck(state: MatchState) {
  const puck = state.puck;
  if (puck.owner) {
    const carrier = skaterById(state, puck.owner);
    if (carrier.role === 'G') return;
    for (const foe of active(state)) {
      if (foe.team === carrier.team || foe.role === 'G' || foe.stun > 0 || foe.pickupLock > 0) continue;
      // Good defence takes the puck, good hands keep it.
      const duel = Math.max(0.3, 1 + (foe.skills.defence - carrier.skills.passing) / 80);
      if (dist(blade(foe), puck.pos) > 0.42 || state.rng.next() > 1.3 * duel * DT) continue;
      if (carrier.deke > 0) {
        evade(state, carrier, foe);
        foe.pickupLock = 0.4;
        continue;
      }
      puck.owner = null;
      puck.vel = { x: foe.vel.x * 0.5 + (state.rng.next() - 0.5) * 7, z: foe.vel.z * 0.5 + (state.rng.next() - 0.5) * 7 };
      puck.lastTouch = foe.id;
      carrier.pickupLock = 0.6;
      foe.pickupLock = 0.1;
      emit(state, 'takeaway', foe.team, { actor: foe.id, target: carrier.id });
      return;
    }
    return;
  }
  let winner: Skater | null = null;
  let best = Infinity;
  for (const s of active(state)) {
    if (s.role === 'G' || s.stun > 0 || s.pickupLock > 0) continue;
    const intended = puck.intended === s.id;
    const d = Math.min(dist(puck.pos, blade(s)), dist(puck.pos, s.pos) + 0.1);
    const relative = Math.hypot(puck.vel.x - s.vel.x, puck.vel.z - s.vel.z);
    if (d < (intended ? 1.15 : 0.62) && relative < (intended ? 30 : 17) && d < best) {
      best = d;
      winner = s;
    }
  }
  if (winner) gainPuck(state, winner);
}
