import { passTarget, shotSpot } from '../sim/actions';
import { DROP } from '../sim/match';
import { skaterById } from '../sim/state';
import type { MatchState } from '../sim/types';
import { fromAngle, length, normalize, type Vec } from '../sim/vec';

export interface AimAid {
  passTo: string | null; // who would get a pass right now
  charge: number; // 0..1
  corner: Vec | null; // where the shot is aimed, only while it is held
}

/** What the player's stick is pointing at. Uses the rules of the simulation, so it never promises something else. */
export function aimAid(state: MatchState, move: Vec): AimAid | null {
  if (state.phase !== 'play' || state.config.autoplay || state.puck.owner !== state.controlledId) return null;
  const me = skaterById(state, state.controlledId);
  const pointed = length(move) > 0.2;
  const shooting = me.charge >= 0;
  return {
    passTo: passTarget(state, me, pointed ? normalize(move) : fromAngle(me.facing))?.id ?? null,
    charge: Math.max(0, me.charge),
    corner: shooting ? shotSpot(state, me, pointed ? move.z * 0.75 : 0) : null,
  };
}

/** Height of the puck above the ice before a faceoff. It touches the ice in the moment of the drop. */
export function puckHeight(state: MatchState): number {
  if (state.phase !== 'faceoff') return 0;
  const fallen = Math.max(0, 1 - Math.max(0, state.timer) / DROP);
  return 1.15 * (1 - fallen * fallen);
}
