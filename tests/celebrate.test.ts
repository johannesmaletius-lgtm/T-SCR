import { describe, expect, it } from 'vitest';
import { GOAL_SONG } from '../src/audio/song';
import { flake, streak } from '../src/render/celebrate';

describe('goal song', () => {
  it('is over before play goes on and stays in a comfortable range', () => {
    expect(GOAL_SONG.length).toBeGreaterThan(6);
    for (const n of GOAL_SONG) {
      expect(n.at + n.seconds).toBeLessThanOrEqual(3);
      expect(n.pitch).toBeGreaterThan(100);
      expect(n.pitch).toBeLessThan(1200);
    }
  });
});

describe('confetti', () => {
  it('falls inside the rink, never through the ice', () => {
    for (let i = 0; i < 200; i++) {
      let above = Infinity;
      for (const t of [0, 1, 3, 8, 30]) {
        const p = flake(i, t);
        expect(Math.abs(p.x)).toBeLessThan(30);
        expect(Math.abs(p.z)).toBeLessThan(15);
        expect(p.y).toBeGreaterThanOrEqual(0.02);
        expect(p.y).toBeLessThanOrEqual(above);
        above = p.y;
      }
      expect(above).toBeCloseTo(0.02); // it lies on the ice in the end
    }
  });
});

describe('streak behind a hard shot', () => {
  const at = { x: 10, z: 2 };
  it('trails behind the puck and grows with its speed', () => {
    const slow = streak(at, { x: 24, z: 0 }, 's')!;
    const fast = streak(at, { x: 34, z: 0 }, 's')!;
    expect(slow.x).toBeLessThan(at.x);
    expect(slow.z).toBeCloseTo(2);
    expect(fast.length).toBeGreaterThan(slow.length);
    expect(fast.length).toBeLessThan(3);
  });
  it('is not there for passes and slow pucks', () => {
    expect(streak(at, { x: 30, z: 0 }, null)).toBeNull();
    expect(streak(at, { x: 12, z: 0 }, 's')).toBeNull();
  });
});
