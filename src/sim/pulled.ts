import { benchSpot, shiftStart } from './shifts';
import { PLAYER_ID, attackDir, emit, skaterById } from './state';
import type { MatchState, Skater, TeamId } from './types';

const LATE = 45; // seconds before the end, less in short periods

const goalieOf = (state: MatchState, team: TeamId) => state.skaters.find((s) => s.team === team && s.role === 'G')!;

export const emptyNet = (state: MatchState, team: TeamId) => !goalieOf(state, team).onIce;

/** The skater who came on for the goalie: he does not belong to the line that is playing. */
export const isExtra = (state: MatchState, s: Skater) =>
  s.leaving < 0 && s.line !== null && s.line !== state.teams[s.team].line && emptyNet(state, s.team);

/** One or two behind at the very end of the match, and not a man down. */
function risks(state: MatchState, team: TeamId): boolean {
  const behind = state.score[team === 0 ? 1 : 0] - state.score[team];
  return state.period === state.config.periods && state.clock < Math.min(LATE, state.config.periodSeconds / 4)
    && behind > 0 && behind < 3 && !state.teams[team].box;
}

/** Takes the goalie out as soon as his team has the puck and is out of its own end. */
export function pullGoalies(state: MatchState) {
  const { owner } = state.puck;
  if (!owner) return;
  const { team } = skaterById(state, owner);
  if (emptyNet(state, team) || !risks(state, team) || state.puck.pos.x * attackDir(state, team) < -5) return;
  const resting = state.skaters.filter((s) => s.team === team && s.line !== null && !s.onIce);
  // Christopher if he is on the bench, otherwise the best shot.
  const next = resting.find((s) => s.id === PLAYER_ID) ?? resting.sort((a, b) => b.skills.shooting - a.skills.shooting)[0];
  if (!next) return;
  goalieOf(state, team).onIce = false;
  Object.assign(next, { onIce: true, leaving: -1, stun: 0, pos: { x: benchSpot(team).x, z: -13.6 }, vel: { x: 0, z: 2 }, facing: Math.PI / 2, anim: 'idle' });
  emit(state, 'goalieOut', team, { actor: next.id });
  emit(state, 'shiftStart', team, { actor: next.id });
}

/** At a faceoff he goes back in, unless his team still has to take the risk. */
export function returnGoalies(state: MatchState) {
  for (const team of [0, 1] as TeamId[]) {
    if (!emptyNet(state, team) || risks(state, team)) continue;
    for (const s of state.skaters.filter((x) => x.team === team && x.onIce && isExtra(state, x))) {
      s.onIce = false;
      s.anim = 'bench';
      s.charge = -1;
      emit(state, 'shiftEnd', team, { actor: s.id, seconds: state.time - shiftStart(state, s.id) });
    }
    goalieOf(state, team).onIce = true;
  }
}
