import { describe, expect, it } from 'vitest';
import { GOAL, PUCK_RADIUS, isInsideRink, stepPuck } from '../src/sim/rink';
import { createRng } from '../src/sim/rng';

const DT = 1 / 60;
const puckAt = (x: number, z: number, vx: number, vz: number) => ({ pos: { x, z }, vel: { x: vx, z: vz } });

function run(puck: ReturnType<typeof puckAt>, seconds: number) {
  const goals: number[] = [];
  for (let i = 0; i < seconds * 60; i++) {
    const goal = stepPuck(puck, DT);
    if (goal) goals.push(goal);
  }
  return goals;
}

describe('puck physics', () => {
  it('keeps a very fast puck inside the rounded boards in every direction', () => {
    for (let deg = 0; deg < 360; deg += 7) {
      const a = (deg * Math.PI) / 180;
      const puck = puckAt(3, 2, Math.cos(a) * 45, Math.sin(a) * 45);
      for (let i = 0; i < 600; i++) {
        stepPuck(puck, DT);
        expect(isInsideRink(puck.pos, PUCK_RADIUS)).toBe(true);
      }
    }
  });

  it('counts a shot through the mouth exactly once, at both ends', () => {
    expect(run(puckAt(20, 0.2, 30, 0), 3)).toEqual([1]);
    expect(run(puckAt(-20, -0.2, -30, 0), 3)).toEqual([-1]);
  });

  it('does not count a puck hitting the net from behind', () => {
    const puck = puckAt(29, 0, -20, 0);
    expect(run(puck, 0.5)).toEqual([]);
    expect(puck.pos.x).toBeGreaterThan(GOAL.line + GOAL.depth);
  });

  it('does not count a puck hitting the net from the side', () => {
    const puck = puckAt(26.5, 4, 0, -20);
    expect(run(puck, 0.5)).toEqual([]);
    expect(puck.pos.z).toBeGreaterThan(GOAL.halfMouth);
  });

  it('bounces off the post instead of scoring', () => {
    const puck = puckAt(22, GOAL.halfMouth, 30, 0);
    expect(run(puck, 0.3)).toEqual([]);
    expect(puck.vel.x).toBeLessThan(0);
  });

  it('slows down on the ice', () => {
    const puck = puckAt(0, 0, 0, 8);
    run(puck, 0.5);
    expect(Math.hypot(puck.vel.x, puck.vel.z)).toBeLessThan(8);
  });
});

describe('seeded rng', () => {
  it('repeats the same sequence for the same seed', () => {
    const a = createRng(42);
    const b = createRng(42);
    expect([a.next(), a.next(), a.next()]).toEqual([b.next(), b.next(), b.next()]);
  });
});
