import { clamp, dist, type Vec } from '../sim/vec';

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
