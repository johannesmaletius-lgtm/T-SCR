import { clamp, dist, type Vec } from '../sim/vec';
import type { Shot } from './director';

/**
 * Where the camera looks and how far back it stands.
 * `weight` pulls the view towards the controlled skater (player career).
 */
export function frameShot(puck: Vec, me: Vec | null, weight: number): { focus: Vec; zoom: number } {
  let x = clamp(puck.x + ((me?.x ?? puck.x) - puck.x) * weight, -19, 19);
  let z = clamp(puck.z * 0.3, -3.6, 3.6);
  if (!me) return { focus: { x, z }, zoom: 1 };
  // Never lose the skater you control: not to the sides, not below the frame.
  x = clamp(x, me.x - 11, me.x + 11);
  z = Math.max(z, me.z - 6);
  return { focus: { x, z }, zoom: 1 + clamp((dist(puck, me) - 16) / 50, 0, 0.45) };
}

/** Behind the shooter, or behind our own net while the player stands in it. Both look the same way, so the stick never turns round. */
export function penaltyShot(turn: 0 | 1, me: Vec, puck: Vec): Shot {
  if (turn === 0) {
    return { eye: { x: Math.max(-28, me.x - 6.2), y: 2.9, z: me.z * 0.75 }, target: { x: Math.min(26, me.x + 9), y: 0.5, z: me.z * 0.35 }, fov: 46 };
  }
  return { eye: { x: -29.3, y: 3.5, z: me.z * 0.4 }, target: { x: -19, y: 0.3, z: puck.z * 0.25 }, fov: 50 };
}
