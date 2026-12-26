import { describe, expect, it } from 'vitest';
import { difficulty, withDifficulty } from '../src/career/difficulty';
import { matchConfig, newCareer } from '../src/career/career';
import { matchPay, pointsLog } from '../src/career/overall';
import { check } from '../src/sim/actions';
import { skaterById, step } from '../src/sim/match';
import { GOAL } from '../src/sim/rink';
import { simulateMatch } from '../src/sim/simulate';
import type { MatchEvent } from '../src/sim/types';
import { cmd, eventsOf, givePuck, newMatch, place, scenario, stepFor } from './helpers';

const ME = 'h-christopher';
const foeIn = (m: ReturnType<typeof newMatch>) => m.skaters.find((s) => s.team === 1 && s.onIce && s.role === 'C')!;

describe('faceoff', () => {
  const centre = (seed: number) => newMatch({ seed, player: { position: 'C', number: 19, handedness: 'L' } });
  const winners = (play: (m: ReturnType<typeof newMatch>) => void) => {
    let won = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const m = centre(seed);
      play(m);
      for (let i = 0; i < 120 && m.phase !== 'play'; i++) step(m, cmd());
      if (eventsOf(m, 'faceoff')[0].team === 0) won++;
    }
    return won;
  };
  const until = (m: ReturnType<typeof newMatch>, done: () => boolean, over = {}) => {
    for (let i = 0; i < 600 && !done(); i++) step(m, cmd(over));
  };

  it('goes to the centre who presses right after the drop', () => {
    expect(winners((m) => {
      until(m, () => m.phase === 'drop');
      step(m, cmd({ pass: true }));
    })).toBe(60);
  });

  it('cannot be won by holding the shot button the whole time', () => {
    expect(winners((m) => until(m, () => m.phase === 'play', { shoot: true }))).toBeLessThan(30);
  });

  it('is mostly lost by whoever moves too early', () => {
    expect(winners((m) => {
      until(m, () => m.timer < 0.2);
      step(m, cmd({ pass: true }));
      expect(m.draw.early).toBe(true);
      until(m, () => m.phase === 'drop');
      step(m, cmd({ pass: true })); // pressing again does not repair it
    })).toBeLessThan(20);
  });

  it('sends the puck where the winner pulls it', () => {
    const m = centre(3);
    until(m, () => m.phase === 'drop');
    step(m, cmd({ pass: true, move: { x: 0, z: 1 } }));
    expect(m.puck.vel.z).toBeGreaterThan(6);
    expect(Math.abs(m.puck.vel.x)).toBeLessThan(2);
  });
});

describe('deke', () => {
  const duel = (seed = 7) => {
    const m = newMatch({ seed });
    const foe = foeIn(m);
    scenario(m, [ME, foe.id]);
    const me = place(m, ME, 0, 5, 0);
    givePuck(m, ME);
    return { m, me, foe };
  };

  it('jumps sideways with the puck, towards the pressed side', () => {
    for (const side of [1, -1]) {
      const { m, me, foe } = duel();
      place(m, foe.id, 20, -5);
      me.vel = { x: 5, z: 0 };
      step(m, cmd({ check: true, move: { x: 0.7, z: 0.7 * side } }));
      expect(me.vel.z * side).toBeGreaterThan(3);
      expect(me.energy).toBeLessThan(0.98);
      stepFor(m, 0.3, cmd({ move: { x: 1, z: 0 } }));
      expect(m.puck.owner).toBe(ME);
    }
  });

  it('lets a check run into nothing and costs the checker his balance', () => {
    const { m, me, foe } = duel();
    place(m, foe.id, 1.4, 5, Math.PI);
    me.deke = 0.3;
    check(m, foe);
    expect(eventsOf(m, 'evade')[0]).toMatchObject({ actor: ME, target: foe.id });
    expect(eventsOf(m, 'check')).toHaveLength(0);
    expect(m.puck.owner).toBe(ME);
    expect(foe.stun).toBeGreaterThan(0.2);
  });

  it('needs a moment before the next one', () => {
    const { m, me, foe } = duel();
    place(m, foe.id, 20, -5);
    step(m, cmd({ check: true }));
    const energy = me.energy;
    stepFor(m, 0.5, cmd({ check: true }));
    expect(energy - me.energy).toBeLessThan(0.02);
  });

  it('is worth points when it beats somebody', () => {
    const log = pointsLog([{ id: 1, time: 0, period: 1, type: 'evade', team: 0, pos: { x: 0, z: 0 }, actor: ME, target: 'a-1' }]);
    expect(log).toMatchObject([{ label: 'Ausgespielt', points: 5 }]);
  });
});

describe('one-timer', () => {
  const receive = (over: object, x = GOAL.line - 9) => {
    const m = newMatch();
    const mate = m.skaters.find((s) => s.team === 0 && s.onIce && s.role === 'C')!;
    scenario(m, [ME, mate.id]);
    place(m, ME, x, 4, 0);
    place(m, mate.id, x, -5, Math.PI / 2);
    m.controlledId = ME;
    givePuck(m, mate.id);
    skaterById(m, ME).calling = 1;
    for (let i = 0; i < 180 && !eventsOf(m, 'shot').length; i++) step(m, cmd(over));
    return m;
  };

  it('shoots at once when the shot is held while the pass arrives', () => {
    const m = receive({ shoot: true });
    const [shot] = eventsOf(m, 'shot');
    const [pass] = eventsOf(m, 'passComplete');
    expect(shot).toMatchObject({ actor: ME, oneTimer: true });
    expect(shot.time - pass.time).toBeLessThan(0.1);
    expect(Math.hypot(m.puck.vel.x, m.puck.vel.z)).toBeGreaterThan(28);
  });

  it('does not happen without the button or far from the goal', () => {
    expect(eventsOf(receive({}), 'shot')).toHaveLength(0);
    expect(eventsOf(receive({ shoot: true }, 0), 'shot')).toHaveLength(0);
  });
});

describe('difficulty', () => {
  const config = () => matchConfig(newCareer('player', 5, { position: 'W', number: 19, handedness: 'L' }));

  it('changes the opponents, never the own team', () => {
    const [easy, normal, hard] = (['leicht', 'normal', 'schwer'] as const).map((d) => withDifficulty(config(), d));
    expect(normal.squads).toEqual(config().squads);
    expect(easy.squads![0]).toEqual(normal.squads![0]);
    const skill = (c: typeof easy) => c.squads![1].lines[0][0].skills.defence;
    const goalie = (c: typeof easy) => c.squads![1].goalie.skills.defence;
    expect(skill(easy)).toBeLessThan(skill(normal));
    expect(skill(hard)).toBeGreaterThan(skill(normal));
    expect(goalie(easy)).toBeLessThan(goalie(normal));
    expect(goalie(hard)).toBeGreaterThan(goalie(normal));
  });

  it('pays more for a harder match', () => {
    const pay = (d: 'leicht' | 'normal' | 'schwer') => matchPay(60, 50, true, difficulty(d).pay);
    expect(pay('normal')).toBe(matchPay(60, 50, true));
    expect(pay('leicht')).toBeLessThan(pay('normal'));
    expect(pay('schwer')).toBeGreaterThan(pay('normal'));
  });
});

describe('the CPU', () => {
  it('dekes and shoots straight from passes, now and then', () => {
    const matches = [1, 2, 3].map((seed) => simulateMatch({ seed, mode: 'team', periodSeconds: 120, periods: 3 }));
    const count = (test: (e: MatchEvent) => boolean) => matches.reduce((n, m) => n + m.events.filter(test).length, 0) / matches.length;
    const shots = count((e) => e.type === 'shot');
    const oneTimers = count((e) => !!e.oneTimer);
    expect(oneTimers).toBeGreaterThan(1);
    expect(oneTimers).toBeLessThan(shots * 0.4);
    expect(count((e) => e.type === 'evade')).toBeGreaterThan(1);
  });
});
