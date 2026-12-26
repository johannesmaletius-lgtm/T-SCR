import { describe, expect, it } from 'vitest';
import { createMatch, skaterById, step } from '../src/sim/match';
import { defaultSquads } from '../src/sim/roster';
import { simulateMatch } from '../src/sim/simulate';
import { activeSkaters, attackDir } from '../src/sim/state';
import { idleCommand, type Tactic } from '../src/sim/types';
import { eventsOf, place, scenario, stepFor, cmd } from './helpers';

const base = { seed: 3, mode: 'team' as const, periodSeconds: 60, periods: 3 };

describe('squads and skills', () => {
  it('plays with the squads it is given', () => {
    const [home, away] = defaultSquads({ position: 'W', number: 19, handedness: 'L' });
    home.lines[0][0] = { ...home.lines[0][0], id: 'h-new', name: 'Neu Zugang' };
    const m = createMatch({ ...base, squads: [home, away] });
    expect(skaterById(m, 'h-new')).toMatchObject({ team: 0, name: 'Neu Zugang', onIce: true });
  });

  it('gives control to a home skater even without Christopher', () => {
    const [home, away] = defaultSquads({ position: 'W', number: 19, handedness: 'L' });
    home.lines[0][1] = { ...home.lines[0][1], id: 'h-other' };
    const m = createMatch({ ...base, squads: [home, away] });
    expect(skaterById(m, m.controlledId)).toMatchObject({ team: 0 });
  });

  it('makes a better skater faster', () => {
    const topSpeed = (skating: number) => {
      const squads = defaultSquads({ position: 'W', number: 19, handedness: 'L' });
      const me = squads[0].lines[0].find((p) => p.id === 'h-christopher')!;
      me.skills = { ...me.skills, skating };
      const m = createMatch({ ...base, mode: 'player', squads });
      scenario(m, ['h-christopher']);
      place(m, 'h-christopher', -20, 5);
      stepFor(m, 2, cmd({ move: { x: 1, z: 0 } }));
      return skaterById(m, 'h-christopher').vel.x;
    };
    expect(topSpeed(90)).toBeGreaterThan(topSpeed(40) + 1);
  });
});

describe('tactics and full results', () => {
  it('moves the team up the ice when told to attack', () => {
    const depth = (tactic: Tactic) => {
      let sum = 0;
      let n = 0;
      for (const seed of [1, 2, 3]) {
        const m = createMatch({ ...base, seed, autoplay: true, tactics: [tactic, 'balanced'] });
        for (let i = 0; i < 60 * 200 && m.phase !== 'final'; i++) {
          step(m, idleCommand());
          const carrier = m.puck.owner ? skaterById(m, m.puck.owner) : null;
          if (m.phase !== 'play' || carrier?.team !== 1) continue;
          for (const s of activeSkaters(m, 0)) {
            sum += s.pos.x * attackDir(m, 0);
            n++;
          }
        }
      }
      return sum / n;
    };
    expect(depth('offensive')).toBeGreaterThan(depth('defensive') + 1.5);
  });

  it('never ends a decisive match in a draw', () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const m = simulateMatch({ ...base, seed, periodSeconds: 20, decisive: true });
      expect(m.phase).toBe('final');
      expect(m.score[0]).not.toBe(m.score[1]);
    }
  });

  it('simulates the same match from the same seed', () => {
    const a = simulateMatch(base);
    const b = simulateMatch(base);
    expect(a.score).toEqual(b.score);
    expect(a.events).toEqual(b.events);
    expect(eventsOf(a, 'matchEnd')).toHaveLength(1);
  });
});
