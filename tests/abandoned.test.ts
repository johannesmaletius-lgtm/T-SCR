import { describe, expect, it } from 'vitest';
import { christopherOf, commit, matchConfig, newCareer, nextFixture, playedFinal, settle, startMatch, type Career } from '../src/career/career';
import { seasonAwards } from '../src/career/awards';
import { loadCareer, parseSave, serialize, storeCareer } from '../src/career/save';
import { decide, ending, reactions, review, sceneFor } from '../src/career/story';
import { dressingRoom, review as reviewScreen } from '../src/ui/storyScreens';
import { hub } from '../src/ui/careerScreens';
import { simulateMatch } from '../src/sim/simulate';
import { playedMatch } from './helpers';

const SHORT = 20;
const fresh = (mode: 'player' | 'manager' = 'player') => newCareer(mode, 11, { position: 'W', number: 19, handedness: 'L' });
const leave = (c: Career) => settle(startMatch(c), SHORT);
const play = (c: Career) => commit(c, nextFixture(c)!.id, playedMatch(matchConfig(c, SHORT)));
const season = (step: (c: Career) => Career, c = fresh()) => {
  while (nextFixture(c)) c = step(c);
  return c;
};
/** The final, with the given winner, played by hand or left to the CPU. */
function final(won: boolean, byHand: boolean): Career {
  let c = fresh();
  c = {
    ...c, matchday: 6,
    fixtures: [...c.fixtures.map((f) => ({ ...f, score: [1, 0] as [number, number] })), { id: 'p6-1', matchday: 6, stage: 'final', home: 'SCR', away: 'NOR' }],
  };
  const m = byHand ? playedMatch(matchConfig(c, SHORT)) : simulateMatch(matchConfig(c, SHORT));
  m.score = won ? [3, 1] : [1, 3];
  return commit(c, 'p6-1', m);
}

describe('a match Christopher left', () => {
  it('counts for the team and is marked, with nothing personal in it', () => {
    const c = leave(fresh());
    const [r] = c.reports;
    expect(c.matchday).toBe(2);
    expect(c.playing).toBeNull();
    expect(c.fixtures.find((f) => f.id === r.fixtureId)!.score).toBeDefined();
    expect(r.auto).toBe(true);
    for (const key of ['stats', 'grades', 'tasks', 'duel', 'trust', 'overall', 'points', 'pay'] as const) expect(r[key], key).toBeUndefined();
  });

  it('leaves trust, form, energy and skills as they were', () => {
    const before = startMatch({ ...fresh(), trust: 61, form: 33, fatigue: 47 });
    const after = settle(before, SHORT);
    expect([after.trust, after.form, after.fatigue]).toEqual([61, 33, 47]);
    expect(christopherOf(after)).toEqual(christopherOf(before));
  });

  it('is settled once and never blocks the season', () => {
    const started = startMatch(fresh());
    const done = settle(started, SHORT);
    expect(commit(done, started.playing!, simulateMatch(matchConfig(started, SHORT)))).toBe(done);
    const c = season(leave);
    expect(c.reports).toHaveLength(6);
    expect(ending(c)).not.toBeNull();
  });

  it('earns nothing over a whole season of leaving (issue #2)', () => {
    let c = fresh();
    while (nextFixture(c)) c = leave(decide(c, sceneFor(c)!.options[0].id)!.career);
    expect(review(c)).toEqual({ goals: 0, assists: 0, passing: 0, takeaways: 0, penalties: 0, tasks: [0, 0], duels: [0, 0], best: null, played: 0 });
    expect(playedFinal(c)).toBe(false);
  });

  it('keeps what was really played beside it', () => {
    const one = play(fresh());
    const two = leave(one);
    expect(two.reports[0]).toEqual(one.reports[0]);
    expect(two.reports[0].auto).toBeUndefined();
    expect(review(two)).toMatchObject({ played: 1, tasks: [expect.any(Number), 3], duels: [expect.any(Number), 1], goals: one.reports[0].stats!.goals });
  });

  it('is said out loud in the dressing room, the hub and the review', () => {
    const c = leave(fresh());
    expect(dressingRoom(c)).toContain('Automatisch gewertet');
    expect(dressingRoom(c)).not.toMatch(/class="duel"|Vertrauen/);
    expect(JSON.stringify(reactions(c, c.reports[0], 1))).not.toMatch(/Aufgaben|drei Dinge/);
    expect(hub(c, '', 0)).toContain('automatisch gewertet');
    const end = season(leave);
    const html = reviewScreen(end, review(end), 0);
    expect(html.match(/automatisch gewertet/g)!.length).toBeGreaterThanOrEqual(6);
    expect(html).not.toMatch(/undefined|NaN|0\/0/);
  });
});

describe('the cup', () => {
  it('pays Christopher only for a final he played', () => {
    expect(ending(final(true, true))!.id).toBe('champion');
    expect(playedFinal(final(true, true))).toBe(true);
    expect(ending(final(true, false))!.id).toBe('champion'); // the club has won it all the same
    expect(playedFinal(final(true, false))).toBe(false);
    expect(seasonAwards(0, playedFinal(final(true, true)))).toEqual(['champion']);
  });

  it('comes with other words from Carsten when Christopher was not on the ice', () => {
    const says = (c: Career) => ending({ ...c, trust: 90 })!.lines[0].says;
    expect(says(final(true, true))).toContain('zugeschaut');
    expect(says(final(true, false))).not.toContain('zugeschaut');
  });

  it('is not paid from an old save whose final was settled by the CPU', () => {
    // Before this release a settled match kept the CPU's statistics; only a played one had an Overall.
    const c = final(true, true);
    const { overall, points, pay, ...old } = c.reports[0];
    expect(playedFinal({ ...c, reports: [old] })).toBe(false);
  });
});

describe('saves', () => {
  it('keep the mark, and older ones without it load unchanged', () => {
    const c = leave(play(fresh()));
    expect(parseSave(serialize(c)).career).toEqual(c);
    const old = play(play(fresh()));
    const { overall, points, pay, ...settled } = old.reports[1];
    const before = { ...old, reports: [old.reports[0], settled] };
    const data = new Map<string, string>();
    const store = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
    storeCareer(store, before);
    expect(loadCareer(store, 'player').career).toEqual(before);
    expect(leave(loadCareer(store, 'player').career!).matchday).toBe(4);
  });

  it('refuse a mark that is not one', () => {
    const c = leave(fresh());
    expect(parseSave(JSON.stringify({ ...c, reports: [{ ...c.reports[0], auto: '<b>' }] })).career).toBeNull();
  });
});

it('leaves the simulated manager season as it was', () => {
  const c = settle(fresh('manager'), SHORT);
  expect(c.reports[0].auto).toBeUndefined();
  expect(c.budget).not.toBe(fresh('manager').budget);
  expect(c.trust).not.toBe(50);
  expect(season((x) => settle(x, SHORT), c).reports).toHaveLength(6);
});
