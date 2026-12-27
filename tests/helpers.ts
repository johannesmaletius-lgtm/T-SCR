import { createMatch, skaterById, step, type MatchConfig } from '../src/sim/match';
import { idleCommand, type Command, type MatchState } from '../src/sim/types';
import { simulateMatch } from '../src/sim/simulate';

export const newMatch = (over: Partial<MatchConfig> = {}) =>
  createMatch({ seed: 7, mode: 'player', periodSeconds: 120, periods: 3, ...over });

export const cmd = (over: Partial<Command> = {}): Command => ({ ...idleCommand(), ...over });

export function stepFor(state: MatchState, seconds: number, command: Command = idleCommand()) {
  for (let i = 0; i < Math.round(seconds * 60); i++) step(state, command);
}

/** Puts only the listed skaters on the ice and starts play, so a scenario is not disturbed. */
export function scenario(state: MatchState, ids: string[]) {
  for (const s of state.skaters) s.onIce = ids.includes(s.id);
  state.phase = 'play';
}

export function place(state: MatchState, id: string, x: number, z: number, facing = 0) {
  const s = skaterById(state, id);
  Object.assign(s, { pos: { x, z }, vel: { x: 0, z: 0 }, facing });
  return s;
}

export function givePuck(state: MatchState, id: string) {
  const s = skaterById(state, id);
  state.puck.pos = { x: s.pos.x + Math.cos(s.facing) * 0.8, z: s.pos.z + Math.sin(s.facing) * 0.8 };
  state.puck.vel = { x: 0, z: 0 };
  state.puck.owner = id;
  state.puck.lastTouch = id;
}

export const eventsOf = (state: MatchState, type: string) => state.events.filter((e) => e.type === type);

/** A match by the CPU that counts as played by hand. */
export function playedMatch(config: MatchConfig): MatchState {
  const match = simulateMatch(config);
  match.config.autoplay = false;
  return match;
}
