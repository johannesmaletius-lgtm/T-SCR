import { describe, expect, it } from 'vitest';
import { skaterById, step } from '../src/sim/match';
import { benchSpot } from '../src/sim/shifts';
import type { MatchState } from '../src/sim/types';
import { cmd, eventsOf, givePuck, newMatch, place, scenario, stepFor } from './helpers';

const ME = 'h-christopher';
const untilPlay = (m: MatchState) => {
  while (m.phase !== 'play') step(m, cmd());
};
const myIce = (m: MatchState) => m.skaters.filter((s) => s.team === 0 && s.onIce && s.role !== 'G');

describe('shifts', () => {
  it('rotates lines so Christopher sits down and comes back', () => {
    const m = newMatch({ periodSeconds: 600 });
    let sat = false;
    let returned = false;
    for (let i = 0; i < 60 * 200; i++) {
      step(m, cmd());
      const on = skaterById(m, ME).onIce;
      if (!on) sat = true;
      if (sat && on) returned = true;
      const full = m.teams[0].box ? 2 : 3;
      expect(myIce(m)).toHaveLength(full);
      expect(new Set(myIce(m).map((s) => s.role)).size).toBe(full);
    }
    expect([sat, returned]).toEqual([true, true]);
    expect(eventsOf(m, 'shiftEnd').some((e) => e.actor === ME && e.seconds! > 10)).toBe(true);
  });

  it('lets the bench recover energy', () => {
    const m = newMatch();
    untilPlay(m);
    const resting = m.skaters.find((s) => s.team === 0 && !s.onIce)!;
    resting.energy = 0.2;
    stepFor(m, 5);
    expect(resting.energy).toBeGreaterThan(0.25);
  });

  it('keeps control of Christopher while he skates off after asking for a change', () => {
    const m = newMatch();
    untilPlay(m);
    step(m, cmd({ change: true }));
    const me = skaterById(m, ME);
    expect(me.leaving).toBeGreaterThanOrEqual(0);
    for (let i = 0; i < 60 * 8 && me.onIce && m.phase === 'play'; i++) {
      const bench = benchSpot(0);
      step(m, cmd({ move: { x: bench.x - me.pos.x, z: bench.z - me.pos.z } }));
      expect(m.controlledId).toBe(ME);
    }
    expect(me.onIce).toBe(false);
  });

  it('completes the change even if the player ignores it', () => {
    const m = newMatch({ periodSeconds: 600 });
    untilPlay(m);
    step(m, cmd({ change: true }));
    stepFor(m, 22, cmd({ move: { x: 1, z: 1 } }));
    expect(eventsOf(m, 'shiftEnd').some((e) => e.actor === ME)).toBe(true);
  });
});

describe('who you control', () => {
  const withMate = (mode: 'player' | 'team') => {
    const m = newMatch({ mode });
    const mate = myIce(m).find((s) => s.id !== ME)!;
    scenario(m, [ME, mate.id]);
    place(m, ME, -5, 0);
    place(m, mate.id, 5, 5);
    givePuck(m, mate.id);
    step(m, cmd());
    return { m, mate };
  };

  it('never switches away from Christopher in a player career', () => {
    const { m } = withMate('player');
    expect(m.controlledId).toBe(ME);
    step(m, cmd({ switch: true }));
    expect(m.controlledId).toBe(ME);
  });

  it('follows the puck carrier in team control', () => {
    const { m, mate } = withMate('team');
    expect(m.controlledId).toBe(mate.id);
  });
});
