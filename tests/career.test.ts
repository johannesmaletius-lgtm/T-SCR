import { describe, expect, it } from 'vitest';
import { CLUBS } from '../src/career/data';
import {
  assign, commit, matchConfig, newCareer, nextFixture, settle, sign, standings, startMatch, train, type Career,
} from '../src/career/career';
import { simulateMatch } from '../src/sim/simulate';

const SHORT = 20;
const fresh = (mode: 'player' | 'manager' = 'player') => newCareer(mode, 11, { position: 'W', number: 19, handedness: 'L' });
const playNext = (c: Career) => commit(c, nextFixture(c)!.id, simulateMatch(matchConfig(c, SHORT)));
const me = (c: Career) => c.squad.find((p) => p.id === 'h-christopher')!;

describe('season', () => {
  it('has a schedule where every club meets every other once', () => {
    const c = fresh();
    const pairs = c.fixtures.map((f) => [f.home, f.away].sort().join('-'));
    expect(new Set(pairs).size).toBe(10);
    for (const club of CLUBS) expect(pairs.filter((p) => p.includes(club.id))).toHaveLength(4);
    for (const day of [1, 2, 3, 4]) {
      expect(c.fixtures.filter((f) => f.matchday === day && [f.home, f.away].includes('SCR'))).toHaveLength(1);
    }
  });

  it('runs four matchdays into a complete table and then stops', () => {
    let c = fresh();
    for (let i = 0; i < 4; i++) c = playNext(c);
    expect(c.matchday).toBe(5);
    expect(nextFixture(c)).toBeNull();
    const table = standings(c);
    expect(table.map((r) => r.played)).toEqual([4, 4, 4, 4, 4]);
    expect(table.reduce((sum, r) => sum + r.points, 0)).toBe(30); // every match hands out 3 points
    expect(table[0].points).toBeGreaterThanOrEqual(table[4].points);
  });

  it('counts a result only once', () => {
    const c = fresh('manager');
    const id = nextFixture(c)!.id;
    const match = simulateMatch(matchConfig(c, SHORT));
    const once = commit(c, id, match);
    expect(commit(once, id, match)).toBe(once);
    expect(once.matchday).toBe(2);
    expect(c.matchday).toBe(1); // the input is left alone
  });

  it('refuses an unfinished match', () => {
    const c = fresh();
    const match = simulateMatch(matchConfig(c, SHORT));
    match.phase = 'play';
    expect(commit(c, nextFixture(c)!.id, match)).toBe(c);
  });

  it('gives an abandoned match the same result every time it is settled', () => {
    const c = startMatch(fresh());
    const first = settle(c, SHORT);
    const second = settle(c, SHORT);
    expect(first.reports[0]).toEqual(second.reports[0]);
    expect(first.playing).toBeNull();
    expect(first.matchday).toBe(2);
  });
});

describe('player career', () => {
  it('turns the ledger into grades, trust, form and fatigue', () => {
    const c = fresh();
    const after = playNext(c);
    expect(after.reports[0].grades).toBeDefined();
    expect(after.reports[0].feedback.length).toBeGreaterThan(0);
    expect(after.fatigue).toBeGreaterThan(c.fatigue);
    expect(after.trust).not.toBe(c.trust);
  });

  it('puts an untrusted rookie on the second line, still playable', () => {
    let c = fresh();
    expect(c.lineup.indexOf('h-christopher')).toBeLessThan(3);
    c = playNext({ ...c, trust: 0 });
    expect(c.lineup.indexOf('h-christopher')).toBeGreaterThanOrEqual(3);
    const squads = matchConfig(c, SHORT).squads!;
    expect(squads[0].lines[1].some((p) => p.id === 'h-christopher')).toBe(true);
  });

  it('trains once a week: skill costs freshness, recovery gives it back', () => {
    const c = fresh();
    const skated = train(c, 'skating');
    expect(me(skated).skills.skating).toBeGreaterThan(me(c).skills.skating);
    expect(skated.fatigue).toBeGreaterThan(c.fatigue);
    expect(train(skated, 'shooting')).toBe(skated);
    const rested = train({ ...c, fatigue: 60 }, 'recovery');
    expect(rested.fatigue).toBeLessThan(60);
  });

  it('plays worse when exhausted', () => {
    const c = fresh();
    const legs = (x: Career) =>
      matchConfig(x, SHORT).squads![0].lines.flat().find((p) => p.id === 'h-christopher')!.skills.skating;
    expect(legs({ ...c, fatigue: 90 })).toBeLessThan(legs(c));
  });
});

describe('manager career', () => {
  it('pays wages and takes income once per matchday, even into the red', () => {
    const c = { ...fresh('manager'), budget: 0 };
    let after = playNext(c);
    expect(after.budget).not.toBe(0);
    after = playNext({ ...after, budget: -50_000 });
    expect(nextFixture(after)).not.toBeNull();
    expect(matchConfig(after, SHORT).squads![0].lines.flat()).toHaveLength(6);
  });

  it('signs one free agent within the budget', () => {
    const c = fresh('manager');
    expect(sign({ ...c, budget: 100 }, 'f-1').problem).toMatch(/Budget/);
    const signed = sign(c, 'f-1');
    expect(signed.problem).toBeUndefined();
    expect(signed.career.budget).toBeLessThan(c.budget);
    expect(signed.career.squad.some((p) => p.id === 'f-1')).toBe(true);
    expect(sign(signed.career, 'f-2').problem).toMatch(/Verpflichtung/);
  });

  it('keeps the lineup valid while players are moved', () => {
    const c = sign(fresh('manager'), 'f-1').career;
    const benched = c.lineup[0];
    const moved = assign(c, 0, 'f-1');
    expect(moved.lineup[0]).toBe('f-1');
    expect(moved.lineup).not.toContain(benched);
    const swapped = assign(moved, 1, 'f-1');
    expect(swapped.lineup[1]).toBe('f-1');
    expect(new Set(swapped.lineup).size).toBe(6);
    expect(assign(c, 0, c.goalie)).toBe(c); // a goalie cannot take a skater's slot
  });

  it('uses the chosen tactic in the match', () => {
    expect(matchConfig({ ...fresh('manager'), tactic: 'defensive' }, SHORT).tactics).toEqual(['defensive', 'balanced']);
  });
});
