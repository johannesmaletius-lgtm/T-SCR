import { DT, PLAYER_ID, attackDir, emit, skaterById } from './state';
import type { MatchState, Skater, TeamId } from './types';
import { dist, type Vec } from './vec';

export const benchSpot = (team: TeamId): Vec => ({ x: team === 0 ? -6 : 6, z: -14.2 });

const SHIFT = 40; // seconds before the coach wants a change

const shiftLength = (state: MatchState, team: TeamId) => (team === 0 && state.config.shifts?.[state.teams[0].line]) || SHIFT;
const TEAMS: TeamId[] = [0, 1];

const onTheIce = (state: MatchState, team: TeamId) =>
  state.skaters.filter((s) => s.team === team && s.onIce && s.line !== null);

/** Calls the other line; skaters leave on the fly from here on. */
export function callChange(state: MatchState, team: TeamId) {
  const info = state.teams[team];
  if (onTheIce(state, team).some((s) => s.leaving >= 0)) return;
  info.line = info.line === 0 ? 1 : 0;
  info.shiftTime = 0;
  for (const s of onTheIce(state, team)) if (s.line !== info.line) s.leaving = 0;
}

function swap(state: MatchState, out: Skater) {
  const line = state.teams[out.team].line;
  const next = state.skaters.find((s) => s.team === out.team && !s.onIce && s.line === line && s.role === out.role);
  out.leaving = -1;
  if (!next) return;
  if (state.puck.owner === out.id) state.puck.owner = null;
  out.onIce = false;
  out.anim = 'bench';
  out.charge = -1;
  emit(state, 'shiftEnd', out.team, { actor: out.id, seconds: state.time - shiftStart(state, out.id) });
  next.onIce = true;
  next.leaving = -1;
  next.pos = { x: benchSpot(out.team).x + (next.role === 'C' ? 0 : next.role === 'W' ? 1.2 : -1.2), z: -13.6 };
  next.vel = { x: 0, z: 2 };
  next.facing = Math.PI / 2;
  next.anim = 'idle';
  emit(state, 'shiftStart', next.team, { actor: next.id });
}

export function shiftStart(state: MatchState, id: string): number {
  for (let i = state.events.length - 1; i >= 0; i--) {
    const e = state.events[i];
    if (e.type === 'shiftStart' && e.actor === id) return e.time;
  }
  return 0;
}

export function updateShifts(state: MatchState) {
  for (const s of state.skaters) {
    if (!s.onIce && s.line !== null) s.energy = Math.min(1, s.energy + DT / 40);
    else if (s.role === 'G') s.energy = 1;
  }
  for (const team of TEAMS) {
    const info = state.teams[team];
    info.shiftTime += DT;
    // Change when it is safe: the puck is ours or deep in the other end.
    const carrier = state.puck.owner ? skaterById(state, state.puck.owner) : null;
    const deep = state.puck.pos.x * attackDir(state, team) > 7;
    const limit = shiftLength(state, team);
    if (info.shiftTime > limit && (carrier?.team === team || deep || info.shiftTime > limit + 15)) callChange(state, team);

    for (const s of onTheIce(state, team)) {
      if (s.leaving < 0) continue;
      s.leaving += DT;
      const waiting = state.puck.owner === s.id && s.id === PLAYER_ID && s.leaving < 9;
      if ((dist(s.pos, benchSpot(team)) < 1.8 && !waiting) || s.leaving > 20) swap(state, s);
    }
  }
}

/** A whistle lets tired lines change at once. */
export function changeAtStoppage(state: MatchState) {
  for (const team of TEAMS) {
    const info = state.teams[team];
    const pending = onTheIce(state, team).some((s) => s.leaving >= 0);
    if (!pending && info.shiftTime <= shiftLength(state, team) * 0.7) continue;
    if (!pending) callChange(state, team);
    for (const s of onTheIce(state, team)) if (s.leaving >= 0) swap(state, s);
  }
}
