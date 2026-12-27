import { GOAL, RINK } from './rink';
import { activeSkaters, attackDir, powerPlay, shortHanded } from './state';
import type { Identity, MatchState, Skater, TeamId } from './types';
import { clamp, dist, type Vec } from './vec';

/**
 * Where the skaters of a side go. Everything here is seen from the team itself: x grows towards the goal
 * it attacks, z from its left to its right, its own net is at -26.
 */
const LINE = RINK.blueLine;
const NET: Vec = { x: -GOAL.line, z: 0 };

export const identityOf = (state: MatchState, team: TeamId): Identity => state.config.identities?.[team] ?? 'balanced';

const turn = (state: MatchState, team: TeamId, p: Vec): Vec => ({ x: p.x * attackDir(state, team), z: p.z * attackDir(state, team) });
const mix = (a: Vec, b: Vec, t: number): Vec => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
const sign = (v: number) => (v < 0 ? -1 : 1);
/** The two wingers and defenders each own one side. */
const sideOf = (s: Skater) => (s.slot < 3 ? -1 : 1);

/** With offside nobody waits behind the blue line for the puck. */
export const holdLine = (state: MatchState, x: number, puckX: number) => (state.config.rules && puckX <= LINE ? Math.min(x, LINE - 1) : x);

/** Power play in the attacking zone: wide, so that the short side has to choose. Null while there is none. */
function powerPlaySpot(state: MatchState, s: Skater, carrier: Skater, puck: Vec): Vec | null {
  if (!powerPlay(state, s.team) || puck.x < LINE) return null;
  const side = sign(puck.z);
  if (state.config.format !== 5) {
    // Triangle: one in the high slot, one at the far post, the carrier outside.
    const free = activeSkaters(state, s.team).filter((m) => m !== carrier).sort((a, b) => 'DWC'.indexOf(a.role) - 'DWC'.indexOf(b.role));
    return free[0] === s ? { x: puck.x > 18 ? 16 : 14, z: -side * 3.5 } : { x: 22.3, z: -side * 2.8 };
  }
  // One at the point, one on each flank, one in the slot, one in front of the net. The carrier's own post stays free.
  const posts: Record<number, Vec> = {
    0: { x: 18, z: -side * 1.5 }, 1: { x: 17.5, z: -9 }, 2: { x: LINE + 2.8, z: puck.z * 0.3 }, 3: { x: 22.6, z: -side * 2.6 }, 4: { x: 17.5, z: 9 },
  };
  return posts[s.slot] ?? null;
}

/** Offence without the puck. */
export function supportSpot(state: MatchState, s: Skater, carrier: Skater): Vec {
  const puck = turn(state, s.team, carrier.pos);
  const plan = identityOf(state, s.team);
  const side = sideOf(s);
  const across = sign(puck.z);
  const special = powerPlaySpot(state, s, carrier, puck);
  let spot: Vec;
  if (special) spot = special;
  else if (puck.x > LINE) {
    // Set up in the zone: far winger at the back post, near one along the boards, centre in the slot, defenders at the line.
    if (s.role === 'C') spot = { x: puck.x > 19 ? 17 : 20.5, z: across * (plan === 'combination' ? 2.5 : 0.8) };
    else if (s.role === 'W') spot = side === across && carrier.role !== 'W' ? { x: 18.5, z: side * 8.5 } : { x: 22, z: side * 2.6 };
    else spot = { x: LINE + (side === across ? 3 : 1.8), z: side * (side === across ? 6.5 : 3.5) };
  } else {
    // Out of the own end and through the middle.
    const ahead = { balanced: 8, forecheck: 8, trap: 10, counter: 13, combination: 7, powerplay: 8 }[plan];
    if (s.role === 'C') spot = { x: puck.x + (plan === 'combination' ? 3 : 5), z: -across * 2.5 };
    else if (s.role === 'W') spot = { x: puck.x + ahead + (side === across ? 0 : 2), z: side * 9.5 };
    else spot = { x: puck.x - (carrier.role === 'D' ? 1.5 : 6), z: side * 5.5 };
  }
  return turn(state, s.team, { x: holdLine(state, clamp(spot.x, -23, 23.5), puck.x), z: spot.z });
}

/** Goal side of an opponent, a little into the line between him and the puck. */
const cover = (foe: Vec, puck: Vec) => mix(mix(foe, NET, 0.16), puck, 0.12);

/** Defence of the full game. `presser` goes to the puck; for him the answer is null. */
export function guardSpot(state: MatchState, s: Skater, carrier: Skater, presser: Skater, drop: number): Vec | null {
  const { team } = s;
  const puck = turn(state, team, carrier.pos);
  const plan = identityOf(state, team);
  const side = sideOf(s);
  const across = sign(puck.z);
  const foes = activeSkaters(state, team === 0 ? 1 : 0).filter((f) => f !== carrier).map((f) => turn(state, team, f.pos));
  const mine = turn(state, team, s.pos);
  const back = (p: Vec) => turn(state, team, p);

  if (shortHanded(state, team) && puck.x < -LINE) {
    // A box that slides with the puck; whoever is close challenges it, nobody chases.
    const order = activeSkaters(state, team).sort((a, b) => 'DCWG'.indexOf(a.role) - 'DCWG'.indexOf(b.role) || a.slot - b.slot);
    const place = order.indexOf(s);
    const low = place < 2;
    const post = { x: low ? -22 : -15, z: (place % 2 ? 1 : -1) * (low ? 2.8 : 4) + puck.z * 0.3 };
    return back(s === presser && dist(mine, puck) < 3.5 ? mix(puck, NET, 0.12) : mix(post, puck, 0.08));
  }
  if (s === presser) {
    // The trap waits in the middle instead of chasing into the far end.
    return plan === 'trap' && puck.x > 13 ? back({ x: 8, z: puck.z * 0.6 }) : null;
  }

  if (puck.x > LINE) {
    // They have it deep in their own end.
    if (s.role === 'D') return back({ x: plan === 'forecheck' ? 4 : plan === 'trap' ? -4 : -2, z: side * 4.5 + puck.z * 0.2 });
    if (plan === 'trap') return back({ x: -1, z: s.role === 'C' ? puck.z * 0.3 : side * 6.5 });
    const second = activeSkaters(state, team).filter((m) => m !== presser && m.role !== 'D' && m.leaving < 0).sort((a, b) => dist(a.pos, carrier.pos) - dist(b.pos, carrier.pos))[0];
    if (plan === 'forecheck' && s === second && foes.length) {
      return back(secondMan(foes, puck));
    }
    return back(s === second ? { x: puck.x - 6, z: puck.z * 0.4 } : { x: 2, z: s.role === 'W' ? side * 5 : -across * 4 });
  }
  if (puck.x > -LINE) {
    // Through the middle: defenders keep the gap, forwards come back beside their men.
    if (s.role === 'D') return back({ x: Math.max(-23, puck.x - (side === across ? 5 : 7.5)), z: side === across ? puck.z * 0.75 : side * 2 + puck.z * 0.25 });
    if (plan === 'counter' && s.role === 'W' && side !== across) return back({ x: 3, z: side * 7 });
    const man = nearestTo(foes, { x: puck.x - 3, z: s.role === 'C' ? 0 : side * 7 });
    return back(man ? cover(man, puck) : { x: puck.x - 6, z: side * 4 });
  }
  // In front of the own net everybody has a post and takes the man who stands next to it.
  const tight = clamp(drop - 0.5, -0.16, 0.16) + (plan === 'trap' ? 0.05 : 0);
  if (plan === 'counter' && s.role === 'W' && side !== across) return back({ x: -LINE + 2, z: side * 6 });
  const post: Vec = s.role === 'D' ? (side === across ? { x: -21.5, z: side * 3.5 } : { x: -23.5, z: side * 1.3 })
    : s.role === 'C' ? { x: -19, z: puck.z * 0.35 }
    : side === across ? { x: -12.5, z: side * 6 } : { x: -14.5, z: side * 2.5 };
  const man = nearestTo(foes, post);
  const spot = man && dist(man, post) < 4.5 ? mix(post, cover(man, puck), 0.5) : post;
  return back(mix(spot, { x: -23, z: 0 }, Math.max(0, tight)));
}

function nearestTo(list: Vec[], p: Vec): Vec | undefined {
  return [...list].sort((a, b) => dist(a, p) - dist(b, p))[0];
}

/** Our shot is on its way: the forwards go to the net for the rebound. */
const shooting = (state: MatchState, s: Skater) => {
  const by = state.puck.shooter ? state.skaters.find((m) => m.id === state.puck.shooter) : undefined;
  return by?.team === s.team && state.puck.pos.x * attackDir(state, s.team) > LINE;
};

/** Second man of a forecheck: a stick's length from the puck, in the line of the first pass. */
export function secondMan(foes: Vec[], puck: Vec): Vec {
  const out = nearestTo(foes, puck);
  if (!out) return puck;
  const d = dist(out, puck);
  return mix(puck, out, d < 0.1 ? 0 : Math.min(0.6, 3.5 / d));
}

/** Loose puck in the full game: one goes, the others keep their shape around it. */
export function looseSpot(state: MatchState, s: Skater): Vec {
  const puck = turn(state, s.team, state.puck.pos);
  const side = sideOf(s);
  const spot: Vec = s.role === 'D' ? { x: Math.min(puck.x - 6, LINE + 2), z: side * 3.5 + puck.z * 0.25 }
    : shooting(state, s) ? (s.role === 'C' ? { x: 21, z: -sign(puck.z) * 1.5 } : { x: 23, z: side * 2 })
    : s.role === 'C' ? { x: puck.x - 2.5, z: puck.z * 0.4 }
    : { x: puck.x + (sign(puck.z) === side ? 2 : 0), z: side * 7 };
  return turn(state, s.team, { x: holdLine(state, clamp(spot.x, -23.5, 22), puck.x), z: spot.z });
}
