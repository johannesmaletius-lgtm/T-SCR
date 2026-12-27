import { isInsideRink } from '../sim/rink';
import { attackDir } from '../sim/state';
import type { MatchState } from '../sim/types';
import { clamp, type Vec } from '../sim/vec';

/** Ice-level shots that interrupt the broadcast view. Reads the match, never changes it. */
export type Cut = 'broadcast' | 'goal' | 'faceoff';
/** Shots that `main.ts` asks for while the match itself stands still. */
export type Staged = 'entrance' | 'replay' | 'final' | 'hall';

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

/** The goal that has just stopped play. The clock stands still, so it carries the present time. */
export const freshGoal = (state: MatchState) => state.events.findLast((e) => e.type === 'goal' && state.time - e.time < 0.1);

/** 0..1: how loud the hall should be right now. */
export function crowdLevel(state: MatchState): number {
  const [us, them] = state.score;
  if (state.phase === 'goal') {
    const last = freshGoal(state);
    return last ? (last.team === 0 ? 1 : 0.04) : 0.4; // no goal: a penalty that was missed or saved
  }
  if (state.phase === 'final') return us > them ? 1 : 0.12;
  if (state.phase !== 'play') return 0.12;
  let level = 0.1;
  if (state.puck.pos.x * attackDir(state, 0) > 12 && state.puck.lastTouch) level += 0.18;
  for (let i = state.events.length - 1; i >= 0 && state.time - state.events[i].time < 1.6; i--) {
    const e = state.events[i];
    if (e.type === 'shot') level += e.team === 0 ? 0.35 : 0.1;
    if (e.type === 'save') level += 0.15;
    if (e.type === 'check') level += 0.15;
  }
  if (state.teams[1].box) level += 0.12;
  if (state.period >= state.config.periods && state.clock < 40 && Math.abs(us - them) <= 1) level += 0.25;
  return Math.min(0.85, level);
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

export const ENTRANCE = 7.2; // seconds
const LOW = 3.6; // when the entrance cuts from the roof down to the ice

/** House lights during the entrance: dark at first, full for the faceoff. */
export const houseLights = (t: number) => (t < LOW ? 0.3 : clamp(0.3 + ((t - LOW) / (ENTRANCE - LOW)) * 0.9, 0, 1));

/** From under the roof across the full stands, then low along our first line. */
export function entranceShot(t: number): Shot {
  if (t < LOW) return { eye: { x: -25 + t * 2.4, y: 9.2 - t * 0.75, z: 12.5 }, target: { x: 3 + t, y: 2.4, z: -12 }, fov: 50 };
  const s = t - LOW;
  return { eye: { x: 2.6 - s * 0.45, y: 0.95 + s * 0.06, z: 5.4 - s * 0.25 }, target: { x: -1.9, y: 1.15, z: 0.4 }, fov: 40 };
}

/** Low in the corner beside the net, following the puck. */
export function replayShot(end: 1 | -1, puck: Vec, t: number): Shot {
  return { eye: { x: end * (20.5 + t * 0.15), y: 1.7, z: 10.4 - t * 0.12 }, target: { x: puck.x * 0.85 + end * 3.4, y: 0.7, z: puck.z * 0.8 }, fov: 36 };
}

/** After the last whistle: up and away from the middle of the celebration. */
export function finalShot(at: Vec, t: number): Shot {
  // Always from the open middle of the ice, never from inside the boards.
  const a = (Math.hypot(at.x, at.z) > 4 ? Math.atan2(-at.z, -at.x) : 1.1) - 0.4 + t * 0.16;
  const d = 5 + t * 0.8;
  const eye = { x: clamp(at.x + Math.cos(a) * d, -27, 27), z: clamp(at.z + Math.sin(a) * d, -12.5, 12.5) };
  return { eye: { x: eye.x, y: 1.4 + t * 0.45, z: eye.z }, target: { x: at.x, y: 1.1, z: at.z }, fov: 44 };
}

/** A slow turn through the hall, behind text. */
export function hallShot(t: number): Shot {
  const a = 0.9 + t * 0.025;
  return { eye: { x: Math.cos(a) * 21, y: 6.4, z: Math.sin(a) * 11 }, target: { x: -Math.cos(a) * 9, y: 4.2, z: -Math.sin(a) * 14 }, fov: 52 };
}
