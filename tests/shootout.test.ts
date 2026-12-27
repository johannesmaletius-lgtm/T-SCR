import { describe, expect, it } from 'vitest';
import { ATTEMPT_SECONDS, createShootout, decided, stepShootout, type Shootout } from '../src/sim/shootout';
import { createRng } from '../src/sim/rng';
import { PLAYER_ID, skaterById } from '../src/sim/state';
import { GOAL } from '../src/sim/rink';
import { idleCommand, type Command } from '../src/sim/types';
import { cmd } from './helpers';

const start = (seed = 4) => createShootout({ seed, player: { position: 'W', number: 19, handedness: 'L' } });
const onIce = (s: Shootout) => s.match.skaters.filter((x) => x.onIce);
const run = (s: Shootout, done: () => boolean, command: Command | (() => Command) = idleCommand()) => {
  for (let i = 0; i < 60 * 900 && !done(); i++) stepShootout(s, typeof command === 'function' ? command() : command);
  expect(done()).toBe(true);
};
/** Puts the puck just in front of a goal, moving in. */
const score = (s: Shootout) => {
  const end = s.turn === 0 ? 1 : -1;
  const keeper = onIce(s).find((x) => x.role === 'G')!;
  keeper.pickupLock = 9;
  Object.assign(s.match.puck, { owner: null, pos: { x: end * (GOAL.line - 0.3), z: 0.6 }, vel: { x: end * 20, z: 0 }, shooter: s.shooter });
};

describe('shootout', () => {
  it('starts with Christopher alone against the goalie', () => {
    const s = start();
    expect(onIce(s).map((x) => [x.team, x.role])).toEqual(expect.arrayContaining([[0, 'W'], [1, 'G']]));
    expect(onIce(s)).toHaveLength(2);
    expect(s.match.puck.owner).toBe(PLAYER_ID);
    expect(s.match.controlledId).toBe(PLAYER_ID);
  });

  it('counts a goal and then puts the player into the own net', () => {
    const s = start();
    score(s);
    run(s, () => s.turn === 1);
    expect(s.results).toEqual([[true], []]);
    const me = skaterById(s.match, s.match.controlledId);
    expect([me.team, me.role]).toEqual([0, 'G']);
    expect(onIce(s)).toHaveLength(2);
    expect(skaterById(s.match, s.match.puck.owner!).team).toBe(1);
  });

  it('ends an attempt that leads to nothing', () => {
    const s = start();
    run(s, () => s.turn === 1);
    expect(s.results[0]).toEqual([false]);
    expect(s.match.time).toBeLessThan(ATTEMPT_SECONDS + 4);
  });

  it('does not allow a rebound', () => {
    const s = start();
    Object.assign(s.match.puck, { owner: null, pos: { x: GOAL.line + 1.6, z: 4 }, vel: { x: 0, z: 0 } });
    stepShootout(s, idleCommand());
    score(s);
    run(s, () => s.turn === 1);
    expect(s.results[0]).toEqual([false]);
  });

  it('lets the player move the goalie and go down', () => {
    const s = start();
    score(s);
    run(s, () => s.turn === 1);
    const me = skaterById(s.match, s.match.controlledId);
    const z = me.pos.z;
    for (let i = 0; i < 20; i++) stepShootout(s, cmd({ move: { x: 0, z: 1 } }));
    expect(me.pos.z).toBeGreaterThan(z + 0.3);
    stepShootout(s, cmd({ shoot: true }));
    expect(me.anim).toBe('butterfly');
    for (let i = 0; i < 200 && s.turn === 1 && s.pause === 0; i++) stepShootout(s, cmd({ move: { x: 1, z: 1 } }));
    expect(Math.abs(me.pos.z)).toBeLessThan(2);
    expect(me.pos.x).toBeLessThan(-GOAL.line + 3);
  });
});

describe('deciding a shootout', () => {
  const t = true;
  const f = false;
  it.each([
    [[[t, t, t], [f, f, f]], 0], // two attempts left cannot make up three
    [[[t, t, t], [f, f]], null],
    [[[t, t, f], [f, f]], null],
    [[[f, f, f], [t, t, f]], null],
    [[[f, f, f, f], [t, t, f]], 1],
    [[[t, f, f, f, f], [t, f, f, f, f]], null], // sudden death
    [[[t, f, f, f, f, t], [t, f, f, f, f]], null], // the answer is still to come
    [[[t, f, f, f, f, t], [t, f, f, f, f, f]], 0],
  ] as [[boolean[], boolean[]], 0 | 1 | null][])('%j', (results, winner) => {
    expect(decided(results)).toBe(winner);
  });

  it('always finds a winner and is the same for the same seed and inputs', () => {
    const play = (seed: number) => {
      const s = start(seed);
      const rng = createRng(seed);
      let c = idleCommand();
      let i = 0;
      run(s, () => s.winner !== null && s.pause === 0, () => {
        if (i++ % 20 === 0) c = cmd({ move: { x: rng.next(), z: rng.next() * 2 - 1 }, shoot: rng.next() < 0.5, check: rng.next() < 0.2 });
        return c;
      });
      return s;
    };
    for (let seed = 1; seed <= 8; seed++) {
      const s = play(seed);
      const goals = s.results.map((r) => r.filter(Boolean).length);
      expect(goals[s.winner!]).toBeGreaterThan(goals[1 - s.winner!]);
      expect(s.match.score).toEqual(goals);
      expect(play(seed).results).toEqual(s.results);
    }
  });
});

describe('balance of a penalty', () => {
  type Player = (s: Shootout) => Command;
  const me = (s: Shootout) => skaterById(s.match, s.match.controlledId);
  /** Shoots from the slot into a corner. */
  const shooter: Player = (s) => {
    const { x } = me(s).pos;
    return cmd({ move: { x: x > 18 ? 0.3 : 1, z: x > 18 ? (s.results[0].length % 2 ? 1 : -1) : 0 }, shoot: x > 16 && x < 19.5 });
  };
  const asleep: Player = () => idleCommand();
  /** Stays between puck and net and reacts to the shot like a person. */
  const keeper = (): Player => {
    let seen = 0;
    return (s) => {
      const { puck } = s.match;
      const g = me(s);
      const flying = !puck.owner && puck.vel.x < -12;
      seen = flying ? seen + 1 / 60 : 0;
      const line = (puck.pos.z * (g.pos.x + GOAL.line)) / Math.max(1, puck.pos.x + GOAL.line);
      const want = seen > 0.22 ? puck.pos.z + (puck.vel.z * (g.pos.x - puck.pos.x)) / puck.vel.x : line;
      return cmd({ move: { x: g.pos.x < -24.8 ? 1 : 0, z: Math.max(-1, Math.min(1, (want - g.pos.z) * 5)) }, shoot: seen > 0.22 });
    };
  };
  const rates = (shoot: Player, save: () => Player) => {
    const all: [boolean[], boolean[]] = [[], []];
    for (let seed = 1; seed <= 40; seed++) {
      const s = start(seed);
      const hold = save();
      run(s, () => s.winner !== null && s.pause === 0, () => (s.turn ? hold(s) : shoot(s)));
      s.results.forEach((r, i) => all[i].push(...r));
    }
    return all.map((r) => r.filter(Boolean).length / r.length);
  };

  it('is a fair duel for shooter and goalie', () => {
    const [ours, theirs] = rates(shooter, keeper);
    expect(ours).toBeGreaterThan(0.25);
    expect(ours).toBeLessThan(0.65);
    expect(theirs).toBeGreaterThan(0.2);
    expect(theirs).toBeLessThan(0.6);
  });

  it('punishes a goalie who does nothing', () => {
    expect(rates(shooter, () => asleep)[1]).toBeGreaterThan(0.65);
  });
});
