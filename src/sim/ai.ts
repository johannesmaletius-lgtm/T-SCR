import { idleCommand, type Command, type MatchState, type Skater } from './types';

export function think(_state: MatchState, _s: Skater): Command {
  return idleCommand();
}
