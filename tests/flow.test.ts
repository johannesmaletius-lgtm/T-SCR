import { describe, expect, it } from 'vitest';
import { matchConfig, newCareer } from '../src/career/career';
import { counterpart, nearlyOn, windForward } from '../src/sim/flow';
import { createMatch, step } from '../src/sim/match';
import { idleCommand } from '../src/sim/types';
import { PLAYER_ID, skaterById } from '../src/sim/state';
import { newMatch, stepFor } from './helpers';

const benched = () => {
  const m = newMatch();
  const me = skaterById(m, PLAYER_ID);
  for (let i = 0; i < 90 * 60 && me.onIce; i++) step(m, idleCommand());
  expect(me.onIce).toBe(false);
  m.phase = 'play';
  return m;
};

describe('time on the bench', () => {
  it('winds forward by itself, unless switched off or stopped by the player', () => {
    const m = benched();
    expect(windForward(m, true, false)).toBe(true);
    expect(windForward(m, true, true)).toBe(false);
    expect(windForward(m, false, false)).toBe(false);
    expect(windForward(m, false, true)).toBe(true);
  });

  it('never skips a goal, the break or the moment before his own change', () => {
    const m = benched();
    for (const phase of ['goal', 'intermission', 'final'] as const) expect(windForward({ ...m, phase }, true, false)).toBe(false);
    const other = counterpart(m);
    Object.assign(other, { onIce: true, leaving: 1, pos: { x: -5, z: -12 } });
    expect(nearlyOn(m)).toBe(true);
    expect(windForward(m, true, false)).toBe(false);
  });

  it('does nothing on the ice or for the whole team', () => {
    expect(windForward(newMatch(), true, false)).toBe(false);
    expect(windForward(newMatch({ mode: 'team' }), true, false)).toBe(false);
  });

  it('cuts the wait on the bench to a few seconds each', () => {
    const m = createMatch(matchConfig(newCareer('player', 3, { position: 'W', number: 19, handedness: 'L' })));
    let real = 0;
    let bench = 0;
    while (m.phase !== 'final' && real < 1500) {
      const fast = windForward(m, true, false);
      if (!skaterById(m, PLAYER_ID).onIce) bench += 1 / 60;
      real += 1 / 60;
      for (let i = 0; i < (fast ? 8 : 1) && (i === 0 || windForward(m, true, false)); i++) step(m, idleCommand());
    }
    expect(bench / real).toBeLessThan(0.25);
  });
});

describe('shift length', () => {
  it('is longer for the first line', () => {
    const m = newMatch({ shifts: [70, 20], periodSeconds: 600, autoplay: true });
    stepFor(m, 400);
    const lengths = (id: string) => m.events.filter((e) => e.type === 'shiftEnd' && e.actor === id).map((e) => e.seconds!);
    const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
    expect(mean(lengths(PLAYER_ID))).toBeGreaterThan(mean(lengths(counterpart(m).id)) + 10);
  });
});
