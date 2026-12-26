import { describe, expect, it } from 'vitest';
import { step } from '../src/sim/match';
import { penaltySeconds } from '../src/sim/penalties';
import { simulateMatch } from '../src/sim/simulate';
import type { MatchState } from '../src/sim/types';
import { cmd, eventsOf, givePuck, newMatch, place, scenario, stepFor } from './helpers';

const ME = 'h-christopher';
const onIce = (m: MatchState, team: 0 | 1) => m.skaters.filter((s) => s.team === team && s.onIce && s.role !== 'G');

/** Christopher (wing) next to an opponent; the puck is far away with a team mate. */
function foul(facing = 0, foeFacing = Math.PI, puckOnFoe = false) {
  const m = newMatch({ periodSeconds: 600 });
  while (m.phase !== 'play') step(m, cmd());
  const mate = onIce(m, 0).find((s) => s.id !== ME)!;
  const foe = onIce(m, 1)[0];
  place(m, ME, 0, 0, facing);
  place(m, foe.id, 1.1, 0, foeFacing);
  place(m, mate.id, -18, 8);
  givePuck(m, puckOnFoe ? foe.id : mate.id);
  step(m, cmd({ check: true }));
  return { m, foe };
}

describe('penalties', () => {
  it('sends a player off for a check away from the puck', () => {
    const { m } = foul();
    expect(eventsOf(m, 'penalty')[0]).toMatchObject({ actor: ME, team: 0, reason: 'interference' });
    expect(m.phase).toBe('faceoff');
    expect(onIce(m, 0).map((s) => s.role).sort()).toEqual(['C', 'D']);
    expect(m.teams[0].box).toMatchObject({ id: ME, role: 'W' });
  });

  it('allows a clean check on the carrier but not one from behind', () => {
    expect(eventsOf(foul(0, Math.PI, true).m, 'penalty')).toHaveLength(0);
    expect(eventsOf(foul(0, 0, true).m, 'penalty')[0]).toMatchObject({ reason: 'behind' });
  });

  it('keeps the place empty through line changes and fills it once the time is up', () => {
    const { m } = foul();
    let changed = false;
    const line = m.teams[0].line;
    let played = 0;
    while (m.teams[0].box && played < 60 * 400) {
      expect(onIce(m, 0).filter((s) => s.role === 'W')).toHaveLength(0);
      step(m, cmd({ change: played === 30 }));
      if (m.teams[0].line !== line) changed = true;
      played++;
    }
    stepFor(m, 1);
    expect(eventsOf(m, 'penaltyEnd')).toHaveLength(1);
    expect(changed || m.time > penaltySeconds(m)).toBe(true);
    expect(onIce(m, 0).filter((s) => s.role === 'W')).toHaveLength(1);
    expect(new Set(onIce(m, 0).map((s) => s.id)).size).toBe(3);
  });

  it('ends with a goal against the short side', () => {
    const { m } = foul();
    while (m.phase !== 'play') step(m, cmd());
    const foe = onIce(m, 1)[0];
    scenario(m, [foe.id]);
    m.puck.owner = null;
    m.puck.shooter = foe.id;
    m.puck.pos = { x: -25.5, z: 0 };
    m.puck.vel = { x: -20, z: 0 };
    for (let i = 0; i < 30 && m.phase === 'play'; i++) step(m, cmd());
    expect(m.phase).toBe('goal');
    expect(m.teams[0].box).toBeNull();
  });

  it('drops the puck without a centre', () => {
    const { m } = foul();
    const centre = onIce(m, 0).find((s) => s.role === 'C')!;
    m.teams[0].box = { id: centre.id, role: 'C', left: 30 };
    centre.onIce = false;
    stepFor(m, 5);
    expect(eventsOf(m, 'faceoff').length).toBeGreaterThan(1);
  });

  it('happens now and then, and more often against a rough side', () => {
    let calm = 0;
    let rough = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const config = { seed, mode: 'team' as const, periodSeconds: 180, periods: 3 };
      calm += eventsOf(simulateMatch(config), 'penalty').length;
      const neutral = { check: 1, shoot: 1, pass: 1 };
      rough += eventsOf(simulateMatch({ ...config, styles: [neutral, { check: 2.4, shoot: 1, pass: 1 }] }), 'penalty').length;
    }
    expect(calm / 8).toBeGreaterThan(0.8);
    expect(calm / 8).toBeLessThan(4);
    expect(rough).toBeGreaterThan(calm);
  }, 60_000);
});
