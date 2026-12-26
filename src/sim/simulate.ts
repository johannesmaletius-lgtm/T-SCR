import { createMatch, step, type MatchConfig } from './match';
import { idleCommand, type MatchState } from './types';

/** Plays a whole match with the CPU on both sides, using the same engine as a played one. */
export function simulateMatch(config: MatchConfig): MatchState {
  const state = createMatch({ ...config, autoplay: true });
  const idle = idleCommand();
  // Bounded at an hour of play so that a bug can never hang the game.
  for (let i = 0; i < 60 * 3600 && state.phase !== 'final'; i++) step(state, idle);
  return state;
}
