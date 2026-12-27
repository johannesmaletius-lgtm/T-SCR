import { describe, expect, it } from 'vitest';
import { ENTRANCE, chooseCut, crowdLevel, entranceShot, finalShot, goalAngle, goalShot, houseLights, replayShot } from '../src/render/director';
import { scrape } from '../src/render/iceEffects';
import { isInsideRink } from '../src/sim/rink';
import { newMatch, stepFor } from './helpers';

describe('close-ups', () => {
  it('shows the centre faceoff, but is back in the broadcast view before the drop', () => {
    const match = newMatch();
    expect(chooseCut(match)).toBe('faceoff');
    while (match.timer > 0.5) stepFor(match, 1 / 60);
    expect(match.phase).toBe('faceoff');
    expect(chooseCut(match)).toBe('broadcast');
  });

  it('leaves the other faceoffs alone', () => {
    const match = newMatch();
    match.spot = { x: 20, z: 7 };
    expect(chooseCut(match)).toBe('broadcast');
  });

  it('lets the puck go in before it cuts to the scorer', () => {
    const match = newMatch();
    Object.assign(match, { phase: 'goal', timer: 2.9 });
    expect(chooseCut(match)).toBe('broadcast');
    match.timer = 2.4;
    expect(chooseCut(match)).toBe('goal');
  });

  it('keeps the camera on the ice for a scorer anywhere in the zone, for the whole shot', () => {
    for (const end of [1, -1] as const) {
      for (let x = 2; x <= 29; x += 1.5) {
        for (let z = -14; z <= 14; z += 1.4) {
          const scorer = { x: x * end, z };
          if (!isInsideRink(scorer, 0.45)) continue;
          const angle = goalAngle(scorer, end, []);
          for (const t of [0, 1.25, 2.5]) expect(isInsideRink(goalShot(scorer, angle, t).eye, 0.3)).toBe(true);
        }
      }
    }
  });

  it('moves round a skater who blocks the view', () => {
    const scorer = { x: 20, z: 0 };
    const open = goalAngle(scorer, 1, []);
    const blocker = { x: 20 + Math.cos(open) * 2, z: Math.sin(open) * 2 };
    const angle = goalAngle(scorer, 1, [blocker]);
    expect(Math.sin(Math.abs(angle - open)) * 2).toBeGreaterThan(0.8);
  });
});

describe('snow', () => {
  it('comes from stops and hard turns, not from skating straight or standing', () => {
    const vel = { x: 6, z: 0 };
    expect(scrape({ anim: 'push', vel }, vel)).toBe(0);
    expect(scrape({ anim: 'stop', vel: { x: 0.5, z: 0 } }, { x: 0.7, z: 0 })).toBe(0);
    const stop = scrape({ anim: 'stop', vel: { x: 5.73, z: 0 } }, vel);
    const turn = scrape({ anim: 'turnLeft', vel: { x: 5.99, z: 0.15 } }, vel);
    expect(stop).toBeGreaterThan(turn);
    expect(turn).toBeGreaterThan(0);
  });
});

describe('staged shots', () => {
  it('keeps the low cameras on the ice', () => {
    for (const at of [{ x: 27, z: 11 }, { x: -28, z: -13 }, { x: 0, z: 14 }, { x: 0, z: 0 }]) {
      for (let t = 0; t <= 5; t += 0.5) expect(isInsideRink(finalShot(at, t).eye, 0.5)).toBe(true);
    }
    for (let t = 0; t < 7; t += 0.5) expect(isInsideRink(replayShot(1, { x: 20, z: 0 }, t).eye, 0.5)).toBe(true);
    expect(isInsideRink(entranceShot(ENTRANCE).eye, 0.5)).toBe(true);
  });

  it('turns the lights up for the faceoff', () => {
    expect(houseLights(0)).toBeLessThan(0.5);
    expect(houseLights(ENTRANCE)).toBe(1);
  });

  it('is loudest for our goals and silent at theirs', () => {
    const goal = (team: 0 | 1) => {
      const m = newMatch();
      m.phase = 'goal';
      m.events.push({ id: 99, time: 0, period: 1, type: 'goal', team, pos: { x: 0, z: 0 } });
      return crowdLevel(m);
    };
    expect(goal(0)).toBe(1);
    expect(goal(1)).toBeLessThan(crowdLevel(newMatch()));
  });
});

it('cheers a missed penalty of the visitors instead of the last goal', () => {
  const m = newMatch();
  m.phase = 'goal';
  m.time = 30;
  m.events.push({ id: 1, time: 5, period: 1, type: 'goal', team: 1, pos: { x: 0, z: 0 } });
  expect(crowdLevel(m)).toBeGreaterThan(0.2);
});
