import { describe, expect, it } from 'vitest';
import { think } from '../src/sim/ai';
import { skaterById, step } from '../src/sim/match';
import { GOAL, isInsideRink } from '../src/sim/rink';
import type { MatchState } from '../src/sim/types';
import { cmd, eventsOf, givePuck, newMatch, place, scenario, stepFor } from './helpers';

/** Plays a whole match with the CPU also pressing the buttons of the controlled skater. */
function autoplay(seed: number, each: (m: MatchState) => void = () => {}) {
  const m = newMatch({ seed, mode: 'team', periodSeconds: 60 });
  for (let i = 0; i < 60 * 600 && m.phase !== 'final'; i++) {
    step(m, think(m, skaterById(m, m.controlledId)));
    each(m);
  }
  return m;
}

describe('computer play', () => {
  const matches = [1, 2, 3, 4, 5, 6].map((seed) => autoplay(seed));
  const total = (type: string) => matches.reduce((n, m) => n + eventsOf(m, type).length, 0);

  it('finishes matches with a believable amount of hockey', () => {
    expect(matches.every((m) => m.phase === 'final')).toBe(true);
    const goals = total('goal') / matches.length;
    expect(goals).toBeGreaterThan(1.5);
    expect(goals).toBeLessThan(12);
    expect(matches.reduce((n, m) => n + m.score[0], 0)).toBeGreaterThan(0);
    expect(matches.reduce((n, m) => n + m.score[1], 0)).toBeGreaterThan(0);
  });

  it('has goalies who make more saves than they concede', () => {
    expect(total('save')).toBeGreaterThan(total('goal'));
  });

  it('completes a good share of its passes', () => {
    expect(total('passComplete') / total('pass')).toBeGreaterThan(0.45);
  });

  it('keeps everyone on the rink, spread out, with goalies at home', () => {
    let spread = 0;
    let samples = 0;
    const problems = new Set<string>();
    autoplay(11, (m) => {
      if (!isInsideRink(m.puck.pos, 0)) problems.add('puck outside');
      for (const s of m.skaters.filter((k) => k.onIce)) {
        if (!Number.isFinite(s.pos.x + s.pos.z)) problems.add('NaN');
        if (!isInsideRink(s.pos, 0)) problems.add('skater outside');
        if (s.role === 'G' && m.phase === 'play' && (Math.abs(s.pos.x) < GOAL.line - 2.5 || Math.abs(s.pos.z) > 1.8)) {
          problems.add('goalie wandered');
        }
      }
      if (m.phase !== 'play') return;
      const home = m.skaters.filter((s) => s.onIce && s.team === 0 && s.role !== 'G' && s.leaving < 0);
      let min = Infinity;
      for (let i = 0; i < home.length; i++) {
        for (let j = i + 1; j < home.length; j++) {
          min = Math.min(min, Math.hypot(home[i].pos.x - home[j].pos.x, home[i].pos.z - home[j].pos.z));
        }
      }
      if (Number.isFinite(min)) {
        spread += min;
        samples++;
      }
    });
    expect([...problems]).toEqual([]);
    expect(spread / samples).toBeGreaterThan(3.5);
  });
});

describe('goalie and teammates', () => {
  it('stops a straight shot from the blue line', () => {
    const m = newMatch();
    scenario(m, ['h-christopher', 'a-g']);
    place(m, 'h-christopher', 9, 0);
    givePuck(m, 'h-christopher');
    stepFor(m, 0.3, cmd({ shoot: true }));
    stepFor(m, 1, cmd());
    expect(m.score).toEqual([0, 0]);
    expect(eventsOf(m, 'save').length).toBeGreaterThan(0);
  });

  it.each([
    ['from the wing into the far corner', 19, 6, -1],
    ['from point blank across the goalie', 22, 2, -1],
    ['from the slot into a corner', 18, 0, 1],
  ])('can be beaten %s, but not every time', (_label, x, z, aim) => {
    let goals = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const m = newMatch({ seed });
      scenario(m, ['h-christopher', 'a-g']);
      place(m, 'h-christopher', x, z, Math.atan2(-z, 26 - x));
      givePuck(m, 'h-christopher');
      stepFor(m, 0.5, cmd({ shoot: true }));
      stepFor(m, 1.2, cmd({ move: { x: 0, z: aim } }));
      goals += m.score[0];
    }
    expect(goals / 60).toBeGreaterThan(0.02); // sharp angles stay hard
    expect(goals / 60).toBeLessThan(0.7);
  });

  it('is not beaten every time by a skater who comes in and drifts to one side', () => {
    let goals = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const m = newMatch({ seed });
      scenario(m, ['h-christopher', 'a-g']);
      const me = place(m, 'h-christopher', 11, 0);
      givePuck(m, 'h-christopher');
      while (me.pos.x < 19) step(m, cmd({ move: { x: 1, z: 0 } }));
      stepFor(m, 0.5, cmd({ shoot: true, move: { x: 0.3, z: 1 } }));
      stepFor(m, 1.2, cmd({ move: { x: 0, z: 1 } }));
      goals += m.score[0];
    }
    expect(goals / 60).toBeGreaterThan(0.25); // a good chance stays a good chance
    expect(goals / 60).toBeLessThan(0.85);
  });

  it('passes to a teammate who calls for the puck', () => {
    const m = newMatch();
    const mate = m.skaters.find((s) => s.team === 0 && s.onIce && s.role !== 'G' && s.id !== 'h-christopher')!;
    scenario(m, ['h-christopher', mate.id]);
    place(m, mate.id, -12, -6);
    place(m, 'h-christopher', -2, 4);
    givePuck(m, mate.id);
    step(m, cmd({ pass: true }));
    stepFor(m, 0.6);
    expect(eventsOf(m, 'pass')[0]).toMatchObject({ actor: mate.id, target: 'h-christopher' });
  });
});
