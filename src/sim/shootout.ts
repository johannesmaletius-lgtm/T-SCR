import { createMatch, step, type MatchConfig } from './match';
import { GOAL } from './rink';
import { DT, PLAYER_ID, attackDir, blade, skaterById } from './state';
import { idleCommand, type Command, type MatchState, type TeamId } from './types';

export const ROUNDS = 5;
export const ATTEMPT_SECONDS = 12;
const AFTER = 1.5; // looking at the outcome before the next attempt
const SHOT_SECONDS = 1.6; // a shot that has not gone in by then does not count

export interface Shootout {
  match: MatchState; // its score is the score of the shootout
  turn: TeamId; // who shoots
  shooter: string;
  results: [boolean[], boolean[]];
  time: number; // of the running attempt
  shot: number; // seconds since the puck left the stick
  pause: number; // counts down after an attempt; 0 while one is running
  winner: TeamId | null;
}

/** Who has won, or null while it is still open. After five each, the first pair that differs decides. */
export function decided([us, them]: [boolean[], boolean[]]): TeamId | null {
  const goals = [us, them].map((r) => r.filter(Boolean).length);
  const length = Math.max(ROUNDS, us.length, them.length);
  if (goals[0] > goals[1] + length - them.length) return 0;
  if (goals[1] > goals[0] + length - us.length) return 1;
  return null;
}

/** The match engine with one skater, one goalie and no clock. The player shoots as Christopher and saves as our goalie. */
export function createShootout(config: Pick<MatchConfig, 'seed' | 'player' | 'squads' | 'reaction' | 'pay'>): Shootout {
  const match = createMatch({ ...config, mode: 'player', periodSeconds: 3600, periods: 1 });
  const s: Shootout = { match, turn: 0, shooter: PLAYER_ID, results: [[], []], time: 0, shot: 0, pause: 0, winner: null };
  setup(s);
  return s;
}

function setup(s: Shootout) {
  const { match, turn } = s;
  const dir = attackDir(match, turn);
  const theirs = match.skaters.filter((x) => x.team === 1 && x.role !== 'G');
  s.shooter = turn === 0 ? PLAYER_ID : theirs[s.results[1].length % theirs.length].id;
  s.time = s.shot = s.pause = 0;
  for (const x of match.skaters) {
    x.onIce = x.id === s.shooter || (x.role === 'G' && x.team !== turn);
    if (!x.onIce) continue;
    const goalie = x.role === 'G';
    Object.assign(x, {
      pos: goalie ? { x: dir * (GOAL.line - 0.7), z: 0 } : { x: dir * -2, z: turn === 1 ? (match.rng.next() - 0.5) * 9 : 0 },
      vel: { x: 0, z: 0 }, facing: (dir > 0) === goalie ? Math.PI : 0,
      energy: 1, stun: 0, charge: -1, deke: 0, checkCooldown: 0, pickupLock: 0, leaving: -1, armed: false, oneTimer: false,
      anim: goalie ? 'ready' : 'idle', animTime: 0,
    });
    x.ai = { ...x.ai, wait: 0, wantCharge: 0, held: 0, move: goalie ? { ...x.pos } : { x: 0, z: 0 }, guess: match.rng.next(), seal: match.rng.next() < 0.5 ? -1 : 1 };
  }
  const shooter = skaterById(match, s.shooter);
  match.puck = { pos: blade(shooter), vel: { x: 0, z: 0 }, owner: s.shooter, lastTouch: s.shooter, intended: null, passFrom: null, shooter: null };
  match.keeper = turn === 1 ? match.skaters.find((x) => x.role === 'G' && x.team === 0)!.id : null;
  match.controlledId = match.keeper ?? PLAYER_ID;
  match.chain = [s.shooter];
  match.phase = 'play';
}

function finish(s: Shootout, goal: boolean) {
  s.results[s.turn].push(goal);
  s.winner = decided(s.results);
  s.pause = goal ? s.match.timer : AFTER;
}

export function stepShootout(s: Shootout, command: Command) {
  const { match } = s;
  if (s.winner !== null && s.pause === 0) return;
  match.clock = match.config.periodSeconds;
  match.deadTime = 0;
  match.teams[0].shiftTime = match.teams[1].shiftTime = 0;

  if (s.pause > 0) {
    s.pause = Math.max(0, s.pause - DT);
    if (s.pause === 0) {
      if (s.winner !== null) return;
      s.turn = s.turn === 0 ? 1 : 0;
      setup(s);
      return;
    }
    // Nothing counts any more: after a miss the figures only coast.
    if (match.phase === 'goal') match.timer = Math.max(match.timer, DT * 3);
    else match.phase = 'goal';
    if (s.results[s.turn].at(-1) !== true) match.timer = 1;
    step(match, idleCommand());
    return;
  }

  const { puck } = match;
  step(match, command);
  s.time += DT;
  if (match.phase === 'goal') return finish(s, true);
  if (match.phase !== 'play') {
    match.phase = 'play'; // the goalie froze the puck
    return finish(s, false);
  }
  const end = attackDir(match, s.turn);
  const loose = match.puck.owner !== s.shooter;
  s.shot = loose ? s.shot + DT : 0;
  const caught = match.puck.owner !== null && loose;
  const past = puck.pos.x * end > GOAL.line + 0.25;
  if (caught || past || s.shot > SHOT_SECONDS || s.time > ATTEMPT_SECONDS) finish(s, false);
}
