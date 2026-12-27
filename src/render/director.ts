import { isInsideRink } from '../sim/rink';
import { attackDir } from '../sim/state';
import type { MatchState, TeamId } from '../sim/types';
import { clamp, type Vec } from '../sim/vec';

/** Ice-level shots that interrupt the broadcast view. Reads the match, never changes it. */
export type Cut = 'broadcast' | 'goal' | 'faceoff';
/** Shots that `main.ts` asks for while the match itself stands still. */
export type Staged = 'entrance' | 'replay' | 'final' | 'hall';

/** The two looks at a goal in the replay. */
export type Angle = 'corner' | 'net';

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

/** 0..1: how loud the supporters of one team should be right now. */
export function crowdLevel(state: MatchState, team: TeamId = 0): number {
  const lead = state.score[team] - state.score[1 - team];
  if (state.phase === 'goal') {
    const last = freshGoal(state);
    return last ? (last.team === team ? 1 : 0.04) : 0.4; // no goal: a penalty that was missed or saved
  }
  if (state.phase === 'final') return lead > 0 ? 1 : 0.12;
  if (state.phase !== 'play') return 0.12;
  let level = 0.1;
  if (state.puck.pos.x * attackDir(state, team) > 12 && state.puck.lastTouch) level += 0.18;
  for (let i = state.events.length - 1; i >= 0 && state.time - state.events[i].time < 1.6; i--) {
    const e = state.events[i];
    if (e.type === 'shot') level += e.team === team ? 0.35 : 0.1;
    if (e.type === 'save') level += 0.15;
    if (e.type === 'check') level += 0.15;
  }
  if (state.teams[1 - team].box) level += 0.12;
  if (state.period >= state.config.periods && state.clock < 40 && Math.abs(lead) <= 1) level += 0.25;
  return Math.min(0.85, level);
}

/** 0..1: hands on the head, after a goal against them and for a moment when their shot was saved. */
export function despair(state: MatchState, team: TeamId): number {
  if (state.phase === 'goal') return freshGoal(state)?.team === 1 - team ? 1 : 0;
  if (state.phase === 'final') return state.score[team] < state.score[1 - team] ? 0.8 : 0;
  if (state.phase !== 'play') return 0;
  const save = state.events.findLast((e) => state.time - e.time < 0.9 && e.type === 'save');
  return save && save.team !== team ? 0.7 : 0;
}

/** What both blocks of supporters do. The first entry is the home crowd, the second the visitors' block. */
export interface Stands {
  cheer: [number, number];
  hands: [number, number];
  scarves: number; // 0..1: held up before the game
  wave: boolean; // runs round the hall when the home side is far ahead
}

export function standsOf(state: MatchState, host: TeamId, shot?: Staged): Stands {
  const guest = (1 - host) as TeamId;
  if (shot === 'entrance') return { cheer: [0.45, 0.4], hands: [0, 0], scarves: 1, wave: false };
  if (shot === 'hall') return { cheer: [0.2, 0.1], hands: [0, 0], scarves: 0, wave: false };
  const quiet = state.phase === 'faceoff' || state.phase === 'intermission' || state.phase === 'play';
  return {
    cheer: [crowdLevel(state, host), crowdLevel(state, guest)],
    hands: [despair(state, host), despair(state, guest)],
    scarves: 0,
    wave: quiet && state.score[host] - state.score[guest] >= 3,
  };
}

/** One number for the noise in the hall: the visitors' block is small. */
export const noise = ({ cheer }: Stands) => Math.max(cheer[0], cheer[1] * 0.5);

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

/**
 * `corner`: low beside the net, following the puck. `net`: over the crossbar from behind, on the side away from
 * where the puck went in (`into`), so that no post hides it.
 */
export function replayShot(end: 1 | -1, puck: Vec, t: number, angle: Angle = 'corner', into = 0, upright = false): Shot {
  if (angle === 'net') {
    const side = into >= 0 ? -1 : 1;
    return { eye: { x: end * 29.3, y: 2.75 - t * 0.05, z: side * (1.7 - t * 0.12) }, target: { x: end * 25.1, y: 0.1, z: into * 0.6 }, fov: 50 };
  }
  // Held upright there is only room for the puck itself, from a little higher and further off.
  if (upright) return { eye: { x: end * (19 + t * 0.15), y: 3, z: 12.2 }, target: { x: puck.x * 0.94 + end * 1.4, y: 0.3, z: puck.z * 0.9 }, fov: 46 };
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
