import { PLAYER_ID, skaterById } from './state';
import { benchSpot } from './shifts';
import type { MatchState } from './types';
import { dist } from './vec';

/** The team mate who plays Christopher's position in the other line. */
export const counterpart = (state: MatchState) => {
  const me = skaterById(state, PLAYER_ID);
  return state.skaters.find((s) => s.team === me.team && s.role === me.role && s.slot === me.slot && s.id !== me.id)!;
};

export const isBenched = (state: MatchState) => state.config.mode === 'player' && !skaterById(state, PLAYER_ID).onIce;

/** Christopher's line has been called and the man he replaces is nearly at the bench. */
export function nearlyOn(state: MatchState): boolean {
  const other = counterpart(state);
  return isBenched(state) && other.onIce && other.leaving >= 0 && dist(other.pos, benchSpot(other.team)) < 7;
}

/**
 * Whether time on the bench should be wound forward right now. `toggled` is the player's wish to do
 * the opposite of the setting for this stay on the bench. Goals and his own change are never skipped.
 */
export function windForward(state: MatchState, automatic: boolean, toggled: boolean): boolean {
  if (!isBenched(state) || automatic === toggled) return false;
  return state.phase !== 'goal' && state.phase !== 'intermission' && state.phase !== 'final' && !nearlyOn(state);
}
