import { describe, expect, it } from 'vitest';
import { LEAGUE } from '../src/career/data';
import {
  advance, assign, commit, matchConfig, newCareer, nextFixture, placement, settle, sign, standings, startMatch, train, type Career,
} from '../src/career/career';
import { playedMatch } from './helpers';

const SHORT = 20;
const fresh = (mode: 'player' | 'manager' = 'player') => newCareer(mode, 11, { position: 'W', number: 19, handedness: 'L' });
const playNext = (c: Career) => commit(c, nextFixture(c)!.id, playedMatch(matchConfig(c, SHORT)));
const me = (c: Career) => c.squad.find((p) => p.id === 'h-christopher')!;

describe('season', () => {
  it('has a schedule where every club meets every other once', () => {
    const c = fresh();
    const pairs = c.fixtures.map((f) => [f.home, f.away].sort().join('-'));
    expect(new Set(pairs).size).toBe(10);
    for (const club of LEAGUE) expect(pairs.filter((p) => p.includes(club.id))).toHaveLength(4);
    for (const day of [1, 2, 3, 4]) {
      expect(c.fixtures.filter((f) => f.matchday === day && [f.home, f.away].includes('SCR'))).toHaveLength(1);
    }
  });

  it('runs four matchdays into a complete table', () => {
    let c = fresh();
    for (let i = 0; i < 4; i++) c = playNext(c);
    expect(c.matchday).toBe(5);
    const table = standings(c);
    expect(table.map((r) => r.played)).toEqual([4, 4, 4, 4, 4]);
    expect(table.reduce((sum, r) => sum + r.points, 0)).toBe(30); // every match hands out 3 points
    expect(table[0].points).toBeGreaterThanOrEqual(table[4].points);
  });

  it('counts a result only once', () => {
    const c = fresh('manager');
    const id = nextFixture(c)!.id;
    const match = playedMatch(matchConfig(c, SHORT));
    const once = commit(c, id, match);
    expect(commit(once, id, match)).toBe(once);
    expect(once.matchday).toBe(2);
    expect(c.matchday).toBe(1); // the input is left alone
  });

  it('refuses an unfinished match', () => {
    const c = fresh();
    const match = playedMatch(matchConfig(c, SHORT));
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

/** A league table made by hand: `order` from first to last. */
function finished(order: string[]): Career {
  const c = fresh();
  const fixtures = c.fixtures.map((f) => ({ ...f, score: (order.indexOf(f.home) < order.indexOf(f.away) ? [2, 0] : [0, 2]) as [number, number] }));
  return advance({ ...c, fixtures, matchday: 5 });
}
/** Books an SCR match with the given winner. */
function result(c: Career, win: boolean): Career {
  const m = playedMatch(matchConfig(c, SHORT));
  m.score = win ? [3, 1] : [1, 3];
  return commit(c, nextFixture(c)!.id, m);
}

describe('playoffs', () => {
  it('sends the first four into semi-finals and SCR on to the final or the match for third', () => {
    const c = finished(['STE', 'SCR', 'NOR', 'TAL', 'MOR']);
    expect(nextFixture(c)).toMatchObject({ stage: 'semi', home: 'SCR', away: 'NOR' });
    const final = result(c, true);
    expect(nextFixture(final)).toMatchObject({ stage: 'final', home: 'SCR' });
    expect(placement(result(final, true))).toEqual({ place: 1, relegated: false });
    expect(placement(result(final, false))).toEqual({ place: 2, relegated: false });
    const third = result(c, false);
    expect(nextFixture(third)!.stage).toBe('third');
    expect(placement(result(third, true))!.place).toBe(3);
  });

  it('gives the last club two matches as well: fourth place first, then for staying up', () => {
    const c = finished(['STE', 'NOR', 'TAL', 'MOR', 'SCR']);
    expect(nextFixture(c)).toMatchObject({ stage: 'qualifier', home: 'MOR', away: 'SCR' });
    expect(nextFixture(result(c, true))!.stage).toBe('third');
    const down = result(c, false);
    expect(nextFixture(down)).toMatchObject({ stage: 'relegation', home: 'SCR', away: 'WIN' });
    expect(placement(result(down, true))).toEqual({ place: 5, relegated: false });
    expect(placement(result(down, false))).toEqual({ place: 5, relegated: true });
  });

  it('always lasts six matches, plays every fixture and leaves the league table alone', () => {
    for (const mode of ['player', 'manager'] as const) {
      let c = fresh(mode);
      while (nextFixture(c)) c = playNext(c);
      expect(c.matchday).toBe(7);
      expect(c.reports).toHaveLength(6);
      expect(c.fixtures.every((f) => f.score)).toBe(true);
      expect(standings(c).every((r) => r.played === 4)).toBe(true);
      expect(placement(c)).not.toBeNull();
    }
  });
});

describe('player career', () => {
  it('turns the ledger into grades, trust, form and fatigue', () => {
    const c = fresh();
    const after = commit(c, nextFixture(c)!.id, playedMatch(matchConfig(c, 120))); // long enough to tire him
    expect(after.reports[0].grades).toBeDefined();
    expect(after.reports[0].feedback.length).toBeGreaterThan(0);
    expect(after.fatigue).toBeGreaterThan(c.fatigue);
    expect(after.reports[0].trust).toBe(after.trust - c.trust);
    // A single match can balance out to nothing; three different ones do not.
    const trust = [11, 12, 13].map((seed) => {
      const x = { ...c, seed };
      return commit(x, nextFixture(x)!.id, playedMatch(matchConfig(x, 60))).trust;
    });
    expect(trust.some((t) => t !== c.trust)).toBe(true);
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

  it('signs free agents only within the budget', () => {
    const c = fresh('manager');
    expect(sign({ ...c, budget: 100 }, 'f-1').problem).toMatch(/Budget/);
    const signed = sign(c, 'f-1');
    expect(signed.problem).toBeUndefined();
    expect(signed.career.budget).toBeLessThan(c.budget);
    expect(signed.career.squad.some((p) => p.id === 'f-1')).toBe(true);
    expect(sign(signed.career, 'f-1').problem).toMatch(/nicht verfügbar/);
    expect(sign(signed.career, 'f-2').problem).toMatch(/Budget/);
    const second = sign({ ...signed.career, budget: 40_000 }, 'f-2');
    expect(second.problem).toBeUndefined();
    expect(second.career.budget).toBe(10_000);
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
    expect(matchConfig({ ...fresh('manager'), matchday: 2 }, SHORT).tactics![1]).toBe('defensive'); // Talheim's own
  });
});
