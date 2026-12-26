import { isInsideRink } from '../sim/rink';
import type { MatchState } from '../sim/types';
import { clamp, type Vec } from '../sim/vec';

/** Ice-level shots that interrupt the broadcast view. Reads the match, never changes it. */
export type Cut = 'broadcast' | 'goal' | 'faceoff';

export interface Shot {
  eye: { x: number; y: number; z: number };
  target: { x: number; y: number; z: number };
  fov: number;
}

const GOAL_PAUSE = 3; // length of the 'goal' phase in seconds
const GOAL_HOLD = 0.5; // the broadcast view shows the puck in the net first
const FACEOFF_RETURN = 0.6; // back to the broadcast view before the puck drops

export function chooseCut(state: MatchState): Cut {
  if (state.phase === 'goal' && state.timer <= GOAL_PAUSE - GOAL_HOLD) return 'goal';
  const centre = state.spot.x === 0 && state.spot.z === 0;
  if (state.phase === 'faceoff' && centre && state.timer > FACEOFF_RETURN) return 'faceoff';
  return 'broadcast';
}

const DISTANCE = 4.4;

/** Distance from p to the line of sight between a and b. */
function clearance(p: Vec, a: Vec, b: Vec): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const t = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz), 0, 1);
  return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t);
}

/**
 * Direction (radians) from the scorer to the camera. Prefers a three-quarter view with the net
 * behind him, and moves round until the camera is on the ice and nobody stands in the way.
 */
export function goalAngle(scorer: Vec, end: 1 | -1, others: Vec[]): number {
  const preferred = end > 0 ? Math.PI * 0.7 : Math.PI * 0.3; // back up the ice, on the open south side
  let best = preferred;
  let bestScore = -Infinity;
  for (let i = 0; i < 24; i++) {
    const angle = preferred + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 12);
    const eye = { x: scorer.x + Math.cos(angle) * DISTANCE, z: scorer.z + Math.sin(angle) * DISTANCE };
    const clear = Math.min(1.3, ...others.map((p) => clearance(p, scorer, eye)));
    const score = clear * 2 - Math.ceil(i / 2) * 0.12 - (isInsideRink(eye, 0.8) ? 0 : 10);
    if (score > bestScore + 1e-9) {
      best = angle;
      bestScore = score;
    }
  }
  return best;
}

/** Low, close and slowly drifting round the scorer. `t` is seconds since the cut. */
export function goalShot(scorer: Vec, angle: number, t: number): Shot {
  const a = angle + t * 0.07;
  const d = DISTANCE - t * 0.2;
  return {
    eye: { x: scorer.x + Math.cos(a) * d, y: 1.25, z: scorer.z + Math.sin(a) * d },
    target: { x: scorer.x, y: 1.05, z: scorer.z },
    fov: 42,
  };
}

/** Both centres in profile, pushing in. */
export function faceoffShot(spot: Vec, t: number): Shot {
  return {
    eye: { x: spot.x - 1.5 + t * 0.5, y: 1.3, z: spot.z + 5 - t * 0.7 },
    target: { x: spot.x, y: 0.8, z: spot.z },
    fov: 40,
  };
}
