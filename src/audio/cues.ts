import { GOAL, RINK } from '../sim/rink';
import type { MatchEvent } from '../sim/types';
import type { Vec } from '../sim/vec';

export type Cue = 'stick' | 'shot' | 'save' | 'hit' | 'whistle' | 'goal' | 'against' | 'horn' | 'boards' | 'post';

export function cueFor(e: MatchEvent): Cue | null {
  switch (e.type) {
    case 'pass':
    case 'takeaway':
    case 'faceoff':
      return 'stick';
    case 'shot':
      return 'shot';
    case 'save':
      return 'save';
    case 'check':
      return 'hit';
    case 'whistle':
      return 'whistle';
    case 'goal':
      return e.team === 0 ? 'goal' : 'against';
    case 'periodEnd':
    case 'matchEnd':
      return 'horn';
    default:
      return null;
  }
}

/** A loose puck that suddenly changes direction has hit the boards or a post. */
export function impactOf(before: Vec, after: Vec, at: Vec): 'boards' | 'post' | null {
  if (Math.hypot(after.x - before.x, after.z - before.z) < 7) return null;
  const ax = Math.abs(at.x);
  const az = Math.abs(at.z);
  if (Math.hypot(ax - GOAL.line, az - GOAL.halfMouth) < 0.3) return 'post';
  const cx = Math.max(0, ax - (RINK.halfLength - RINK.corner));
  const cz = Math.max(0, az - (RINK.halfWidth - RINK.corner));
  const wall = cx > 0 && cz > 0 ? RINK.corner - Math.hypot(cx, cz) : Math.min(RINK.halfLength - ax, RINK.halfWidth - az);
  return wall < 0.35 ? 'boards' : null;
}
