import { act } from './actions';
import { think } from './ai';
import { updateGoalies } from './goalie';
import { moveSkater, separateSkaters } from './movement';
import { contestPuck, movePuck } from './possession';
import { endPenalty, penalise, updatePenalties } from './penalties';
import { pullGoalies } from './pulled';
import { createRng } from './rng';
import { createRoster, defaultSquads } from './roster';
import { enforceBeforePickup, enforceAfterPickup } from './rules';
import { callChange, updateShifts } from './shifts';
import { DT, PLAYER_ID, active, activeSkaters, attackDir, emit, skaterById } from './state';
import { faceoffTaker, nearestDot, setupFaceoff, whistle } from './stoppage';
import { idleCommand, type Command, type MatchState, type PlayerChoice, type Skater, type Squad, type TeamId } from './types';
import { dist, length, normalize } from './vec';

export { PLAYER_ID, attackDir, skaterById };

export type MatchConfig = MatchState['config'] & {
  player?: PlayerChoice; // used for the default squads
  squads?: [Squad, Squad];
};

export function createMatch(config: MatchConfig): MatchState {
  const { player = { position: 'W', number: 19, handedness: 'L' } as PlayerChoice, squads, ...rest } = config;
  const skaters = createRoster(squads ?? defaultSquads(player, config.format), config.format);
  // Christopher if he plays for us, otherwise whoever starts.
  const first = skaters.find((s) => s.id === PLAYER_ID && s.team === 0) ?? skaters.find((s) => s.team === 0 && s.onIce)!;
  const state: MatchState = {
    config: rest,
    rng: createRng(config.seed),
    tick: 0,
    time: 0,
    period: 1,
    clock: config.periodSeconds,
    phase: 'faceoff',
    timer: 0,
    spot: { x: 0, z: 0 },
    score: [0, 0],
    skaters,
    puck: { pos: { x: 0, z: 0 }, vel: { x: 0, z: 0 }, owner: null, lastTouch: null, intended: null, passFrom: null, shooter: null },
    events: [],
    controlledId: first.id,
    chain: [],
    teams: [{ line: 0, shiftTime: 0, box: null }, { line: 0, shiftTime: 0, box: null }],
    deadTime: 0,
    draw: { held: false, early: false },
    carrying: null,
    lastX: 0,
    sent: null,
    offside: null,
    foul: null,
  };
  setupFaceoff(state, { x: 0, z: 0 });
  for (const s of state.skaters) if (s.onIce) emit(state, 'shiftStart', s.team, { actor: s.id });
  return state;
}

/** Advances the match by one fixed tick (1/60 s). */
export function step(state: MatchState, command: Command) {
  if (state.phase === 'final') return;
  state.tick++;
  switch (state.phase) {
    case 'faceoff':
      chooseControl(state, command);
      if (pressed(state, command) && state.timer < DROP) state.draw.early = true;
      state.timer -= DT;
      if (state.timer <= 0) {
        state.phase = 'drop';
        state.timer = Math.max(0.08, 0.2 + state.rng.next() * 0.2 + (state.config.reaction ?? 0)); // CPU reaction time
      }
      break;
    case 'drop':
      dropPuck(state, command);
      break;
    case 'play':
      play(state, command);
      break;
    case 'goal':
      for (const s of active(state)) moveSkater(state, s, idleCommand());
      movePuck(state);
      state.timer -= DT;
      if (state.timer <= 0) {
        if (state.period > state.config.periods) finish(state);
        else setupFaceoff(state, { x: 0, z: 0 });
      }
      break;
    case 'intermission':
      state.timer -= DT;
      if (state.timer <= 0) {
        state.period++;
        state.clock = state.config.periodSeconds;
        for (const s of state.skaters) s.energy = Math.min(1, s.energy + 0.5);
        setupFaceoff(state, { x: 0, z: 0 });
      }
      break;
  }
}

/** The puck falls during the last moments before the drop; whoever pokes at it then is too early. */
export const DROP = 0.45;

/** A fresh press of pass or shot. A button that is simply held does not count. */
function pressed(state: MatchState, command: Command): boolean {
  const fresh = command.pass || (command.shoot && !state.draw.held);
  state.draw.held = command.shoot;
  return fresh;
}

function dropPuck(state: MatchState, command: Command) {
  const centers = ([0, 1] as TeamId[]).map((t) => faceoffTaker(state, t));
  const mine = !state.config.autoplay && centers[0]?.id === state.controlledId;
  const { early } = state.draw;
  const humanFirst = pressed(state, command) && mine && !early;
  state.timer -= DT;
  if (!humanFirst && state.timer > 0) return;
  const winner: TeamId = humanFirst ? 0 : state.rng.next() < (mine ? (early ? 0.12 : 0.3) : 0.5) ? 0 : 1;
  const dir = attackDir(state, winner);
  const center = centers[winner];
  state.phase = 'play';
  if (center) {
    // Back to the own side, unless the winner pulls it somewhere else.
    const pull = humanFirst && length(command.move) > 0.3 ? normalize(command.move) : null;
    const spread = (state.rng.next() - 0.5) * 5;
    state.puck.vel = pull ? { x: pull.x * 9, z: pull.z * 9 } : { x: -dir * 9, z: spread };
    state.puck.lastTouch = center.id;
    center.pickupLock = 0.5;
    const other = centers[winner === 0 ? 1 : 0];
    if (other) other.pickupLock = 0.5;
  }
  emit(state, 'faceoff', winner, { actor: center?.id });
}

function chooseControl(state: MatchState, command: Command) {
  if (state.config.mode === 'player') {
    state.controlledId = state.keeper ?? PLAYER_ID;
    return;
  }
  const mine = activeSkaters(state, 0);
  if (!mine.length) return;
  const byPuck = [...mine].sort((a, b) => dist(a.pos, state.puck.pos) - dist(b.pos, state.puck.pos));
  const carrier = mine.find((s) => s.id === state.puck.owner);
  const current = mine.find((s) => s.id === state.controlledId);
  if (carrier) state.controlledId = carrier.id;
  else if (command.switch) state.controlledId = (byPuck.find((s) => s.id !== state.controlledId) ?? byPuck[0]).id;
  else if (!current) state.controlledId = byPuck[0].id;
}

function play(state: MatchState, command: Command) {
  for (const s of state.skaters) {
    s.stun = Math.max(0, s.stun - DT);
    s.checkCooldown = Math.max(0, s.checkCooldown - DT);
    s.pickupLock = Math.max(0, s.pickupLock - DT);
    s.calling = Math.max(0, s.calling - DT);
    s.deke = Math.max(0, s.deke - DT);
  }
  chooseControl(state, command);
  if (command.change && skaterById(state, state.controlledId).onIce) callChange(state, 0);

  // The controlled skater acts first so that a human press is never pre-empted by the CPU.
  const list = active(state).sort((a, b) => Number(b.id === state.controlledId) - Number(a.id === state.controlledId));
  const commands = new Map<Skater, Command>();
  for (const s of list) {
    if (s.role === 'G') continue;
    const human = !state.config.autoplay && s.id === state.controlledId && s.leaving < 9;
    commands.set(s, human ? command : think(state, s));
  }
  for (const [s, c] of commands) act(state, s, c);
  if (penalise(state)) return;
  for (const [s, c] of commands) moveSkater(state, s, c);
  if (updateGoalies(state, command)) return;
  separateSkaters(state);

  const scorer = movePuck(state);
  if (enforceBeforePickup(state, scorer)) return;
  if (scorer !== null) return goal(state, scorer);
  contestPuck(state);
  bookCarry(state);
  if (enforceAfterPickup(state)) return;

  updateShifts(state);
  updatePenalties(state);
  pullGoalies(state);
  state.time += DT;
  state.clock -= DT;
  if (state.clock <= 0) return endPeriod(state);
  watchDeadPuck(state);
}

/** Writes down who kept the puck for a second or longer. */
function bookCarry(state: MatchState, over = false) {
  const { carrying } = state;
  const owner = over ? null : state.puck.owner;
  if (carrying?.id === owner) return;
  if (carrying) {
    const seconds = state.time - carrying.since;
    const s = skaterById(state, carrying.id);
    if (seconds >= 1 && s.role !== 'G') emit(state, 'carry', s.team, { actor: s.id, seconds });
  }
  state.carrying = owner ? { id: owner, since: state.time } : null;
}

function watchDeadPuck(state: MatchState) {
  const dead = !state.puck.owner && length(state.puck.vel) < 0.4;
  state.deadTime = dead ? state.deadTime + DT : 0;
  if (state.deadTime > 5) whistle(state, nearestDot(state.puck.pos));
}

/** Hockey knows no own goals: the last attacker who had the puck gets the goal, even if a defender put it in. */
function lastAttacker(state: MatchState, team: TeamId): string | undefined {
  const e = state.events.findLast((e) => e.team === team && ['shot', 'carry', 'passComplete', 'interception', 'takeaway'].includes(e.type));
  return e?.type === 'passComplete' ? e.target : e?.actor;
}

function goal(state: MatchState, team: TeamId) {
  state.score[team]++;
  const own = (id: string | null | undefined) => (id && skaterById(state, id).team === team ? id : undefined);
  const chain = state.chain.filter((id) => own(id));
  const scorer = own(state.puck.shooter) ?? own(state.puck.lastTouch) ?? chain[chain.length - 1] ?? lastAttacker(state, team);
  const assists = [...new Set(chain.filter((id) => id !== scorer).reverse())].slice(0, 2);
  emit(state, 'goal', team, {
    actor: scorer,
    assists,
    onIce: active(state).filter((s) => s.role !== 'G').map((s) => s.id),
  });
  // A power-play goal brings the short side back to full strength.
  const other: TeamId = team === 0 ? 1 : 0;
  if (state.teams[other].box && !state.teams[team].box) endPenalty(state, other);
  state.puck.owner = null;
  state.puck.shooter = null;
  state.puck.passFrom = null;
  state.puck.vel = { x: state.puck.vel.x * 0.1, z: state.puck.vel.z * 0.1 };
  state.phase = 'goal';
  state.timer = 3;
}

function endPeriod(state: MatchState) {
  state.clock = 0;
  emit(state, 'periodEnd', 0);
  const overtime = state.period > state.config.periods;
  const tied = state.score[0] === state.score[1];
  if (!tied && state.period >= state.config.periods) return finish(state);
  if (overtime && !state.config.decisive) return finish(state);
  state.phase = 'intermission';
  state.timer = state.config.intermission ?? 2.5;
}

function finish(state: MatchState) {
  bookCarry(state, true);
  for (const s of state.skaters) if (s.onIce && s.role !== 'G') emit(state, 'shiftEnd', s.team, { actor: s.id });
  state.phase = 'final';
  state.clock = 0;
  emit(state, 'matchEnd', 0);
}
