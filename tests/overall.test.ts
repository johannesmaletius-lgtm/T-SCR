import { describe, expect, it } from 'vitest';
import { christopherOf, commit, matchConfig, newCareer, nextFixture, settle } from '../src/career/career';
import { breakdown, develop, matchPay, overallOf, pointsLog, totalPoints, verdict } from '../src/career/overall';
import { parseSave, serialize } from '../src/career/save';
import { simulateMatch } from '../src/sim/simulate';
import { PLAYER_ID } from '../src/sim/state';
import type { MatchEvent } from '../src/sim/types';

const event = (over: Partial<MatchEvent>): MatchEvent => ({ id: 1, time: 0, period: 1, type: 'goal', team: 0, pos: { x: 0, z: 0 }, ...over });
const labels = (...events: Partial<MatchEvent>[]) => pointsLog(events.map(event)).map((e) => e.label);
const skills = { skating: 58, shooting: 58, passing: 58, defence: 58 };
const fresh = () => newCareer('player', 11, { position: 'W', number: 19, handedness: 'L' });
/** A match by the CPU that counts as played by hand. */
const played = (c = fresh()) => {
  const match = simulateMatch(matchConfig(c, 60));
  match.config.autoplay = false;
  return match;
};

describe('points', () => {
  it('come from what Christopher did, once per event', () => {
    expect(labels({ actor: PLAYER_ID, onIce: [PLAYER_ID] })).toEqual(['Tor']);
    expect(labels({ actor: 'h-2', assists: [PLAYER_ID], onIce: [PLAYER_ID] })).toEqual(['Vorlage']);
    expect(labels({ actor: 'h-2', assists: [], onIce: [PLAYER_ID] })).toEqual(['Tor deiner Reihe']);
    expect(labels({ team: 1, actor: 'a-1', onIce: [PLAYER_ID] })).toEqual(['Gegentor']);
    expect(labels({ actor: 'h-2', assists: [], onIce: [] })).toEqual([]);
    expect(labels({ type: 'check', actor: PLAYER_ID, onCarrier: false })).toEqual(['Check ohne Scheibe']);
  });

  it('count the shift only when he skated to the bench', () => {
    expect(labels({ type: 'shiftEnd', actor: PLAYER_ID, seconds: 40 })).toEqual(['Kurzer Wechsel']);
    expect(labels({ type: 'shiftEnd', actor: PLAYER_ID, seconds: 70 })).toEqual(['Zu langer Wechsel']);
    expect(labels({ type: 'shiftEnd', actor: PLAYER_ID })).toEqual([]);
  });

  it('take off for a penalty and give nothing for the way to the box', () => {
    expect(labels({ type: 'penalty', actor: PLAYER_ID, time: 9 }, { type: 'shiftEnd', actor: PLAYER_ID, seconds: 9, time: 9 })).toEqual(['Strafe']);
  });

  it('include the win at the end', () => {
    expect(labels({ actor: 'h-2', onIce: [] }, { type: 'matchEnd' })).toEqual(['Sieg']);
    expect(labels({ team: 1, actor: 'a-2', onIce: [] }, { type: 'matchEnd' })).toEqual([]);
  });

  it('never change once given, so the display only moves forward through the ledger', () => {
    const { events } = played();
    const whole = pointsLog(events);
    for (let i = 0; i < events.length; i += 25) {
      const part = pointsLog(events.slice(0, i));
      expect(whole.slice(0, part.length)).toEqual(part);
    }
  });
});

describe('overall', () => {
  it('rises by one for every fifty points and falls with mistakes', () => {
    const goal = pointsLog([event({ actor: PLAYER_ID })]);
    expect(overallOf(develop(skills, goal)) - 58).toBeCloseTo(totalPoints(goal) / 50);
    const lost = pointsLog([event({ type: 'takeaway', team: 1, actor: 'a-1', target: PLAYER_ID })]);
    expect(overallOf(develop(skills, lost))).toBeLessThan(58);
  });

  it('stops at 99', () => {
    const goals = pointsLog(Array(200).fill(event({ actor: PLAYER_ID })));
    expect(develop(skills, goals).shooting).toBe(99);
  });

  it('is booked after a match exactly as it was shown during it', () => {
    const c = fresh();
    const match = played(c);
    const after = commit(c, nextFixture(c)!.id, match);
    const shown = overallOf(develop(christopherOf(c).skills, pointsLog(match.events)));
    expect(after.reports[0].overall).toEqual([58, shown]);
    expect(overallOf(christopherOf(after).skills)).toBe(shown);
    expect(after.reports[0].pay).toBeGreaterThan(0);
    expect(parseSave(serialize(after)).career).toEqual(after);
  });

  it('gives nothing for a match he left', () => {
    const c = fresh();
    const after = settle(c, 20);
    expect(after.reports[0].overall).toBeUndefined();
    expect(after.reports[0].pay).toBeUndefined();
    expect(christopherOf(after).skills).toEqual(christopherOf(c).skills);
  });
});

it('adds up the breakdown to the total', () => {
  const log = pointsLog(played().events);
  expect(breakdown(log).reduce((sum, r) => sum + r.points, 0)).toBe(totalPoints(log));
});

it('pays more for a better Overall, more points and a win', () => {
  const base = matchPay(60, 50, false);
  expect(matchPay(70, 50, false)).toBeGreaterThan(base);
  expect(matchPay(60, 80, false)).toBeGreaterThan(base);
  expect(matchPay(60, 50, true)).toBeGreaterThan(base);
  expect(matchPay(60, -50, false)).toBe(matchPay(60, 0, false));
});

it('has a word for every Overall', () => {
  expect(verdict(58)).toBe('Talent');
  expect(verdict(99)).toBe('Legende');
});
