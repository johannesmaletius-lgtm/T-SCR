import { GOAL, RINK } from '../sim/rink';
import type { MatchEvent, TeamId } from '../sim/types';
import type { Vec } from '../sim/vec';

export type Cue = 'stick' | 'shot' | 'save' | 'hit' | 'whistle' | 'goal' | 'away' | 'against' | 'horn' | 'boards' | 'post' | 'scrape' | 'ooh' | 'boo' | 'cheer';

/** `host`: whose hall it is. Away from home there is no organ for our goal, only our block. */
export function cueFor(e: MatchEvent, host: TeamId = 0): Cue | null {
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
      return e.team === 1 ? 'against' : host === 0 ? 'goal' : 'away';
    case 'periodEnd':
    case 'matchEnd':
      return 'horn';
    default:
      return null;
  }
}

/** What the home crowd says to it: a long "ooh" for a chance, boos for a penalty against their team. */
export function crowdCue(e: MatchEvent, host: TeamId = 0): Cue | null {
  if (e.type === 'save') return 'ooh';
  if (e.type === 'penalty') return e.team === host ? 'boo' : 'cheer';
  if (e.type === 'goal' && e.team === 1 && host === 1) return 'cheer';
  return null;
}

/** -1..1: where on the speakers something is, seen from the stands. Never fully on one side. */
export const panOf = (x: number, focus: number) => Math.max(-0.7, Math.min(0.7, (x - focus) / 22));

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
