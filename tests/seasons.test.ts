import { describe, expect, it } from 'vitest';
import {
  advance, christopherOf, commit, leagueDays, leagueOf, matchConfig, newCareer, nextFixture, placement, seasonDays, schedule, settle, startMatch, train, type Career, type Report,
} from '../src/career/career';
import { chapterFor, chosenOn, coachName, seasonOver, toldScenes } from '../src/career/chapters';
import { CLUBS, club, type ClubId, type Tier } from '../src/career/data';
import { develop, overallOf } from '../src/career/overall';
import { newProfile, parseProfile, payOnce, payStep, rememberCareer } from '../src/career/profile';
import { parseSave, serialize } from '../src/career/save';
import { aims, careerAwards, goalMoney, moves, nextSeason, nextTiers, offersOf, recordOf, totals } from '../src/career/seasons';
import { decide, ending, knockRisk, lineOf, needsFor, reactions, rivalOf, sceneFor, shiftsFor, tasksFor } from '../src/career/story';
import { PLAYER_ID } from '../src/sim/state';
import { playedMatch } from './helpers';

const SHORT = 20;
const fresh = (seed = 11, position: 'C' | 'W' | 'D' = 'W') => newCareer('player', seed, { position, number: 19, handedness: 'L' });
const reload = (c: Career) => {
  const loaded = parseSave(serialize(c));
  expect(loaded.problem).toBeUndefined();
  expect(loaded.career).toEqual(c);
  return loaded.career!;
};
const statsOf = (goals: number) => ({ goals, assists: 1, shots: 5, shotsOnGoal: 4, hitsWithoutPuck: 0, passes: 20, passesCompleted: 15, takeaways: 5, turnovers: 1, checks: 1, penalties: 0, shifts: 5, iceTime: 200, longShifts: 0, longestShift: 40, plusMinus: 0 });

type Way = 'champion' | 'second' | 'third' | 'fourth' | 'saved' | 'down';
/** Fills in a whole season without playing it. `auto` leaves every match to the CPU. */
function finish(c: Career, way: Way, { auto = false, trust = c.trust, goals = 1 } = {}): Career {
  const own = c.club;
  const others = leagueOf(c).filter((id) => id !== own);
  const order = way === 'saved' || way === 'down' ? [...others, own] : [own, ...others];
  let next: Career = { ...c, trust, playing: null };
  const wins = { champion: [true, true], second: [true, false], third: [false, true], fourth: [false, false], saved: [false, true], down: [false, false] }[way];
  for (let day = c.matchday; day <= seasonDays(c); day++) {
    const mine = nextFixture(next)!;
    const playoff = day - leagueDays(c) - 1;
    const fixtures = next.fixtures.map((f) => {
      if (f.matchday !== day) return f;
      const home = f === mine && playoff >= 0 ? (f.home === own) === wins[playoff] : order.indexOf(f.home) < order.indexOf(f.away);
      return { ...f, score: (home ? [3, 1] : [1, 3]) as [number, number], overtime: false };
    });
    const score = fixtures.find((f) => f.id === mine.id)!.score!;
    const [us, them] = mine.home === own ? score : [score[1], score[0]];
    const report: Report = auto ? { fixtureId: mine.id, us, them, overtime: false, auto, feedback: [] }
      : { fixtureId: mine.id, us, them, overtime: false, feedback: [], stats: statsOf(goals), tasks: [{ id: 'win', done: true }, { id: 'clean', done: true }], duel: [7, 6], overall: [60, 61], pay: 100, points: 5, trust: 1 };
    next = advance({ ...next, fixtures, matchday: day + 1, reports: [...next.reports, report] });
  }
  return next;
}
const withTier = (c: Career, id: ClubId, tier: Tier): Career => {
  // Swaps the club with the first one of the wanted league.
  const other = CLUBS.find((x) => c.tiers[x.id] === tier)!.id;
  return c.tiers[id] === tier ? c : { ...c, tiers: { ...c.tiers, [other]: c.tiers[id], [id]: tier } };
};
/** A second season in the given league. */
const second = (tier: Tier, long = false, seed = 11): Career => {
  const over = withTier(finish(fresh(seed), 'third'), 'SCR', 2);
  const c = nextSeason(over, 'SCR', long);
  if (tier === 2) return c;
  const moved = withTier(c, 'SCR', tier);
  const [first, ...rest] = [moved.club, ...leagueOf(moved).filter((x) => x !== moved.club)];
  return { ...moved, fixtures: c.fixtures.map((f) => {
    const old = [c.club, ...c.fixtures.filter((x) => x.home === c.club || x.away === c.club).map((x) => (x.home === c.club ? x.away : x.home))];
    const to = (id: ClubId) => [first, ...rest][old.indexOf(id)];
    return { ...f, home: to(f.home), away: to(f.away) };
  }) };
};
const fiveEach = (t: Career['tiers']) => [1, 2, 3].every((x) => Object.values(t).filter((v) => v === x).length === 5);

describe('clubs and leagues', () => {
  it('have five clubs each, seven own names per club and nobody twice', () => {
    expect(fiveEach(fresh().tiers)).toBe(true);
    const names = CLUBS.flatMap((x) => x.players);
    expect(names).toHaveLength(15 * 7);
    expect(new Set(names).size).toBe(names.length);
    expect(new Set(CLUBS.map((x) => x.coach)).size).toBe(15);
    expect(new Set(CLUBS.map((x) => x.kit.jersey)).size).toBe(15);
  });
});

describe('going up and down', () => {
  it('sends the champion up and swaps with a club from there', () => {
    const c = finish(fresh(), 'champion');
    const tiers = nextTiers(c);
    expect(tiers.SCR).toBe(1);
    expect(fiveEach(tiers)).toBe(true);
    expect(recordOf(c)).toMatchObject({ move: 'up', place: 1, champion: 'SCR' });
  });

  it('keeps everybody else in the league', () => {
    for (const way of ['second', 'third', 'fourth', 'saved'] as const) {
      const c = finish(fresh(), way);
      expect(nextTiers(c).SCR).toBe(2);
      expect(recordOf(c).move).toBe('stay');
    }
  });

  it('sends the loser of the relegation down and the winner of it up', () => {
    const c = finish(fresh(), 'down');
    expect(placement(c)).toEqual({ place: 5, relegated: true });
    expect(nextTiers(c)).toMatchObject({ SCR: 3, WIN: 2 });
    expect(finish(fresh(), 'saved').tiers.WIN).toBe(3);
    expect(nextTiers(finish(fresh(), 'saved')).WIN).toBe(3);
  });

  it('knows nothing above the first league and nothing below the last', () => {
    const top = finish(second(1), 'champion');
    expect(nextTiers(top).SCR).toBe(1);
    expect(fiveEach(nextTiers(top))).toBe(true);
    expect(careerAwards(top)).toEqual(expect.arrayContaining(['champion', 'summit']));
    const bottom = finish(second(3), 'down');
    expect(bottom.fixtures.some((f) => f.stage === 'relegation')).toBe(false);
    expect(bottom.fixtures.find((f) => f.stage === 'friendly')).toBeDefined();
    expect(placement(bottom)).toEqual({ place: 5, relegated: false });
    expect(nextTiers(bottom).SCR).toBe(3);
  });

  it('shows the same summer whenever it is opened', () => {
    const c = finish(fresh(5), 'second');
    expect(moves(reload(c))).toEqual(moves(c));
    expect(offersOf(reload(c))).toEqual(offersOf(c));
  });
});

describe('offers', () => {
  it('always include the own club, never the same club twice, never more than four', () => {
    for (let seed = 1; seed <= 12; seed++) for (const way of ['champion', 'fourth', 'down'] as const) for (const trust of [0, 50, 100]) {
      const c = finish(fresh(seed), way, { trust });
      const offers = offersOf(c);
      expect(offers[0]).toMatchObject({ kind: 'own', club: 'SCR' });
      expect(offers.length).toBeGreaterThan(1);
      expect(offers.length).toBeLessThanOrEqual(4);
      expect(new Set(offers.map((o) => o.club)).size).toBe(offers.length);
      for (const o of offers) expect(o.tier).toBe(nextTiers(c)[o.club]);
    }
  });

  it('follow the talk at the end of the first season', () => {
    const at = (trust: number) => offersOf(finish(fresh(), 'third', { trust }));
    expect(at(90)[0].contract).toMatchObject({ role: 'starter', years: 2 });
    expect(at(55)[0].contract).toMatchObject({ role: 'rotation', years: 1 });
    expect(at(10)[0].contract.role).toBe('challenger');
    expect(at(10)[1]).toMatchObject({ kind: 'loan', club: 'MOR', contract: { role: 'starter', loan: true } });
  });

  it('ask from a higher league only for somebody who is good enough', () => {
    const c = finish(fresh(), 'third');
    expect(offersOf(c).some((o) => o.tier < 2)).toBe(false);
    const strong = { ...c, squad: c.squad.map((p) => (p.id === PLAYER_ID ? { ...p, skills: { skating: 80, shooting: 80, passing: 80, defence: 80 } } : p)) };
    expect(offersOf(strong).find((o) => o.kind === 'up')).toMatchObject({ tier: 1, contract: { role: 'challenger' } });
    const heard = offersOf({ ...strong, memory: ['berater@1'] }).find((o) => o.kind === 'up')!;
    expect(heard.contract).toMatchObject({ role: 'rotation', years: 2 });
  });

  it('are gone while the season runs and for the manager', () => {
    expect(offersOf(fresh())).toEqual([]);
    const c = fresh();
    expect(nextSeason(c, 'SCR', false)).toBe(c);
    expect(offersOf(newCareer('manager', 1, c.choice))).toEqual([]);
  });

  it('are signed once: anything else changes nothing', () => {
    const over = finish(fresh(), 'third');
    expect(nextSeason(over, 'ADL', false)).toBe(over);
    const next = nextSeason(over, 'SCR', false);
    expect(next.season).toBe(2);
    expect(next.history).toHaveLength(1);
    expect(nextSeason(next, 'SCR', false)).toBe(next); // a second click
  });

  it('run on for as long as the contract does', () => {
    let c = nextSeason(finish(fresh(), 'third', { trust: 90 }), 'SCR', false);
    expect(c.contract.years).toBe(2);
    c = finish(c, 'third', { trust: 20 });
    expect(offersOf(c)[0].contract).toMatchObject({ role: 'starter', years: 1 });
    expect(offersOf({ ...c, trust: 20, contract: { ...c.contract, years: 1 } })[0].contract.role).toBe('challenger');
  });
});

describe('a new season', () => {
  it('keeps what is his and starts the rest again', () => {
    const over = finish(fresh(), 'second', { trust: 80 });
    const c = reload(nextSeason(over, 'SCR', false));
    expect(christopherOf(c).skills).toEqual(christopherOf(over).skills);
    expect(c).toMatchObject({ season: 2, matchday: 1, trust: 65, reports: [], decisions: {}, playing: null, club: 'SCR' });
    expect(c.goals).toHaveLength(3);
    expect(c.history[0]).toMatchObject({ season: 1, goals: 6, assists: 6, played: 6, place: 2, club: 'SCR' });
    expect(coachName(c)).not.toBe('Carsten');
    expect(c.fixtures.map((f) => f.id)).not.toContain('m1');
  });

  it('opens at another club with its players, its coach and the promised place', () => {
    const over = finish(fresh(), 'third', { trust: 10 });
    const c = reload(nextSeason(over, 'MOR', false));
    expect(c.club).toBe('MOR');
    expect(coachName(c)).toBe(club('MOR').coach);
    expect(rivalOf(c).name).toBe(club('MOR').players[1]);
    expect(lineOf(c)).toBe(1);
    expect(nextFixture(c)).toMatchObject({ home: 'MOR' });
    const { squads } = matchConfig(c, SHORT);
    expect(squads![0].lines.flat().map((p) => p.id)).toContain(PLAYER_ID);
    expect(new Set([...squads![0].lines.flat(), squads![0].goalie].map((p) => p.number)).size).toBe(7);
    // Garmisch keeps the hook free.
    expect(offersOf(finish(c, 'third')).find((o) => o.kind === 'home')).toMatchObject({ club: 'SCR' });
  });

  it('meets every opponent twice in a long season', () => {
    const c = nextSeason(finish(fresh(), 'third'), 'SCR', true);
    expect(seasonDays(c)).toBe(10);
    const pairs = c.fixtures.map((f) => `${f.home}-${f.away}`);
    expect(new Set(pairs).size).toBe(20);
    for (let day = 1; day <= 8; day++) expect(c.fixtures.filter((f) => f.matchday === day && [f.home, f.away].includes('SCR'))).toHaveLength(1);
    const over = finish(c, 'champion');
    expect(over.reports).toHaveLength(10);
    expect(placement(over)!.place).toBe(1);
    reload(over);
  });

  it('makes a stronger league stronger, for both sides', () => {
    const level = (c: Career) => overallOf(c.squad.find((p) => p.position === 'G')!.skills);
    const up = nextSeason(finish(fresh(), 'champion'), 'SCR', false);
    expect(level(up) - level(fresh())).toBe(5);
    const foe = matchConfig(up, SHORT).squads![1].lines[0][0].skills;
    expect(overallOf(foe)).toBeGreaterThan(64);
  });

  it('lets him grow for years instead of two seasons', () => {
    const base = { skating: 80, shooting: 80, passing: 80, defence: 80 };
    const log = [{ label: 'Tor', points: 60, skill: 'shooting' as const }];
    expect(develop(base, log).shooting - 80).toBeCloseTo(4.8);
    const later = develop(base, log, true).shooting - 80;
    expect(later).toBeGreaterThan(0.8);
    expect(later).toBeLessThan(1.5);
  });

  it('goes on after ten bad seasons and after ten good ones', () => {
    for (const way of ['down', 'champion'] as const) {
      let c = fresh(3);
      for (let i = 0; i < 10; i++) {
        c = finish(c, way, { trust: way === 'down' ? 0 : 100 });
        const offers = offersOf(c);
        c = reload(nextSeason(c, offers[i % offers.length].club, i % 2 === 0));
        expect(fiveEach(c.tiers)).toBe(true);
      }
      expect(c.season).toBe(11);
      expect(totals(c.history)).toMatchObject({ seasons: 10, titles: way === 'champion' ? 10 : 0 });
    }
  });
});

describe('goals of a season', () => {
  it('pay only for a season he mostly played himself', () => {
    const start = second(2);
    const played = finish(start, 'second', { goals: 3 });
    expect(aims(played).filter((a) => a.done).length).toBeGreaterThan(0);
    expect(goalMoney(played)).toBeGreaterThan(0);
    expect(goalMoney(finish(start, 'champion', { auto: true }))).toBe(0);
    expect(goalMoney(start)).toBe(0);
    expect(goalMoney(finish(fresh(), 'champion'))).toBe(0); // the first season has none
  });

  it('are paid once, like every match, even with an older save file', () => {
    const c = finish(second(2), 'second', { goals: 3 });
    const once = payOnce(newProfile(), c.seed, payStep(2, 'goals'), goalMoney(c), 0);
    expect(once.money).toBe(goalMoney(c));
    expect(payOnce(once, c.seed, payStep(2, 'goals'), 500, 0)).toBe(once);
    expect(payOnce(once, c.seed, payStep(2, 3), 500, 0)).toBe(once); // a match from before
    expect(payOnce(once, c.seed, payStep(3, 1), 500, 0).money).toBe(once.money + 500);
    expect(payOnce(once, c.seed + 1, payStep(1, 1), 500, 0).money).toBe(once.money + 500); // another career
    expect(parseProfile(JSON.stringify(once))).toEqual(once);
  });

  it('give nothing personal for matches he left, and no award either', () => {
    let c = fresh();
    for (let i = 0; i < 3; i++) {
      c = finish(c, 'champion', { auto: true });
      expect(careerAwards(c)).toEqual([]);
      expect(recordOf(c)).toMatchObject({ played: 0, goals: 0, assists: 0, tasks: [0, 0], duels: [0, 0] });
      c = nextSeason(c, 'SCR', false);
    }
    let own = fresh();
    for (let i = 0; i < 2; i++) own = nextSeason(finish(own, 'third'), 'SCR', false);
    expect(careerAwards(own)).toEqual([]);
    expect(careerAwards(finish(own, 'third'))).toEqual(['veteran']);
  });
});

describe('scenes after the first season', () => {
  it('fit every situation, never repeat within a season and carry no markup', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 16; seed++) {
      let c = fresh(seed, (['C', 'W', 'D'] as const)[seed % 3]);
      for (let year = 0; year < 4; year++) {
        const last = finish(c, (['champion', 'down', 'third', 'fourth', 'saved'] as const)[(seed + year) % 5], { trust: (seed * 17 + year * 31) % 101 });
        const offers = offersOf(last);
        c = nextSeason(last, offers[(seed + year) % offers.length].club, true);
        let run = c;
        while (!seasonOver(run)) {
          run = { ...run, fatigue: (seed * 13 + run.matchday * 23) % 100, sore: run.matchday === 4 ? 1 : 0, trust: (seed * 7 + run.matchday * 19) % 100 };
          const s = sceneFor(run)!;
          const made = decide(run, s.options[(seed + run.matchday) % 2].id)!;
          const text = JSON.stringify([s, made.after, made.changes, reactions({ ...run }, { fixtureId: 'x', us: 2, them: 1, overtime: false, feedback: [], tasks: [{ id: 'win', done: true }] }, run.matchday)]);
          expect(text).not.toMatch(/undefined|NaN|\[object|<|function/);
          expect(s.lines.length).toBeGreaterThan(0);
          expect(sceneFor(made.career)).toBeNull();
          expect(tasksFor(reload(made.career)).length).toBeGreaterThan(1);
          seen.add(chapterFor(run).id);
          // One matchday further, without playing it.
          const day = run.matchday;
          const done = finish({ ...made.career }, seed % 2 ? 'third' : 'saved');
          const upTo = done.fixtures.map((f) => (f.matchday <= day ? f : { ...f, score: undefined })).filter((f) => f.matchday <= Math.max(day, leagueDays(c)));
          run = advance({ ...made.career, fixtures: upTo, matchday: day + 1, reports: done.reports.slice(0, day) });
        }
        const told = toldScenes(run);
        expect(told).toHaveLength(10);
        expect(new Set(told).size).toBe(10);
        expect(recordOf(run).moments.every((m) => m.length < 200 && !/[<>&"]/.test(m))).toBe(true);
        expect(ending(run)!.lines).toHaveLength(2);
        c = reload(run);
      }
    }
    expect(seen.size).toBeGreaterThan(24);
  });

  it('stay the same after a reload and remember what was decided', () => {
    const c = second(2, true);
    const { id } = chapterFor(c);
    expect(chapterFor(reload(c)).id).toBe(id);
    const { career } = decide(c, chapterFor(c).options[1].id)!;
    expect(chosenOn(reload(career))!.chapter.id).toBe(id);
    expect(decide(career, chapterFor(c).options[0].id)).toBeNull();
  });

  it('say how risky more ice is, keep that number and pay for it with a knock', () => {
    const c: Career = { ...second(2), matchday: 2, trained: true, decisions: { day1: 'weiter.calm', day2: 'doppel.more.100' } };
    expect(knockRisk(c)).toBe(100);
    expect(knockRisk({ ...c, fatigue: 90 })).toBe(100); // as shown when he decided
    expect(shiftsFor(c)[lineOf(c) - 1]).toBeGreaterThan(shiftsFor({ ...c, decisions: {} })[lineOf(c) - 1]);
    const id = nextFixture(c)!.id;
    const after = commit(c, id, playedMatch(matchConfig(c, SHORT)));
    expect(after.sore).toBe(2);
    const legs = (x: Career) => matchConfig(x, SHORT).squads![0].lines.flat().find((p) => p.id === PLAYER_ID)!.skills.skating;
    expect(legs({ ...after, sore: 0 }) - legs(after)).toBe(7);
    expect(train(after, 'recovery').sore).toBe(1);
    expect(settle(c, SHORT).sore).toBe(0); // the CPU played it, he did not get hurt
  });

  it('let a decision come back a season later', () => {
    const c = { ...second(2, true), memory: ['junior@1'], matchday: 2, decisions: { day1: 'weiter.calm' } };
    expect(chapterFor({ ...c, trust: 60 }).id).toBe('junior2');
    expect(chapterFor({ ...c, trust: 60, memory: ['junior@2'] }).id).not.toBe('junior2');
    expect(nextSeason(finish({ ...c, memory: ['kapitaen@2', 'berater@2'] }, 'third'), 'SCR', false).memory).toEqual(['kapitaen@2']);
  });

  it('give him a way into the first line, whatever the trust', () => {
    const c = { ...second(2, true), trust: 10, matchday: 2, decisions: { day1: 'weiter.calm' } };
    const low = { ...c, lineup: commitLine(c) };
    expect(lineOf(low)).toBe(2);
    expect(low.trust).toBeLessThan(needsFor(low));
    const asked = decide(low, 'ask');
    expect(chapterFor(low).id).toBe('bank');
    expect(lineOf(asked!.career)).toBe(1);
  });
});
/** The coach's line-up for the trust he has now. */
function commitLine(c: Career): string[] {
  const lineup = [...c.lineup];
  const at = lineup.indexOf(PLAYER_ID);
  if (at < 3) [lineup[at], lineup[at + 3]] = [lineup[at + 3], lineup[at]];
  return lineup;
}

describe('old saves', () => {
  const old = (c: Career, version = 3) => {
    const { season, long, club: _, tiers, contract, goals, start, bond, sore, memory, awards, history: __, ...rest } = c;
    return JSON.stringify({ ...rest, version });
  };

  it('go on at the same point, with a match on the ice as well', () => {
    let c = fresh();
    c = commit(c, nextFixture(c)!.id, playedMatch(matchConfig(c, SHORT)));
    const pending = startMatch(c, { periodSeconds: SHORT, difficulty: 'schwer' });
    const loaded = parseSave(old(pending)).career!;
    expect(loaded).toEqual({ ...pending, start: 58 });
    expect(settle(loaded, 60, 'leicht')).toEqual(settle(pending, 60, 'leicht'));
    expect(settle(loaded, 60, 'leicht').reports[1].auto).toBe(true);
  });

  it('go on after the season that used to be the last one', () => {
    for (const way of ['champion', 'fourth', 'down'] as const) {
      const c = finish(fresh(), way);
      const loaded = parseSave(old(c)).career!;
      expect(ending(loaded)).toEqual(ending(c));
      const next = reload(nextSeason(loaded, 'SCR', false));
      expect(next.season).toBe(2);
      expect(next.history[0].place).toBe(placement(c)!.place);
    }
  });

  it('of the manager stay a manager career', () => {
    const c = newCareer('manager', 4, fresh().choice);
    expect(parseSave(old({ ...c, office: undefined })).career).toEqual(c); // the desk came later
  });

  const broken = (change: (c: any) => void) => {
    const c = JSON.parse(serialize(nextSeason(finish(fresh(), 'third'), 'SCR', false)));
    change(c);
    return parseSave(JSON.stringify(c)).career;
  };
  it.each<[string, (c: any) => void]>([
    ['a missing history', (c) => (c.history = [])],
    ['a season out of order', (c) => (c.history[0].season = 4)],
    ['a league with six clubs', (c) => (c.tiers.WIN = 2)],
    ['an unknown club', (c) => (c.club = 'XXX')],
    ['a wage out of this world', (c) => (c.contract.pay = 900)],
    ['a contract without an end', (c) => (c.contract.years = 0)],
    ['markup in a memory', (c) => (c.history[0].moments = ['<b>x</b>'])],
    ['an unknown goal', (c) => (c.goals = [{ id: 'x', n: 1 }])],
    ['a finished season without a result', (c) => (c.matchday = 7)],
  ])('are refused with %s', (_, change) => expect(broken(change)).toBeNull());
});


describe('adjacent simultaneous league exchanges', () => {
  const atTier = (seed: number, tier: Tier, long = false) => {
    const c = withTier(fresh(seed), 'SCR', tier);
    return { ...c, season: 2, long, fixtures: schedule([c.club, ...leagueOf(c).filter(id => id !== c.club)], 2, long) };
  };
  it('does not relegate the same challenger that just won promotion (seed 9)', () => {
    const c = finish(atTier(9, 1), 'down');
    const m = moves(c);
    expect(m[0]).toEqual({ up: 'MOR', down: 'SCR' });
    expect(m[1].down).not.toBe('MOR');
    expect(nextTiers(c)).toMatchObject({ MOR: 1, SCR: 2 });
  });
  it('each club moves at most one adjacent league at either boundary across all tiers', () => {
    for (const tier of [1, 2, 3] as const) for (let seed = 1; seed <= 64; seed++) for (const way of ['champion', 'third', 'down'] as const) {
      const c = finish(atTier(seed, tier, seed % 2 === 0), way);
      const m = moves(c), next = nextTiers(c);
      const ids = m.flatMap(x => [x.up, x.down]);
      expect(new Set(ids).size).toBe(ids.length);
      expect(fiveEach(next)).toBe(true);
      for (const { up, down } of m) {
        expect(c.tiers[up] - c.tiers[down]).toBe(1);
        expect(next[up]).toBe(c.tiers[up] - 1);
        expect(next[down]).toBe(c.tiers[down] + 1);
      }
      for (const x of CLUBS) if (!ids.includes(x.id)) expect(next[x.id]).toBe(c.tiers[x.id]);
    }
  });
});

describe('legacy wallet anchoring', () => {
  it('keeps already earned wages and blocks replay of earlier imported match steps', () => {
    const p = parseProfile(JSON.stringify({version: 1, money: 3000, owned: ['heim'], worn: 'heim', best: 60}));
    const first = fresh(11);
    const play = (c: Career) => commit(c, nextFixture(c)!.id, playedMatch(matchConfig(c, SHORT)));
    const old = (c: Career) => {
      const { history, tiers, season, club, contract, goals, start, long, bond, sore, memory, awards, ...legacy } = c;
      return parseSave(JSON.stringify({ ...legacy, version: 3 })).career!;
    };
    const day2 = play(first);
    const latest = old(play(day2));
    expect(latest).not.toBeNull();
    const remembered = rememberCareer(p, latest);
    expect(remembered.money).toBe(3000);
    expect(payOnce(remembered, latest.seed, payStep(1, 2), 500, 60)).toBe(remembered);
    const earlier = old(day2);
    expect(rememberCareer(remembered, earlier)).toBe(remembered);
    expect(payOnce(remembered, latest.seed, payStep(1, 3), 500, 60).money).toBe(3500);
  });
});


it('does not count old unverified auto-shaped season reports toward a veteran reward', () => {
  const old = finish(fresh(23), 'third');
  const unverified = { ...old, reports: old.reports.map(r => ({ ...r, overall: undefined, pay: undefined })) };
  expect(recordOf(unverified).played).toBe(0);
  expect(recordOf(unverified).goals).toBe(recordOf(old).goals); // retain historical stats
  const two = finish(nextSeason(unverified, 'SCR', false), 'third');
  const three = finish(nextSeason(two, 'SCR', false), 'third');
  expect(careerAwards(three)).not.toContain('veteran');
  const four = finish(nextSeason(three, 'SCR', false), 'third');
  expect(careerAwards(four)).toContain('veteran');
});
