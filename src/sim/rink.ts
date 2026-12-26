import { clamp, type Vec } from './vec';

/** Game-scale rink in meters. Line positions are approximate until the venue is measured. */
export const RINK = { halfLength: 30, halfWidth: 15, corner: 8.5, blueLine: 7.14 };
export const GOAL = { line: 26, halfMouth: 0.915, depth: 1.1, postRadius: 0.05, height: 1.22 };
export const PUCK_RADIUS = 0.06;
export const PUCK_MAX_SPEED = 45;

export interface Body {
  pos: Vec;
  vel: Vec;
}

const EPS = 1e-6;

export function isInsideRink(p: Vec, radius: number): boolean {
  const ax = Math.abs(p.x);
  const az = Math.abs(p.z);
  const innerX = RINK.halfLength - RINK.corner;
  const innerZ = RINK.halfWidth - RINK.corner;
  if (ax > innerX && az > innerZ) return Math.hypot(ax - innerX, az - innerZ) <= RINK.corner - radius + EPS;
  return ax <= RINK.halfLength - radius + EPS && az <= RINK.halfWidth - radius + EPS;
}

/** Removes the velocity into a wall with normal (nx, nz) pointing away from it. */
function reflect(body: Body, nx: number, nz: number, restitution: number) {
  const vn = body.vel.x * nx + body.vel.z * nz;
  if (vn >= 0) return;
  body.vel.x -= (1 + restitution) * vn * nx;
  body.vel.z -= (1 + restitution) * vn * nz;
}

export function bounceOffBoards(body: Body, radius: number, restitution: number): boolean {
  const p = body.pos;
  const innerX = RINK.halfLength - RINK.corner;
  const innerZ = RINK.halfWidth - RINK.corner;
  const sx = Math.sign(p.x);
  const sz = Math.sign(p.z);
  if (Math.abs(p.x) > innerX && Math.abs(p.z) > innerZ) {
    const cx = sx * innerX;
    const cz = sz * innerZ;
    const d = Math.hypot(p.x - cx, p.z - cz);
    const limit = RINK.corner - radius;
    if (d <= limit) return false;
    const ux = (p.x - cx) / d;
    const uz = (p.z - cz) / d;
    p.x = cx + ux * limit;
    p.z = cz + uz * limit;
    reflect(body, -ux, -uz, restitution);
    return true;
  }
  let hit = false;
  if (Math.abs(p.x) > RINK.halfLength - radius) {
    p.x = sx * (RINK.halfLength - radius);
    reflect(body, -sx, 0, restitution);
    hit = true;
  }
  if (Math.abs(p.z) > RINK.halfWidth - radius) {
    p.z = sz * (RINK.halfWidth - radius);
    reflect(body, 0, -sz, restitution);
    hit = true;
  }
  return hit;
}

function segment(end: 1 | -1, x1: number, z1: number, x2: number, z2: number): [Vec, Vec] {
  return [{ x: end * x1, z: z1 }, { x: end * x2, z: z2 }];
}

const back = GOAL.line + GOAL.depth;
const NET_WALLS = ([1, -1] as const).flatMap((end) => [
  segment(end, back, -GOAL.halfMouth, back, GOAL.halfMouth),
  segment(end, GOAL.line, GOAL.halfMouth, back, GOAL.halfMouth),
  segment(end, GOAL.line, -GOAL.halfMouth, back, -GOAL.halfMouth),
]);
const POSTS: Vec[] = ([1, -1] as const).flatMap((end) => [
  { x: end * GOAL.line, z: GOAL.halfMouth },
  { x: end * GOAL.line, z: -GOAL.halfMouth },
]);

function pushOut(body: Body, qx: number, qz: number, minDist: number, restitution: number) {
  const d = Math.hypot(body.pos.x - qx, body.pos.z - qz);
  if (d >= minDist || d < EPS) return;
  const nx = (body.pos.x - qx) / d;
  const nz = (body.pos.z - qz) / d;
  body.pos.x = qx + nx * minDist;
  body.pos.z = qz + nz * minDist;
  reflect(body, nx, nz, restitution);
}

function collideNet(puck: Body) {
  for (const [a, b] of NET_WALLS) {
    const abx = b.x - a.x;
    const abz = b.z - a.z;
    const t = clamp(((puck.pos.x - a.x) * abx + (puck.pos.z - a.z) * abz) / (abx * abx + abz * abz), 0, 1);
    pushOut(puck, a.x + abx * t, a.z + abz * t, PUCK_RADIUS + 0.02, 0.15);
  }
  for (const post of POSTS) pushOut(puck, post.x, post.z, PUCK_RADIUS + GOAL.postRadius, 0.7);
}

/**
 * Advances the puck by dt with substeps small enough that nothing is tunneled.
 * Returns +1 / -1 when the whole puck crossed that end's goal line from the front.
 */
export function stepPuck(puck: Body, dt: number, friction = 0.45): 1 | -1 | 0 {
  const speed = Math.hypot(puck.vel.x, puck.vel.z);
  if (speed > PUCK_MAX_SPEED) {
    puck.vel.x *= PUCK_MAX_SPEED / speed;
    puck.vel.z *= PUCK_MAX_SPEED / speed;
  }
  const steps = Math.max(1, Math.ceil((Math.min(speed, PUCK_MAX_SPEED) * dt) / 0.05));
  const h = dt / steps;
  let goal: 1 | -1 | 0 = 0;
  for (let i = 0; i < steps; i++) {
    const prevX = puck.pos.x;
    puck.pos.x += puck.vel.x * h;
    puck.pos.z += puck.vel.z * h;
    for (const end of [1, -1] as const) {
      const limit = GOAL.line + PUCK_RADIUS;
      if (prevX * end <= limit && puck.pos.x * end > limit && Math.abs(puck.pos.z) < GOAL.halfMouth - PUCK_RADIUS) {
        goal = end;
      }
    }
    collideNet(puck);
    bounceOffBoards(puck, PUCK_RADIUS, 0.7);
  }
  const decay = Math.exp(-friction * dt);
  puck.vel.x *= decay;
  puck.vel.z *= decay;
  return goal;
}
