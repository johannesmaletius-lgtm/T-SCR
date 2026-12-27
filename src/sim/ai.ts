import { fromBehind } from './penalties';
import { emptyNet, isExtra } from './pulled';
import { GOAL, RINK } from './rink';
import { benchSpot } from './shifts';
import { DT, activeSkaters, attackDir, skaterById } from './state';
import { idleCommand, type Command, type MatchState, type Skater, type Style, type TeamId } from './types';
import { clamp, dist, distToSegment, length, normalize, sub, wrapAngle, angleOf, type Vec } from './vec';

const foeOf = (team: TeamId): TeamId => (team === 0 ? 1 : 0);
const lerp = (a: Vec, b: Vec, t: number): Vec => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
const laneOpen = (from: Vec, to: Vec, foes: Skater[], width: number) =>
  foes.every((f) => distToSegment(f.pos, from, to) > width);
const nearest = (list: Skater[], p: Vec) => [...list].sort((a, b) => dist(a.pos, p) - dist(b.pos, p));

/** The CPU presses the same buttons a player would. */
export function think(state: MatchState, s: Skater): Command {
  const cmd = idleCommand();
  if (s.role === 'G' || !s.onIce) return cmd;
  s.ai.wait -= DT;
  const carrier = state.puck.owner ? skaterById(state, state.puck.owner) : null;
  if (carrier === s && s.leaving < 0) return attack(state, s);
  s.ai.held = 0;
  s.ai.wantCharge = 0;

  if (s.leaving >= 0) {
    // Never drag the puck to the bench: move it on first.
    if (carrier === s) {
      const out = outlet(state, s);
      cmd.pass = true;
      cmd.passTo = out?.id;
    }
    moveToward(s, benchSpot(s.team));
    cmd.move = s.ai.move;
    return cmd;
  }

  if (s.ai.wait <= 0) {
    s.ai.wait = 0.12 + state.rng.next() * 0.12;
    if (!carrier) chase(state, s);
    else if (carrier.team === s.team) support(state, s, carrier);
    else defend(state, s, carrier);
  }
  cmd.move = s.ai.move;
  cmd.sprint = s.ai.sprint;
  if (state.puck.intended === s.id && s.ai.slap) {
    cmd.shoot = true; // meets the pass with the stick already up
    cmd.aimZ = s.ai.guess;
  }

  if (carrier && carrier.team !== s.team && carrier.role !== 'G' && s.checkCooldown <= 0 && dist(s.pos, carrier.pos) < 1.5) {
    const facing = Math.abs(wrapAngle(angleOf(sub(carrier.pos, s.pos)) - s.facing)) < 0.9;
    // From behind is a penalty: most players hold back, some do not.
    const nerve = fromBehind(s, carrier) ? 0.05 : 1;
    if (facing && state.rng.next() < 1.4 * styleOf(state, s.team).check * nerve * DT) cmd.check = true;
  }
  return cmd;
}

function moveToward(s: Skater, target: Vec) {
  const limited = {
    x: clamp(target.x, 1 - RINK.halfLength, RINK.halfLength - 1),
    z: clamp(target.z, 0.6 - RINK.halfWidth, RINK.halfWidth - 0.6),
  };
  const v = sub(limited, s.pos);
  const d = length(v);
  const n = normalize(v);
  const throttle = d < 0.3 ? 0 : clamp(d / 3, 0.25, 1);
  s.ai.move = { x: n.x * throttle, z: n.z * throttle };
  s.ai.sprint = d > 10 && s.energy > 0.5;
}

/** Best open teammate to pass to, or null. */
function outlet(state: MatchState, s: Skater): Skater | null {
  const end = attackDir(state, s.team);
  const foes = activeSkaters(state, foeOf(s.team));
  let best: Skater | null = null;
  let bestScore = 0;
  for (const mate of activeSkaters(state, s.team)) {
    const d = dist(s.pos, mate.pos);
    if (mate === s || mate.leaving >= 0 || d < 3 || d > 30 || !laneOpen(s.pos, mate.pos, foes, 1)) continue;
    const space = Math.min(6, ...foes.map((f) => dist(f.pos, mate.pos)));
    const score = (mate.pos.x - s.pos.x) * end * 0.08 + space * 0.35 - d * 0.02;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

/** A penalty: either an early shot or a deke close to the goalie. The plan is drawn when the attempt is set up. */
function penalty(state: MatchState, s: Skater): Command | null {
  const { guess: plan, seal: side } = s.ai;
  const d = dist(s.pos, { x: attackDir(state, s.team) * GOAL.line, z: 0 });
  if (s.ai.wantCharge > 0) return null;
  const cmd = idleCommand();
  cmd.move = normalize({ x: attackDir(state, s.team), z: -s.pos.z * 0.12 });
  if (plan < 0.5) {
    if (d < 5.5 + plan * 7) s.ai.wantCharge = 0.25 + plan;
  } else if (s.deke > 0) {
    cmd.move = { x: attackDir(state, s.team) * 0.8, z: side * 0.6 };
    if (s.deke < 0.2) {
      s.ai.wantCharge = 0.05;
      s.ai.slap = true;
    }
  } else if (d < 4.6 + plan) {
    cmd.check = true;
    cmd.move = { x: 0, z: side };
  }
  return cmd;
}

function attack(state: MatchState, s: Skater): Command {
  if (state.keeper) {
    const solo = penalty(state, s);
    if (solo) return solo;
  }
  const cmd = idleCommand();
  const end = attackDir(state, s.team);
  const goal = { x: end * GOAL.line, z: 0 };
  const foes = activeSkaters(state, foeOf(s.team));

  if (s.ai.wantCharge > 0) {
    if (s.charge < s.ai.wantCharge) {
      const n = normalize(sub(goal, s.pos));
      cmd.shoot = true;
      cmd.move = { x: n.x * 0.5, z: n.z * 0.5 };
    } else {
      const keeper = state.skaters.find((g) => g.onIce && g.role === 'G' && g.team !== s.team);
      // Aim past the side of the goalie that shows more net from here.
      const reach = keeper ? (goal.x - s.pos.x) / (keeper.pos.x - s.pos.x || 1) : 0;
      const shadow = keeper ? s.pos.z + (keeper.pos.z - s.pos.z) * reach : 0;
      cmd.aimZ = (shadow > 0 ? -0.72 : 0.72) + (state.rng.next() - 0.5) * 0.16;
      s.ai.wantCharge = 0;
    }
    return cmd;
  }

  s.ai.held += DT;
  if (s.ai.wait > 0) {
    cmd.move = s.ai.move;
    cmd.sprint = s.ai.sprint;
    return cmd;
  }
  s.ai.wait = 0.15 + state.rng.next() * 0.1;
  const pressure = Math.min(99, ...foes.map((f) => dist(f.pos, s.pos)));

  // Somebody closes in from the front: step round him.
  const near = foes.find((f) => dist(f.pos, s.pos) < 2.1 && f.stun <= 0 && Math.abs(wrapAngle(angleOf(sub(f.pos, s.pos)) - s.facing)) < 1.2);
  if (near && s.checkCooldown <= 0 && s.energy > 0.25 && state.rng.next() < 0.3 * (s.skills.passing / 60) ** 2) cmd.check = true;

  const caller = activeSkaters(state, s.team).find((m) => m !== s && m.calling > 0 && laneOpen(s.pos, m.pos, foes, 0.8));
  if (caller) {
    cmd.pass = true;
    cmd.passTo = caller.id;
    return cmd;
  }

  const distance = dist(s.pos, goal);
  const inFront = GOAL.line - s.pos.x * end > 1.2;
  if (inFront && distance < 16 && Math.abs(s.pos.z) < 10 && laneOpen(s.pos, goal, foes, 0.6)) {
    const appetite = (distance < 7 ? 0.95 : distance < 11 ? 0.7 : 0.3) * styleOf(state, s.team).shoot;
    if (state.rng.next() < appetite) {
      s.ai.wantCharge = 0.1 + state.rng.next() * 0.6;
      cmd.shoot = true;
      return cmd;
    }
  }

  if (inFront && emptyNet(state, foeOf(s.team)) && laneOpen(s.pos, goal, foes, 0.9) && state.rng.next() < 0.4) {
    s.ai.wantCharge = 0.15; // nobody in the net: from anywhere
    cmd.shoot = true;
    return cmd;
  }

  if (pressure < 2.4 || s.ai.held > 2.2 / styleOf(state, s.team).pass) {
    const out = outlet(state, s);
    if (out && state.rng.next() < 0.8) {
      cmd.pass = true;
      cmd.passTo = out.id;
      return cmd;
    }
  }

  const dir = normalize(sub({ x: end * 22, z: s.pos.z * 0.4 }, s.pos));
  for (const f of foes) {
    const d = dist(f.pos, s.pos);
    if (d < 4) {
      const away = normalize(sub(s.pos, f.pos));
      dir.x += (away.x * (4 - d)) / 3;
      dir.z += (away.z * (4 - d)) / 3;
    }
  }
  s.ai.move = normalize(dir);
  s.ai.sprint = s.energy > 0.5 && pressure > 3;
  cmd.move = s.ai.move;
  cmd.sprint = s.ai.sprint;
  return cmd;
}

const NEUTRAL: Style = { check: 1, shoot: 1, pass: 1 };
const styleOf = (state: MatchState, team: TeamId) => state.config.styles?.[team] ?? NEUTRAL;
const tacticOf = (state: MatchState, team: TeamId) => state.config.tactics?.[team] ?? 'balanced';

/** Offence without the puck: every position owns a different lane. */
function support(state: MatchState, s: Skater, carrier: Skater) {
  const end = attackDir(state, s.team);
  const cx = carrier.pos.x * end; // distance up-ice in attack coordinates
  const side = carrier.pos.z > 0 ? 1 : -1;
  const push = { defensive: -3, balanced: 0, offensive: 3 }[tacticOf(state, s.team)];
  if (isExtra(state, s)) moveToward(s, { x: cx > 0 ? 22.5 * end : (cx + 8) * end, z: side * 1.6 }); // the fourth man screens the goalie
  else if (s.role === 'C') moveToward(s, { x: clamp(cx + 6 + push, -4, 21) * end, z: -side * 2 });
  else if (s.role === 'W') moveToward(s, { x: clamp(cx + 3 + push, -8, 20) * end, z: -side * 9 });
  else moveToward(s, { x: clamp(cx - 9 + push, -22, 9) * end, z: -side * 3.5 });
}

/** One presses, one marks, one stays between the puck and the net. */
function defend(state: MatchState, s: Skater, carrier: Skater) {
  const end = attackDir(state, s.team);
  const own = { x: -end * GOAL.line, z: 0 };
  const tactic = tacticOf(state, s.team);
  // How far the two players behind the presser drop towards their own net.
  const [drop, mark] = { defensive: [0.66, 0.34], balanced: [0.5, 0.18], offensive: [0.34, 0.06] }[tactic];
  const [presser, ...others] = nearest(activeSkaters(state, s.team).filter((m) => m.leaving < 0), carrier.pos);
  if (s === presser) {
    // A defensive side waits at its own side of centre instead of forechecking deep.
    if (tactic === 'defensive' && carrier.pos.x * end > 0) {
      moveToward(s, { x: -end * 3, z: carrier.pos.z * 0.6 });
      return;
    }
    moveToward(s, { x: carrier.pos.x + carrier.vel.x * 0.3, z: carrier.pos.z + carrier.vel.z * 0.3 });
    s.ai.sprint = s.energy > 0.3 && dist(s.pos, carrier.pos) > 3;
    return;
  }
  const lastMan = others.find((m) => m.role === 'D') ?? nearest(others, own)[0];
  if (s === lastMan) {
    const spot = lerp(carrier.pos, own, drop);
    moveToward(s, { x: spot.x, z: spot.z * 0.6 });
    return;
  }
  const threat = nearest(activeSkaters(state, foeOf(s.team)).filter((f) => f !== carrier), own)[0];
  moveToward(s, threat ? lerp(threat.pos, own, mark) : lerp(carrier.pos, own, 0.3));
}

/** Loose puck: exactly one skater per team chases it. */
function chase(state: MatchState, s: Skater) {
  const end = attackDir(state, s.team);
  const puck = state.puck;
  const mine = activeSkaters(state, s.team).filter((m) => m.leaving < 0);
  const chaser = mine.find((m) => m.id === puck.intended) ?? nearest(mine, puck.pos)[0];
  if (s === chaser) {
    if (puck.intended === s.id) {
      const goal = { x: end * GOAL.line, z: 0 };
      const inSlot = GOAL.line - s.pos.x * end > 2 && dist(s.pos, goal) < 12;
      s.ai.slap = inSlot && laneOpen(s.pos, goal, activeSkaters(state, foeOf(s.team)), 0.6) && state.rng.next() < 0.45 * styleOf(state, s.team).shoot;
      s.ai.guess = (puck.pos.z > 0 ? -1 : 1) * (0.45 + state.rng.next() * 0.3); // back to where the goalie comes from
    }
    const t = clamp(dist(s.pos, puck.pos) / 14, 0, 0.8);
    moveToward(s, { x: puck.pos.x + puck.vel.x * t, z: puck.pos.z + puck.vel.z * t });
    s.ai.sprint = s.energy > 0.3 && dist(s.pos, puck.pos) > 2.5;
  } else if (isExtra(state, s)) {
    moveToward(s, { x: puck.pos.x + end * 4, z: -puck.pos.z * 0.4 });
  } else if (s.role === 'D') {
    moveToward(s, lerp(puck.pos, { x: -end * GOAL.line, z: 0 }, 0.45));
  } else if (s.role === 'W') {
    moveToward(s, { x: puck.pos.x + end * 3, z: puck.pos.z > 0 ? -6 : 6 });
  } else {
    moveToward(s, { x: puck.pos.x + end * 2, z: puck.pos.z * 0.3 });
  }
}
