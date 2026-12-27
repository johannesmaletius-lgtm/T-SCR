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

/** On the ice behind the controlled skater, looking at the goal his team attacks. A puck behind him makes the camera step back. */
export function chaseShot(me: Vec, puck: Vec, dir: 1 | -1): Shot {
  const behind = clamp((me.x - puck.x) * dir, 0, 14);
  const wanted = me.x * dir - 8.5 - behind * 0.7;
  const x = Math.max(-28.6, wanted);
  // No room behind the net: the camera climbs instead.
  const y = 4 + behind * 0.22 + (x - wanted) * 0.62;
  const z = clamp(me.z * 0.86 + (puck.z - me.z) * 0.1, -13.2, 13.2);
  const ahead = clamp(5 - behind * 0.5 - (x - wanted) * 0.4, -1, 5);
  return {
    eye: { x: x * dir, y, z },
    target: { x: (me.x * dir + ahead) * dir, y: 0.6, z: me.z * 0.88 + clamp((puck.z - me.z) * 0.35, -4, 4) },
    fov: 50,
  };
}

const UPRIGHT = { fov: 44, pitch: (47 * Math.PI) / 180 };
const EDGE = 16.4; // sideways the picture ends just behind the boards

/**
 * A phone held upright sees a narrow strip, so the camera looks down along the rink from behind our own team:
 * attack goes up the screen. Free of bends: it only slides and, when the puck is far to the side, steps back.
 */
export function uprightShot(puck: Vec, me: Vec | null, dir: 1 | -1, aspect: number): Shot {
  const at = me ?? puck;
  const across = Math.abs(puck.z - at.z);
  const wide = clamp(across + 6, 12.5, 19);
  const along = at.x * dir + (puck.x - at.x) * dir * 0.35 + 3;
  // Between the scoreboard above and the controls below: never further from the middle than this.
  const u = clamp(clamp(along, -20, 20), at.x * dir - 8, at.x * dir + 6);
  const half = wide / 2 - 1.6;
  const middle = clamp(at.z + (puck.z - at.z) * 0.5, wide / 2 - EDGE, EDGE - wide / 2);
  const z = clamp(middle, at.z - half, at.z + half);
  const far = wide / (2 * Math.tan((UPRIGHT.fov * Math.PI) / 360) * Math.min(aspect, 0.5));
  return {
    eye: { x: (u - Math.cos(UPRIGHT.pitch) * far) * dir, y: Math.sin(UPRIGHT.pitch) * far, z },
    target: { x: u * dir, y: 0, z },
    fov: UPRIGHT.fov,
  };
}

/** For cameras that look along the rink: up on the stick is away from the camera. */
export const turnStick = (move: Vec, dir: 1 | -1): Vec => ({ x: -move.z * dir, z: move.x * dir });

/** Where to put the arrow for something that is outside the picture, or null if it is inside. Strips covered by plates or buttons do not count as picture. */
export function edgeMark(at: { x: number; y: number; behind: boolean }, width: number, height: number, covered = { top: 0, bottom: 0 }): { x: number; y: number; angle: number } | null {
  const low = height - covered.bottom;
  if (!at.behind && at.x >= 0 && at.x <= width && at.y >= covered.top && at.y <= low) return null;
  const cx = width / 2;
  const cy = (covered.top + low) / 2;
  // Behind the camera the projection is mirrored.
  const dx = at.behind ? cx - at.x : at.x - cx;
  const dy = at.behind ? Math.abs(at.y - cy) + 1 : at.y - cy;
  const k = Math.min((cx - 44) / Math.max(1e-6, Math.abs(dx)), ((low - covered.top) / 2 - 44) / Math.max(1e-6, Math.abs(dy)));
  return { x: cx + dx * k, y: cy + dy * k, angle: Math.atan2(dy, dx) };
}
