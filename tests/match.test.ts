import { describe, expect, it } from 'vitest';
import { skaterById, step } from '../src/sim/match';
import { GOAL } from '../src/sim/rink';
import { cmd, eventsOf, givePuck, newMatch, place, scenario, stepFor } from './helpers';

const ME = 'h-christopher';

describe('match setup and flow', () => {
  it('opens with a center faceoff, 3 skaters and a goalie per team, 3 on each bench', () => {
    const m = newMatch();
    expect(m.phase).toBe('faceoff');
    expect(m.puck.pos).toEqual({ x: 0, z: 0 });
    for (const team of [0, 1]) {
      const mine = m.skaters.filter((s) => s.team === team);
      expect(mine.filter((s) => s.onIce && s.role !== 'G')).toHaveLength(3);
      expect(mine.filter((s) => s.onIce && s.role === 'G')).toHaveLength(1);
      expect(mine.filter((s) => !s.onIce)).toHaveLength(3);
    }
  });

  it('uses the chosen position, number and handedness for Christopher', () => {
    const m = newMatch({ player: { position: 'D', number: 44, handedness: 'R' } });
    const me = skaterById(m, ME);
    expect([me.role, me.number, me.handedness, me.onIce]).toEqual(['D', 44, 'R', true]);
    const line = m.skaters.filter((s) => s.team === 0 && s.onIce && s.role !== 'G').map((s) => s.role);
    expect(line.sort()).toEqual(['C', 'D', 'W']);
  });

  it('drops the puck within a few seconds and only then runs the clock', () => {
    const m = newMatch();
    stepFor(m, 0.5);
    expect(m.clock).toBe(120);
    stepFor(m, 3);
    expect(m.phase).toBe('play');
    expect(m.clock).toBeLessThan(120);
  });

  it('ends after three periods, adding one overtime when tied', () => {
    const m = newMatch({ periodSeconds: 2 });
    scenario(m, []);
    for (let i = 0; i < 60 * 60 && m.phase !== 'final'; i++) step(m, cmd());
    expect(m.phase).toBe('final');
    expect(m.period).toBe(4);
    expect(eventsOf(m, 'periodEnd')).toHaveLength(4);
    expect(eventsOf(m, 'matchEnd')).toHaveLength(1);
  });

  it('blows the whistle on a dead puck and restarts with a faceoff', () => {
    const m = newMatch();
    scenario(m, []);
    m.puck.pos = { x: 28.8, z: 9 };
    stepFor(m, 7);
    expect(eventsOf(m, 'whistle')).toHaveLength(1);
  });

  it('produces the same match from the same seed and inputs', () => {
    const run = () => {
      const m = newMatch({ seed: 99 });
      stepFor(m, 20, cmd({ move: { x: 1, z: 0.3 } }));
      return JSON.stringify([m.puck, m.skaters, m.events, m.score]);
    };
    expect(run()).toBe(run());
  });
});

describe('skating and puck control', () => {
  it('accelerates gradually and coasts after release', () => {
    const m = newMatch();
    scenario(m, [ME]);
    const me = place(m, ME, 0, 5);
    step(m, cmd({ move: { x: 1, z: 0 } }));
    expect(me.vel.x).toBeGreaterThan(0);
    expect(me.vel.x).toBeLessThan(1);
    stepFor(m, 1.5, cmd({ move: { x: 1, z: 0 } }));
    const fast = me.vel.x;
    stepFor(m, 0.5);
    expect(me.vel.x).toBeGreaterThan(fast * 0.5);
  });

  it('limits oversized stick input', () => {
    const speedWith = (x: number) => {
      const m = newMatch();
      scenario(m, [ME]);
      const me = place(m, ME, -10, 5);
      stepFor(m, 1, cmd({ move: { x, z: 0 } }));
      return me.vel.x;
    };
    expect(speedWith(10)).toBe(speedWith(1));
  });

  it('picks up a loose puck and carries it', () => {
    const m = newMatch();
    scenario(m, [ME]);
    place(m, ME, 0, 5);
    m.puck.pos = { x: 2, z: 5 };
    stepFor(m, 1.5, cmd({ move: { x: 1, z: 0 } }));
    expect(m.puck.owner).toBe(ME);
    const me = skaterById(m, ME);
    expect(Math.hypot(m.puck.pos.x - me.pos.x, m.puck.pos.z - me.pos.z)).toBeLessThan(1.6);
  });

  it('passes to the teammate in the aim direction without teleporting the puck', () => {
    const m = newMatch();
    const mate = m.skaters.find((s) => s.team === 0 && s.onIce && s.role !== 'G' && s.id !== ME)!;
    scenario(m, [ME, mate.id, 'a-g']); // with an empty net the mate would shoot at once
    place(m, ME, 0, 0);
    place(m, mate.id, 2, 9, -Math.PI / 2);
    givePuck(m, ME);
    step(m, cmd({ pass: true, move: { x: 0, z: 1 } }));
    expect(m.puck.owner).toBeNull();
    expect(m.puck.pos.z).toBeLessThan(2);
    stepFor(m, 1.2);
    expect(m.puck.owner).toBe(mate.id);
    expect(eventsOf(m, 'passComplete')[0]).toMatchObject({ actor: ME, target: mate.id });
  });

  it('shoots harder after charging than after a tap', () => {
    const shotSpeed = (holdSeconds: number) => {
      const m = newMatch();
      scenario(m, [ME]);
      place(m, ME, 10, 0);
      givePuck(m, ME);
      stepFor(m, holdSeconds, cmd({ shoot: true }));
      step(m, cmd());
      return Math.hypot(m.puck.vel.x, m.puck.vel.z);
    };
    expect(shotSpeed(0.9)).toBeGreaterThan(shotSpeed(0.05) + 8);
  });

  it('scores once into an empty net, stops the clock and restarts at center', () => {
    const m = newMatch();
    scenario(m, [ME]);
    place(m, ME, GOAL.line - 6, 0);
    givePuck(m, ME);
    stepFor(m, 0.4, cmd({ shoot: true }));
    stepFor(m, 1);
    expect(m.score).toEqual([1, 0]);
    expect(m.phase).toBe('goal');
    const clock = m.clock;
    expect(eventsOf(m, 'goal')).toHaveLength(1);
    expect(eventsOf(m, 'goal')[0]).toMatchObject({ actor: ME, team: 0 });
    stepFor(m, 6);
    expect(m.score).toEqual([1, 0]);
    expect(m.clock).toBeGreaterThan(clock - 2);
    expect(eventsOf(m, 'faceoff').length).toBeGreaterThan(0);
  });

  it('knocks the puck loose with a check', () => {
    const m = newMatch();
    const foe = m.skaters.find((s) => s.team === 1 && s.onIce && s.role !== 'G')!;
    scenario(m, [ME, foe.id]);
    place(m, ME, 0, 5, 0);
    place(m, foe.id, 1.3, 5, Math.PI);
    givePuck(m, foe.id);
    step(m, cmd({ check: true }));
    expect(m.puck.owner).not.toBe(foe.id);
    expect(eventsOf(m, 'check')[0]).toMatchObject({ actor: ME, target: foe.id, onCarrier: true });
  });
});
