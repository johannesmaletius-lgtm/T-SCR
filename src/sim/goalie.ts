import { pass } from './actions';
import { moveSkater } from './movement';
import { GOAL, PUCK_RADIUS } from './rink';
import { DT, activeSkaters, attackDir, emit, skaterById } from './state';
import { whistle } from './stoppage';
import { idleCommand, type Command, type MatchState, type Skater, type TeamId } from './types';
import { angleOf, clamp, dist, distToSegment, length, normalize, sub, type Vec } from './vec';

// Balance knobs.
const REACTION = 0.2; // seconds before a goalie reads a shot
const REACH = 0.42;
const REACH_DOWN = 0.56; // butterfly
const MISREAD = 0.7; // meters of error when guessing where a shot goes
const CLOSE = 7; // meters from the net
const SET = 0.55; // share of the reaction time that is left when he is set
const READ = 0.35; // a wind-up this long gives the shot away: he stays with the puck instead of trailing it
const DEPTH = 1.05; // how far the goalie comes out to cut the angle
const RUSH_DEPTH = 2; // and against somebody who comes in alone: less net to see, more room for a deke

/** Returns true when a goalie stopped play. */
export function updateGoalies(state: MatchState, command: Command): boolean {
  for (const g of state.skaters) {
    if (!g.onIce || g.role !== 'G') continue;
    if (state.puck.owner === g.id) {
      if (holdPuck(state, g)) return true;
    } else {
      if (g.id === state.keeper) steer(state, g, command);
      else position(state, g);
      save(state, g);
    }
  }
  return false;
}

const foeOf = (team: TeamId): TeamId => (team === 0 ? 1 : 0);

function shotAgainst(state: MatchState, g: Skater): boolean {
  const { shooter } = state.puck;
  return !!shooter && skaterById(state, shooter).team !== g.team;
}

/** In the crowd of the full game somebody can stand in his sight. */
function screened(state: MatchState, g: Skater): boolean {
  if (state.config.format !== 5) return false;
  const { pos, vel } = state.puck;
  const ahead = { x: pos.x + vel.x, z: pos.z + vel.z };
  return state.skaters.some((s) => s.onIce && s.role !== 'G' && s.id !== state.puck.shooter && dist(s.pos, g.pos) < 6 && dist(s.pos, pos) > 1.5 && distToSegment(s.pos, pos, ahead) < 0.75);
}

/** Somebody comes in with nobody between him and the net. */
function alone(state: MatchState, g: Skater): boolean {
  const { owner, pos } = state.puck;
  if (!owner || skaterById(state, owner).team === g.team) return false;
  const goal = { x: -attackDir(state, g.team) * GOAL.line, z: 0 };
  const d = dist(pos, goal);
  return d < 15 && activeSkaters(state, g.team).every((m) => dist(m.pos, goal) > d);
}

function position(state: MatchState, g: Skater) {
  const end = -attackDir(state, g.team); // own goal side
  const goalX = end * GOAL.line;
  const puck = state.puck;
  const seen = g.ai.move; // where the goalie believes the puck is (lags behind)
  const carrier = puck.owner ? skaterById(state, puck.owner) : null;
  const read = state.keeper === undefined && !!carrier && carrier.team !== g.team && carrier.charge > READ && dist(puck.pos, { x: goalX, z: 0 }) < CLOSE;
  if (puck.owner) g.ai.sprint = read; // still knows it when the puck is on its way
  const k = Math.min(1, (read ? 24 : 9) * DT);
  seen.x += (puck.pos.x - seen.x) * k;
  seen.z += (puck.pos.z - seen.z) * k;

  // Shootout: a goalie who faces one man only comes out, is set and reads the shot better.
  if (puck.owner) g.ai.slap = state.keeper !== undefined && alone(state, g);
  const rush = g.ai.slap;
  const depth = rush ? RUSH_DEPTH : DEPTH;
  const target = { x: goalX - end * 0.5, z: (Math.sign(seen.z) || 1) * 0.75 };
  if ((seen.x - goalX) * end < -0.3) {
    const n = normalize(sub(seen, { x: goalX, z: 0 }));
    target.x = goalX - end * clamp(Math.abs(n.x) * depth, 0.45, depth);
    target.z = clamp(n.z * depth, -0.95, 0.95);
  }

  if (shotAgainst(state, g) && puck.vel.x * end > 5) {
    if (g.ai.held === 0) {
      // Every shot is read a little differently: how fast, and how well.
      const hidden = screened(state, g);
      g.ai.wait = (hidden ? 2.1 : 1) * REACTION * (0.6 + state.rng.next() * 0.9) * (1 - (g.skills.defence - 60) / 150) * (puck.oneTimer ? 1.35 : rush || g.ai.sprint ? SET : 1);
      g.ai.guess = (state.rng.next() - 0.5) * MISREAD * (rush ? 0.75 : hidden ? 1.6 : 1);
      g.ai.seal = (rush ? 0.74 : 0.62) + state.rng.next() * 0.5; // gaps under arms and pads
    }
    g.ai.held += DT;
    if (g.ai.held > g.ai.wait) {
      const t = (g.pos.x - puck.pos.x) / puck.vel.x;
      if (t > 0) {
        target.x = g.pos.x;
        target.z = clamp(puck.pos.z + puck.vel.z * t + g.ai.guess, -0.95, 0.95);
      }
      if (g.anim !== 'butterfly') {
        g.anim = 'butterfly';
        g.animTime = 0;
      }
    }
  } else {
    g.ai.held = 0;
  }

  const move = { x: (target.x - g.pos.x) * 2.5, z: (target.z - g.pos.z) * (read ? 8 : 2.5) };
  moveSkater(state, g, { ...idleCommand(), move });
  g.facing = angleOf(sub(puck.pos, g.pos));
}

/** The player in the net: he stays in his crease, any button sends him down. */
function steer(state: MatchState, g: Skater, command: Command) {
  const end = -attackDir(state, g.team);
  const down = g.anim === 'butterfly' && g.animTime < 0.6;
  if (!down && (command.shoot || command.pass || command.check)) {
    g.anim = 'butterfly';
    g.animTime = 0;
  }
  const pace = down ? 0.5 : 1; // on his knees he only slides
  moveSkater(state, g, { ...idleCommand(), move: { x: command.move.x * pace, z: command.move.z * pace } });
  const line = end * GOAL.line;
  g.pos.x = end > 0 ? clamp(g.pos.x, line - 2.4, line - 0.35) : clamp(g.pos.x, line + 0.35, line + 2.4);
  g.pos.z = clamp(g.pos.z, -1.5, 1.5);
  g.facing = angleOf(sub(state.puck.pos, g.pos));
  // Gaps under arms and pads, as for every goalie; the save itself is up to the player.
  const shot = shotAgainst(state, g);
  if (shot && g.ai.held === 0) g.ai.seal = 0.6 + state.rng.next() * 0.5;
  g.ai.held = shot ? 1 : 0;
}

function save(state: MatchState, g: Skater) {
  const puck = state.puck;
  if (puck.owner) {
    const carrier = skaterById(state, puck.owner);
    if (carrier.team !== g.team && dist(puck.pos, g.pos) < 0.8 && state.rng.next() < 1.8 * DT) {
      const away = normalize(sub(puck.pos, g.pos));
      puck.owner = null;
      puck.vel = { x: away.x * 5, z: away.z * 5 };
      puck.lastTouch = g.id;
      carrier.pickupLock = 0.5;
    }
    return;
  }
  if (g.pickupLock > 0) return;
  const seal = shotAgainst(state, g) ? g.ai.seal : 1;
  const skill = 1 + (g.skills.defence - 60) / 250;
  const reach = (g.anim === 'butterfly' ? REACH_DOWN : REACH) * seal * skill + PUCK_RADIUS;
  const next = { x: puck.pos.x + puck.vel.x * DT, z: puck.pos.z + puck.vel.z * DT };
  if (distToSegment(g.pos, puck.pos, next) > reach) return;
  const speed = length(puck.vel);
  const approaching = puck.vel.x * (g.pos.x - puck.pos.x) + puck.vel.z * (g.pos.z - puck.pos.z) > 0;
  if (!approaching && speed > 2) return;

  if (shotAgainst(state, g)) emit(state, 'save', g.team, { actor: g.id, target: puck.shooter! });
  const fromMate = puck.passFrom !== null && skaterById(state, puck.passFrom).team === g.team;
  if (fromMate || speed < 4 || state.rng.next() < (speed < 18 ? 0.75 : 0.4)) {
    puck.owner = g.id;
    puck.vel = { x: 0, z: 0 };
    g.ai.held = 0;
    state.chain = [];
  } else {
    const n = normalize(sub(puck.pos, g.pos));
    const vn = puck.vel.x * n.x + puck.vel.z * n.z;
    const side = (state.rng.next() - 0.5) * 8;
    puck.vel = { x: (puck.vel.x - 1.3 * vn * n.x) - n.z * side, z: (puck.vel.z - 1.3 * vn * n.z) + n.x * side };
    puck.pos = { x: g.pos.x + n.x * (reach + 0.02), z: g.pos.z + n.z * (reach + 0.02) };
    g.pickupLock = 0.25;
  }
  puck.lastTouch = g.id;
  puck.shooter = null;
  puck.passFrom = null;
  puck.intended = null;
}

/** Whether a pass from `from` to `to` would go through or against the own net at the end `end`. */
function throughNet(from: Vec, to: Vec, end: number): boolean {
  const [before, after] = [GOAL.line - from.x * end, to.x * end - GOAL.line];
  if (after <= -0.3) return false; // stays in front of it
  const share = clamp(before / Math.max(0.01, before + after), 0, 1);
  return Math.abs(from.z + (to.z - from.z) * share) < GOAL.halfMouth + 0.4;
}

function holdPuck(state: MatchState, g: Skater): boolean {
  const dir = attackDir(state, g.team);
  moveSkater(state, g, idleCommand());
  g.facing = dir > 0 ? 0 : Math.PI;
  g.ai.held += DT;
  const foes = activeSkaters(state, foeOf(g.team));
  const crowded = foes.some((f) => dist(f.pos, g.pos) < 3);
  const mates = activeSkaters(state, g.team).filter((m) => m.leaving < 0 && !throughNet(state.puck.pos, m.pos, -dir));
  if ((crowded && g.ai.held > 0.4) || (!mates.length && g.ai.held > 1.5)) {
    g.ai.held = 0;
    whistle(state, { x: -dir * 20, z: (Math.sign(state.puck.pos.z) || 1) * 7 });
    return true;
  }
  if (g.ai.held > 0.9 && mates.length) {
    const openness = (m: Skater) => Math.min(30, ...foes.map((f) => dist(f.pos, m.pos)));
    const mate = mates.reduce((a, b) => (openness(b) > openness(a) ? b : a));
    pass(state, g, { ...idleCommand(), passTo: mate.id });
    g.pickupLock = 1;
    g.ai.held = 0;
  }
  return false;
}
