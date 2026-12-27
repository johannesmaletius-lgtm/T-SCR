import { GOAL, RINK } from './rink';
import { activeSkaters, attackDir, emit, shortHanded, skaterById } from './state';
import { whistle } from './stoppage';
import type { MatchState, Skater, TeamId } from './types';
import { dist } from './vec';

// Offside and icing, simplified for this game. They are not the rule book of any league.

const LINE = RINK.blueLine;
/** Half a metre of goodwill: nobody is called for a skate tip. */
const TOLERANCE = 0.5;

const up = (state: MatchState, team: TeamId, x: number) => x * attackDir(state, team);
const inZone = (state: MatchState, s: Skater) => up(state, s.team, s.pos.x) > LINE + TOLERANCE;

/** Skaters who are in the attacking zone before the puck. */
export const early = (state: MatchState, team: TeamId): Skater[] => activeSkaters(state, team).filter((s) => s.id !== state.puck.owner && inZone(state, s));

/** He should get back behind the blue line, or the next pass will be whistled. */
export function standsOffside(state: MatchState, s: Skater): boolean {
  if (!state.config.rules || state.phase !== 'play' || s.id === state.puck.owner || !inZone(state, s)) return false;
  if (state.offside === s.team) return true;
  const { lastTouch, pos } = state.puck;
  return up(state, s.team, pos.x) <= LINE && !!lastTouch && skaterById(state, lastTouch).team === s.team;
}

/** Check crossings on the free puck, before a new owner can hide the entry or icing. */
export function enforceBeforePickup(state: MatchState, scorer: TeamId | null): boolean {
  const before = state.lastX;
  state.lastX = state.puck.pos.x;
  if (!state.config.rules) return false;
  return offside(state, before, scorer) || (scorer === null && icing(state));
}

/** A delayed offside ends in a whistle if the attacking team then takes possession. */
export function enforceAfterPickup(state: MatchState): boolean {
  return state.config.rules ? offside(state, state.lastX) : false;
}

/**
 * The puck goes over the blue line while a team mate is already there. If the puck is carried in, that is
 * offside at once. After a pass or a shot the call waits: once everybody has come back out, play goes on.
 */
function offside(state: MatchState, before: number, scorer: TeamId | null = null): boolean {
  const { puck } = state;
  const toucher = puck.lastTouch ? skaterById(state, puck.lastTouch) : null;
  if (toucher && state.offside === null) {
    const { team } = toucher;
    if (up(state, team, before) <= LINE && up(state, team, puck.pos.x) > LINE && early(state, team).length) state.offside = team;
  }
  if (state.offside === null) return false;
  const team = state.offside;
  const owner = puck.owner ? skaterById(state, puck.owner) : null;
  if (owner?.team === team || (scorer === team && early(state, team).length > 0)) {
    const actor = early(state, team)[0] ?? owner!;
    emit(state, 'offside', team, { actor: actor.id });
    whistle(state, { x: attackDir(state, team) * 5.5, z: puck.pos.z });
    return true;
  }
  if (owner || up(state, team, puck.pos.x) <= LINE || !early(state, team).length) state.offside = null;
  return false;
}

/** The puck is hit from the own half over the far goal line and a defender gets there first. A short-handed team may do that. */
function icing(state: MatchState): boolean {
  const { puck, sent } = state;
  if (!sent) return false;
  if (puck.owner || puck.lastTouch !== sent.id || shortHanded(state, sent.team)) {
    state.sent = null;
    return false;
  }
  if (up(state, sent.team, puck.pos.x) <= GOAL.line + 0.1) return false;
  state.sent = null;
  const closest = (team: TeamId) => Math.min(99, ...activeSkaters(state, team).map((s) => dist(s.pos, puck.pos)));
  if (closest(sent.team) < closest(sent.team === 0 ? 1 : 0)) return false;
  emit(state, 'icing', sent.team, { actor: sent.id });
  whistle(state, { x: -attackDir(state, sent.team) * 20, z: puck.pos.z > 0 ? 7 : -7 });
  return true;
}
