import { describe, expect, it } from 'vitest';
import { crowdCue, cueFor, panOf } from '../src/audio/cues';
import { ALIKE, brightness, difference, inkOf, visitorsKit } from '../src/career/colours';
import { CLUBS } from '../src/career/data';
import { crowdLevel, despair, noise, replayShot, standsOf } from '../src/render/director';
import { figure } from '../src/render/crowd';
import { Pace } from '../src/render/pace';
import { replayLength, replayMoment } from '../src/render/replay';
import { isInsideRink } from '../src/sim/rink';
import type { EventType, MatchEvent, TeamId } from '../src/sim/types';
import { newMatch } from './helpers';

const event = (type: EventType, team: TeamId): MatchEvent => ({ id: 1, time: 0, period: 1, type, team, pos: { x: 0, z: 0 } });

describe('the two blocks of supporters', () => {
  const goal = (team: TeamId) => {
    const m = newMatch();
    m.phase = 'goal';
    m.events.push(event('goal', team));
    return m;
  };

  it('never cheer the same goal', () => {
    for (const host of [0, 1] as const) {
      for (const team of [0, 1] as const) {
        const { cheer, hands } = standsOf(goal(team), host);
        const home = team === host ? 0 : 1;
        expect(cheer[home]).toBe(1);
        expect(cheer[1 - home]).toBeLessThan(0.1);
        expect(hands[home]).toBe(0);
        expect(hands[1 - home]).toBe(1);
      }
    }
  });

  it('makes the hall quieter when the visitors score', () => {
    expect(noise(standsOf(goal(1), 0))).toBeLessThan(noise(standsOf(goal(0), 0)));
    expect(noise(standsOf(goal(0), 1))).toBeLessThan(noise(standsOf(goal(1), 1)));
  });

  it('puts the hands on the head for a moment when a shot was saved', () => {
    const m = newMatch();
    m.phase = 'play';
    m.time = 10;
    m.events.push({ ...event('save', 1), time: 9.6 });
    expect(despair(m, 0)).toBeGreaterThan(0.5);
    expect(despair(m, 1)).toBe(0);
    m.time = 12;
    expect(despair(m, 0)).toBe(0);
  });

  it('counts chances for the team they belong to', () => {
    const m = newMatch();
    m.phase = 'play';
    m.events.push(event('shot', 1));
    expect(crowdLevel(m, 1)).toBeGreaterThan(crowdLevel(m, 0));
  });

  it('starts the wave only for a clear lead of the home side', () => {
    const m = newMatch();
    m.phase = 'play';
    m.score = [3, 0];
    expect(standsOf(m, 0).wave).toBe(true);
    expect(standsOf(m, 1).wave).toBe(false);
    m.score = [2, 0];
    expect(standsOf(m, 0).wave).toBe(false);
  });
});

it('keeps a spectator within the budget of the model contract', () => {
  expect(figure().getAttribute('position').count / 3).toBeLessThanOrEqual(150);
});

describe('sounds of the hall', () => {
  it('keeps the organ for goals at home', () => {
    expect(cueFor(event('goal', 0), 0)).toBe('goal');
    expect(cueFor(event('goal', 0), 1)).toBe('away');
    expect(cueFor(event('goal', 1), 1)).toBe('against');
    expect(crowdCue(event('goal', 1), 1)).toBe('cheer');
    expect(crowdCue(event('goal', 1), 0)).toBeNull();
  });
  it('lets the home crowd take sides at a penalty', () => {
    expect(crowdCue(event('penalty', 0), 0)).toBe('boo');
    expect(crowdCue(event('penalty', 1), 0)).toBe('cheer');
    expect(crowdCue(event('penalty', 0), 1)).toBe('cheer');
  });
  it('never puts a sound on one speaker alone', () => {
    expect(panOf(0, 0)).toBe(0);
    expect(panOf(5, 0)).toBeGreaterThan(0);
    for (const x of [-60, 60]) expect(Math.abs(panOf(x, 0))).toBeLessThan(0.8);
  });
});

describe('club colours', () => {
  it('dresses the visitors so that both teams can be told apart, for every pair of clubs', () => {
    for (const own of CLUBS) {
      for (const foe of CLUBS) {
        if (own === foe) continue;
        const kit = visitorsKit(own.kit, foe.kit);
        expect(difference(own.kit.jersey, kit.jersey), `${own.id} – ${foe.id}`).toBeGreaterThanOrEqual(ALIKE);
        expect(difference(kit.jersey, kit.trim), foe.id).toBeGreaterThan(ALIKE); // the number stays readable
      }
    }
  });
  it('leaves a jersey alone that is different anyway', () => {
    const [scr, ste] = ['SCR', 'STE'].map((id) => CLUBS.find((c) => c.id === id)!.kit);
    expect(visitorsKit(scr, ste)).toBe(ste);
  });
  it('writes on the boards in a colour that can be read', () => {
    for (const c of CLUBS) expect(brightness(inkOf(c.kit)), c.id).toBeLessThan(0.5);
  });
});

describe('two looks at a goal', () => {
  it('shows the build-up, then the goal again from behind the net, and moves forward in both', () => {
    for (const frames of [70, 120, 165]) {
      const line = frames - 30;
      const length = replayLength(frames);
      expect(length).toBeLessThan(7.5);
      let last = replayMoment(frames, 0);
      expect(last).toMatchObject({ angle: 'corner', at: 0 });
      let cuts = 0;
      const crossed = { corner: false, net: false };
      for (let t = 0; t <= length; t += 1 / 60) {
        const m = replayMoment(frames, t);
        expect(m.at).toBeGreaterThanOrEqual(0);
        expect(m.at).toBeLessThanOrEqual(frames - 1);
        if (m.angle !== last.angle) cuts++;
        else expect(m.at).toBeGreaterThanOrEqual(last.at);
        if (m.at > line) crossed[m.angle] = true;
        last = m;
      }
      expect(cuts).toBe(1);
      expect(crossed).toEqual({ corner: true, net: true });
      expect(last.at).toBeGreaterThan(line + 20);
    }
  });

  it('keeps the camera behind the net inside the boards and above the goal', () => {
    for (const end of [1, -1] as const) {
      for (const z of [-0.8, 0, 0.8]) {
        for (let t = 0; t <= 4; t += 0.5) {
          const { eye, target } = replayShot(end, { x: end * 26.3, z: 0 }, t, 'net', z);
          if (z) expect(Math.sign(eye.z)).toBe(-Math.sign(z)); // never changes sides
          expect(isInsideRink(eye, 0.4)).toBe(true);
          expect(eye.y).toBeGreaterThan(1.8);
          expect(eye.x * end).toBeGreaterThan(target.x * end);
        }
      }
    }
  });
});

it('keeps the puck in the narrow picture of an upright phone', () => {
  const half = Math.atan(Math.tan((46 * 1.35 * Math.PI) / 360) * (390 / 844)); // half the width, in radians
  for (const end of [1, -1] as const) {
    for (const x of [8, 14, 20, 26.4]) {
      for (const z of [-10, -4, 0, 4, 8]) {
        const puck = { x: end * x, z };
        const { eye, target } = replayShot(end, puck, 2, 'corner', 0, true);
        expect(isInsideRink(eye, 0.4)).toBe(true);
        const to = (p: { x: number; z: number }) => Math.atan2(p.z - eye.z, p.x - eye.x);
        const off = Math.abs(Math.atan2(Math.sin(to(puck) - to(target)), Math.cos(to(puck) - to(target))));
        expect(off, `${end} ${x} ${z}`).toBeLessThan(half * 0.9);
      }
    }
  }
});

describe('resolution', () => {
  const run = (pace: Pace, dt: number, frames: number) => {
    let changes = 0;
    for (let i = 0; i < frames; i++) if (pace.frame(dt)) changes++;
    return changes;
  };
  it('stays full on a device that keeps up, a hiccup now and then included', () => {
    const pace = new Pace();
    for (let i = 0; i < 40; i++) {
      run(pace, 1 / 60, 50);
      run(pace, 0.1, 3);
    }
    expect(pace.ratio(2)).toBe(2);
  });
  it('goes down in steps on a slow one, never below what can be read, and starts again on request', () => {
    const pace = new Pace();
    expect(run(pace, 1 / 25, 90)).toBe(1);
    expect(pace.ratio(2)).toBeLessThan(2);
    run(pace, 1 / 25, 2000);
    expect(pace.ratio(2)).toBeGreaterThan(1);
    expect(pace.ratio(1)).toBeGreaterThanOrEqual(0.7);
    expect(run(pace, 1 / 25, 500)).toBe(0);
    pace.reset();
    expect(pace.ratio(2)).toBe(2);
  });
});
