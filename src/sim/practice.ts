import { pass } from './actions';
import { createMatch, step } from './match';
import { DT, PLAYER_ID, blade, skaterById } from './state';
import { idleCommand, type Command, type MatchState, type PlayerChoice, type Skater } from './types';
import { dist, length, type Vec } from './vec';

export const GATES: Vec[] = [{ x: 3, z: 6 }, { x: 9, z: -5 }, { x: 15, z: 6 }];
export const DRILLS = ['lanes', 'receive', 'shoot', 'recover', 'call', 'deke'] as const;
export type Drill = (typeof DRILLS)[number];

export interface Practice {
  match: MatchState;
  feeder: string;
  gate: number;
  done: Partial<Record<Drill, boolean>>;
  held: number; // how long the feeder has had the puck
  loose: number;
  seen: number; // events already counted
}

/** The match engine with three people on the ice and no clock. */
export function createPractice(player: PlayerChoice): Practice {
  const match = createMatch({ seed: 1, mode: 'player', periodSeconds: 3600, periods: 1, player });
  const feeder = match.skaters.find((s) => s.team === 0 && s.line === 0 && s.id !== PLAYER_ID && s.role !== 'G')!;
  for (const s of match.skaters) s.onIce = s.id === PLAYER_ID || s === feeder || (s.role === 'G' && s.team === 1);
  match.phase = 'play';
  Object.assign(skaterById(match, PLAYER_ID), { pos: { x: -3, z: 2 }, vel: { x: 0, z: 0 }, facing: 0 });
  Object.assign(feeder, { pos: { x: 2, z: -8 }, vel: { x: 0, z: 0 }, facing: Math.PI / 2 });
  const practice: Practice = { match, feeder: feeder.id, gate: 0, done: {}, held: 0, loose: 0, seen: match.events.length };
  serve(practice, feeder);
  return practice;
}

export const drillsLeft = (p: Practice): Drill[] => DRILLS.filter((d) => !p.done[d]);

/** Hands the team mate a fresh puck. */
function serve(p: Practice, feeder: Skater) {
  const at = blade(feeder);
  Object.assign(p.match.puck, { pos: at, vel: { x: 0, z: 0 }, owner: feeder.id, lastTouch: feeder.id, intended: null, passFrom: null, shooter: null });
  p.held = 0;
  p.loose = 0;
}

export function stepPractice(p: Practice, command: Command) {
  const { match } = p;
  const feeder = skaterById(match, p.feeder);
  const me = skaterById(match, PLAYER_ID);
  const before = { owner: match.puck.owner, passFrom: match.puck.passFrom };

  // No clock, no shift changes, no dead-puck whistle; the team mate waits for his cue.
  match.clock = match.config.periodSeconds;
  match.deadTime = 0;
  match.teams[0].shiftTime = match.teams[1].shiftTime = 0;
  Object.assign(feeder.ai, { wait: 1, move: { x: 0, z: 0 }, wantCharge: 0 });
  step(match, command);
  if (match.phase === 'faceoff') {
    // A whistle or a goal: straight back to work.
    match.phase = 'play';
    serve(p, feeder);
  }

  if (me.deke > 0) p.done.deke = true;
  if (p.gate < GATES.length && dist(me.pos, GATES[p.gate]) < 1.6) p.gate++;
  if (p.gate === GATES.length) p.done.lanes = true;

  for (const e of match.events.slice(p.seen)) {
    if (e.type === 'call' && e.actor === PLAYER_ID) p.done.call = true;
    if (e.type === 'shot' && e.actor === PLAYER_ID) p.done.shoot = true;
    if (e.type === 'passComplete' && e.target === PLAYER_ID) p.done.receive = true;
  }
  p.seen = match.events.length;
  if (match.puck.owner === PLAYER_ID && before.owner === null && before.passFrom === null) p.done.recover = true;

  if (match.phase !== 'play') return;
  const { puck } = match;
  p.held = puck.owner === p.feeder ? p.held + DT : 0;
  const ready = me.calling > 0 ? 0.3 : 4;
  if (p.held > ready && dist(me.pos, feeder.pos) > 2) {
    pass(match, feeder, { ...idleCommand(), passTo: PLAYER_ID });
    p.held = 0;
  }
  const idle = puck.owner === null && length(puck.vel) < 1;
  const atGoalie = puck.owner !== null && skaterById(match, puck.owner).role === 'G';
  p.loose = idle || atGoalie ? p.loose + DT : 0;
  if (p.loose > 4) serve(p, feeder);
}
