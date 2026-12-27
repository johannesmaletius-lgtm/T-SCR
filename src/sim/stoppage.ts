import { activeSkaters, attackDir, emit } from './state';
import { GOAL, RINK } from './rink';
import { isExtra, returnGoalies } from './pulled';
import { changeAtStoppage } from './shifts';
import type { MatchState, Skater, TeamId } from './types';
import { clamp, type Vec } from './vec';

const DOTS: Vec[] = [
  { x: 0, z: 0 },
  ...[-20, -5.5, 5.5, 20].flatMap((x) => [{ x, z: -7 }, { x, z: 7 }]),
];

/** The centre, or whoever is left while the centre sits in the box. */
export const faceoffTaker = (state: MatchState, team: TeamId): Skater | undefined => {
  const mine = activeSkaters(state, team).sort((a, b) => Number(isExtra(state, a)) - Number(isExtra(state, b)));
  return mine.find((s) => s.role === 'C') ?? mine.find((s) => s.role === 'W') ?? mine[0];
};

export const nearestDot = (p: Vec): Vec =>
  DOTS.reduce((a, b) => (Math.hypot(b.x - p.x, b.z - p.z) < Math.hypot(a.x - p.x, a.z - p.z) ? b : a));

function stand(s: Skater, x: number, z: number, facing: number) {
  s.pos = { x: clamp(x, 1 - RINK.halfLength, RINK.halfLength - 1), z: clamp(z, 1 - RINK.halfWidth, RINK.halfWidth - 1) };
  s.vel = { x: 0, z: 0 };
  s.facing = facing;
  s.stun = 0;
  s.charge = -1;
  s.deke = 0;
  s.armed = s.oneTimer = false;
  s.anim = s.role === 'G' ? 'ready' : 'idle';
  s.ai.wait = 0;
  s.ai.wantCharge = 0;
  s.ai.held = 0;
}

export function setupFaceoff(state: MatchState, spot: Vec) {
  changeAtStoppage(state);
  returnGoalies(state);
  state.spot = { ...spot };
  state.phase = 'faceoff';
  state.timer = 1.2 + state.rng.next() * 0.8;
  state.puck = { pos: { ...spot }, vel: { x: 0, z: 0 }, owner: null, lastTouch: null, intended: null, passFrom: null, shooter: null };
  state.chain = [];
  state.lastX = spot.x;
  state.sent = state.offside = null;
  state.deadTime = 0;
  state.draw.early = false;
  const wing = spot.z > 0 ? -1 : 1;
  for (const team of [0, 1] as TeamId[]) {
    const dir = attackDir(state, team);
    const facing = dir > 0 ? 0 : Math.PI;
    const taker = faceoffTaker(state, team);
    for (const s of activeSkaters(state, team)) {
      if (s !== taker && isExtra(state, s)) stand(s, spot.x - dir * 1.2, spot.z - wing * 4.5, facing);
      else if (s === taker) stand(s, spot.x - dir * 0.85, spot.z, facing);
      else if (state.config.format === 5) {
        // Two wings beside the dot, two defenders behind it, everybody on his own side.
        const side = (s.slot < 3 ? -1 : 1) * dir;
        if (s.role === 'D') stand(s, spot.x - dir * 5.5, spot.z + side * 3, facing);
        else stand(s, spot.x - dir * 1.3, spot.z + side * 4.6, facing);
      } else if (s.role === 'W') stand(s, spot.x - dir * 1.2, spot.z + wing * 4.5, facing);
      else stand(s, spot.x - dir * 5.5, spot.z - wing * 2.5, facing);
    }
    for (const s of state.skaters) {
      if (s.team === team && s.role === 'G' && s.onIce) stand(s, -dir * (GOAL.line - 0.8), 0, facing);
    }
  }
}

export function whistle(state: MatchState, spot: Vec) {
  emit(state, 'whistle', 0);
  setupFaceoff(state, nearestDot(spot));
}
