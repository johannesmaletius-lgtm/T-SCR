import { benchSpot, shiftStart } from './shifts';
import { DT, activeSkaters, attackDir, emit, skaterById } from './state';
import { whistle } from './stoppage';
import type { FoulReason, MatchState, Skater, TeamId } from './types';
import { dist, fromAngle, normalize, sub } from './vec';

/** The box sits across the ice from the benches. */
export const boxSpot = (team: TeamId) => ({ x: team === 0 ? -4 : 4, z: 14.2 });

/** About two minutes of a real twenty-minute period, in game time. The full game needs longer to set up. */
export const penaltySeconds = ({ config }: MatchState) => (config.format === 5 ? Math.max(20, config.periodSeconds * 0.16) : Math.max(15, config.periodSeconds * 0.12));

/** Why a check is not allowed, or null for a clean one. */
export function foulOf(state: MatchState, s: Skater, target: Skater, onCarrier: boolean): FoulReason | null {
  if (!onCarrier && dist(state.puck.pos, target.pos) > 2.5) return 'interference';
  return fromBehind(s, target) ? 'behind' : null;
}

export function fromBehind(s: Skater, target: Skater): boolean {
  const f = fromAngle(target.facing);
  const to = normalize(sub(target.pos, s.pos));
  return f.x * to.x + f.z * to.z > 0.86;
}

/** Punishes the foul of this tick. Returns true when play was stopped. */
export function penalise(state: MatchState): boolean {
  const foul = state.foul;
  if (!foul) return false;
  state.foul = null;
  const s = skaterById(state, foul.actor);
  const team = state.teams[s.team];
  emit(state, 'penalty', s.team, { actor: s.id, target: foul.target, reason: foul.reason });
  if (team.box) {
    // Never fewer than two skaters: a second foul makes the first penalty longer.
    team.box.left = Math.min(team.box.left + penaltySeconds(state), penaltySeconds(state) * 2);
  } else {
    // With an empty net, two skaters can share the same line slot. Both must leave
    // that slot when the goalie returns, including during a pending line change.
    const companion = activeSkaters(state, s.team).find(m => m.id !== s.id && m.slot === s.slot);
    team.box = { id: s.id, role: s.role, left: penaltySeconds(state) };
    emit(state, 'shiftEnd', s.team, { actor: s.id, seconds: state.time - shiftStart(state, s.id) });
    s.onIce = false;
    s.leaving = -1;
    s.charge = -1;
    s.anim = 'bench';
    s.pos = boxSpot(s.team);
    if (companion) {
      emit(state, 'shiftEnd', s.team, { actor: companion.id, seconds: state.time - shiftStart(state, companion.id) });
      Object.assign(companion, { onIce: false, leaving: -1, charge: -1, anim: 'bench', pos: benchSpot(s.team) });
    }
  }
  whistle(state, { x: -attackDir(state, s.team) * 20, z: foul.z > 0 ? 7 : -7 });
  return true;
}

/** Fills the empty place: from the box, or from the bench if the lines have changed since. */
export function endPenalty(state: MatchState, team: TeamId) {
  const info = state.teams[team];
  if (!info.box) return;
  const { id } = info.box;
  const { slot } = skaterById(state, id);
  info.box = null;
  const next = state.skaters.find((s) => s.team === team && s.line === info.line && s.slot === slot)!;
  emit(state, 'penaltyEnd', team, { actor: id });
  if (next.onIce) return; // came on for the goalie in the meantime
  const own = next.id === id;
  const door = own ? boxSpot(team) : benchSpot(team);
  next.onIce = true;
  next.leaving = -1;
  next.stun = 0;
  next.pos = { x: door.x, z: door.z > 0 ? 13.6 : -13.6 };
  next.vel = { x: 0, z: door.z > 0 ? -2 : 2 };
  next.facing = door.z > 0 ? -Math.PI / 2 : Math.PI / 2;
  next.anim = 'idle';
  emit(state, 'shiftStart', team, { actor: next.id });
}

export function updatePenalties(state: MatchState) {
  for (const team of [0, 1] as TeamId[]) {
    const box = state.teams[team].box;
    if (!box) continue;
    box.left -= DT;
    if (box.left <= 0) endPenalty(state, team);
  }
}
