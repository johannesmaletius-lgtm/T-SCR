import type { EventType, MatchEvent, MatchState, Skater, TeamId } from './types';
import { fromAngle, type Vec } from './vec';

export const DT = 1 / 60;
export const PLAYER_ID = 'h-christopher';

export const skaterById = (state: MatchState, id: string): Skater => state.skaters.find((s) => s.id === id)!;

/** +1 when the team currently attacks the +x goal. Ends switch every period. */
export const attackDir = (state: MatchState, team: TeamId): 1 | -1 =>
  (state.period % 2 === 1) === (team === 0) ? 1 : -1;

/** The box is empty on our side and full on theirs. */
export const powerPlay = (state: MatchState, team: TeamId) => !!state.teams[team === 0 ? 1 : 0].box && !state.teams[team].box;
export const shortHanded = (state: MatchState, team: TeamId) => powerPlay(state, team === 0 ? 1 : 0);

export const active = (state: MatchState): Skater[] => state.skaters.filter((s) => s.onIce);

export const activeSkaters = (state: MatchState, team: TeamId): Skater[] =>
  state.skaters.filter((s) => s.onIce && s.team === team && s.role !== 'G');

export function emit(state: MatchState, type: EventType, team: TeamId, extra: Partial<MatchEvent> = {}) {
  state.events.push({
    id: state.events.length + 1,
    time: state.time,
    period: state.period,
    type,
    team,
    pos: { ...state.puck.pos },
    ...extra,
  });
}

/** Where the stick blade rests: ahead of the skater, on the shooting side. */
export function blade(s: Skater): Vec {
  const f = fromAngle(s.facing);
  const side = s.handedness === 'R' ? 0.28 : -0.28;
  return { x: s.pos.x + f.x * 0.75 - f.z * side, z: s.pos.z + f.z * 0.75 + f.x * side };
}
