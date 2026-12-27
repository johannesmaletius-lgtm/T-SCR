import { describe, expect, it } from 'vitest';
import { assign, commit, leagueDays, matchConfig, newCareer, nextFixture, placement, seasonDays, settle, startMatch, train, type Career } from '../src/career/career';
import { FLOOR, account, cashAfter, demand, expiring, nextOffice, plan, proposal, settlement } from '../src/career/closing';
import { SLOT_POSITIONS, SURNAMES, CLUBS, type ClubId } from '../src/career/data';
import {
  SCOUT_FEE, book, chooseGoalie, marketOf, mentor, needs, offerFor, promote, range, rating, rotate, saleOf, scout, sell, sign, teamRating, tiredness, today, wageBill, whyNotSell, youthOf,
} from '../src/career/office';
import { parseSave, serialize } from '../src/career/save';
import { aims, nextTiers, seasonsOf } from '../src/career/seasons';
import type { Format, Role } from '../src/sim/types';
import { playedMatch } from './helpers';

const SHORT = 20;
const fresh = (seed = 11, format: Format = 3) => newCareer('manager', seed, { position: 'W', number: 19, handedness: 'L' }, format);
const reload = (c: Career) => {
  const loaded = parseSave(serialize(c));
  expect(loaded.problem).toBeUndefined();
  expect(loaded.career).toEqual(c);
  return loaded.career!;
};
const player = (c: Career, id: string) => c.squad.find((p) => p.id === id)!;
/** What has to be true whatever the manager does. */
function sound(c: Career) {
  const count = (role: Role) => c.squad.filter((p) => p.position === role).length;
  for (const [role, n] of Object.entries(needs(c))) expect(count(role as Role)).toBeGreaterThanOrEqual(n);
  expect(new Set(c.squad.map((p) => p.id)).size).toBe(c.squad.length);
  expect(new Set(c.squad.map((p) => p.number)).size).toBe(c.squad.length);
  expect(new Set(c.lineup).size).toBe(c.format === 5 ? 10 : 6);
  expect(c.lineup.every((id) => player(c, id).position !== 'G')).toBe(true);
  expect(player(c, c.goalie).position).toBe('G');
  expect(c.office!.books.reduce((sum, b) => sum + b.amount, c.office!.opening)).toBe(c.budget);
  expect(new Set(c.office!.books.map((b) => b.id)).size).toBe(c.office!.books.length);
}
const playSeason = (c: Career) => {
  while (nextFixture(c)) c = settle(rotate(train(c, c.fatigue > 35 ? 'recovery' : 'passing')), SHORT);
  return c;
};
/** Fills in the results so that the own club wins or loses everything. */
function finish(c: Career, win: boolean): Career {
  while (nextFixture(c)) {
    const f = nextFixture(c)!;
    const match = playedMatch(matchConfig(c, SHORT));
    match.score = win ? [5, 0] : [0, 5];
    c = commit(c, f.id, match);
  }
  return c;
}

describe('the desk', () => {
  it('comes with a new career and opens the books with the budget', () => {
    for (const format of [3, 5] as const) {
      const c = fresh(3, format);
      sound(c);
      reload(c);
      expect(c.office!.opening).toBe(60_000);
      expect(c.goals.map((g) => g.id)).toEqual(['podium', 'cash', 'young']);
      expect(matchConfig(c, SHORT).squads![0].lines.map((l) => l.length)).toEqual(format === 5 ? [5, 5] : [3, 3]);
    }
    expect(newCareer('player', 3, fresh().choice).office).toBeUndefined();
  });

  it('is added to saves from before, in the middle of a season and with the old signing', () => {
    for (const format of [3, 5] as const) {
      const c = settle(settle(fresh(8, format), SHORT), SHORT);
      const old = JSON.parse(serialize(c));
      delete old.office;
      old.goals = [];
      old.lineup = old.lineup.slice(0, 6);
      old.squad = old.squad.filter((p: any) => !p.id.startsWith('SCR-d')).map(({ age, deal, top, load, ...p }: any) => p);
      old.squad.push({ id: 'f-3', name: 'H. Pichlmayr', number: 88, handedness: 'R', skills: { skating: 73, shooting: 73, passing: 73, defence: 73 }, position: 'W', wage: 2800 });
      old.signed = 'f-3';
      const loaded = parseSave(JSON.stringify(old)).career!;
      expect(loaded).not.toBeNull();
      sound(loaded);
      expect(loaded.budget).toBe(c.budget);
      expect(loaded.fixtures).toEqual(c.fixtures);
      expect(loaded.reports).toEqual(c.reports);
      expect(marketOf(loaded).some((a) => a.id === 'f-3')).toBe(false);
      expect(nextFixture(settle(loaded, SHORT))).not.toBeNull();
    }
  });

  it('lets a finished save from before go on', () => {
    const c = playSeason(fresh(5));
    const old = JSON.parse(serialize(c));
    delete old.office;
    old.goals = [];
    old.squad = old.squad.map(({ age, deal, top, load, ...p }: any) => p);
    const loaded = parseSave(JSON.stringify(old)).career!;
    const next = nextOffice(loaded, proposal(loaded), false).career;
    expect(next.season).toBe(2);
    sound(next);
  });

  it('knows invented people who play for nobody else', () => {
    const taken = new Set(CLUBS.flatMap((x) => [...x.players, ...x.depth]).map((n) => n.split('. ')[1]));
    expect(SURNAMES.filter((n) => taken.has(n))).toEqual([]);
    expect(new Set(SURNAMES).size).toBe(SURNAMES.length);
  });
});

describe('transfers', () => {
  it('show the same market whenever the page is opened, and another one next season', () => {
    const c = fresh();
    expect(marketOf(c)).toEqual(marketOf(reload(c)));
    const over = playSeason(c);
    const next = nextOffice(over, proposal(over), false).career;
    expect(marketOf(next).length).toBeGreaterThanOrEqual(6);
    expect(marketOf(next).some((a) => marketOf(c).some((b) => b.id === a.id))).toBe(false);
  });

  it('cost exactly what the offer said, for every length', () => {
    const c = fresh();
    const wages = [1, 2, 3].map((years) => {
      const offer = offerFor(c, 'f-2', years)!;
      const next = sign(c, 'f-2', years).career;
      expect(next.budget).toBe(offer.after);
      expect(player(next, 'f-2')).toMatchObject({ wage: offer.wage, deal: years });
      expect(wageBill(next) - wageBill(c)).toBe(offer.wage);
      sound(next);
      reload(next);
      return offer.wage;
    });
    expect(wages[0]).toBeGreaterThan(wages[1]);
    expect(wages[1]).toBeGreaterThan(wages[2]);
    expect(sign(c, 'f-2', 9).career).toBe(c);
  });

  it('are refused without money, with a full squad, after the deadline, during a match and while the board says no', () => {
    const c = fresh();
    expect(sign({ ...c, budget: 0 }, 'f-1')).toMatchObject({ career: { budget: 0 }, problem: expect.stringMatching(/Budget/) });
    const rich = { ...c, budget: 9_000_000 };
    let full = rich;
    for (const a of marketOf(rich)) full = sign(full, a.id).career;
    expect(full.squad).toHaveLength(13);
    sound({ ...full, budget: full.budget - rich.budget + c.budget });
    expect(sign(full, marketOf(full)[0].id).problem).toMatch(/voll/);
    expect(promote(full, youthOf(full)[0].id).problem).toMatch(/voll/);
    expect(sign({ ...rich, matchday: leagueDays(c) + 1 }, 'f-1').problem).toMatch(/geschlossen/);
    expect(sign(startMatch(rich), 'f-1').problem).toMatch(/geschlossen/);
    expect(sign({ ...rich, office: { ...rich.office!, frozen: true } }, 'f-1').problem).toMatch(/Vorstand/);
  });

  it('sell for money once, keep the lineup whole and never open a hole', () => {
    const c = fresh();
    expect(whyNotSell(c, 'h-2')).toMatch(/Position/); // only two centres
    expect(whyNotSell(c, 'h-g')).toMatch(/Position/);
    expect(c.lineup).toContain('h-3');
    const price = saleOf(player(c, 'h-3'));
    const sold = sell(c, 'h-3').career;
    expect(sold.budget).toBe(c.budget + price);
    expect(sell(sold, 'h-3').career).toBe(sold);
    sound(sold);
    const rich = sign({ ...c, budget: 100_000 }, 'f-1').career;
    expect(whyNotSell(rich, 'f-1')).toMatch(/gerade erst/);
    // Buying and selling again never makes money.
    for (const a of marketOf(c)) expect(saleOf({ ...a, deal: 2 })).toBeLessThan(a.fee);
  });

  it('book the same thing only once', () => {
    const c = book(fresh(), 'x', 'sale', 500);
    expect(book(c, 'x', 'sale', 500)).toBe(c);
  });
});

describe('scouting', () => {
  it('is unsure but never wrong, and every report narrows it', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      let c = fresh(seed);
      for (const p of [...marketOf(c), ...youthOf(c)]) {
        let width = 99;
        for (let n = 0; n < 3; n++) {
          for (const [what, truth] of [['now', rating(p)], ['top', p.top!]] as const) {
            const [low, high] = range(c, p, what);
            expect(low).toBeLessThanOrEqual(truth);
            expect(high).toBeGreaterThanOrEqual(truth);
          }
          const [low, high] = range(c, p, 'now');
          expect(high - low).toBeLessThan(width);
          expect(high - low).toBeGreaterThan(0);
          width = high - low;
          if (n < 2) c = scout({ ...c, budget: 10_000 }, p.id).career;
        }
        expect(scout(c, p.id).problem).toBeDefined();
      }
    }
  });

  it('costs the shown fee and nothing when refused', () => {
    const c = fresh();
    expect(scout(c, 'f-1').career.budget).toBe(c.budget - SCOUT_FEE);
    const poor = { ...c, budget: SCOUT_FEE - 1 };
    expect(scout(poor, 'f-1').career).toBe(poor);
    expect(scout(c, 'nobody').career).toBe(c);
  });
});

describe('youth', () => {
  it('sends up one boy a season, who grows by playing and more with extra sessions', () => {
    const c = fresh();
    const [boy, other] = youthOf(c);
    const up = promote(c, boy.id).career;
    expect(up.budget).toBe(c.budget);
    expect(up.office!.mentee).toBe(boy.id);
    expect(promote(up, other.id).career).toBe(up);
    expect(youthOf(up)).toEqual([]);
    sound(up);
    reload(up);
    const after = (x: Career) => rating(player(playToEnd(x), boy.id)) - rating(boy);
    const playToEnd = (x: Career) => {
      while (nextFixture(x)) x = settle(x, SHORT);
      return x;
    };
    const slot = boy.position === 'G' ? -1 : SLOT_POSITIONS.indexOf(boy.position);
    const plays = slot < 0 ? chooseGoalie(up, boy.id) : assign(up, slot, boy.id);
    const grown = [after(mentor(up, boy.id)), after(up), after(plays)];
    expect(grown[0]).toBeGreaterThan(0);
    expect(grown[1]).toBeGreaterThan(grown[0]);
    expect(grown[2]).toBeGreaterThan(grown[1]);
  });

  it('nobody gets better than he can be', () => {
    let c = fresh();
    for (let i = 0; i < 60; i++) c = { ...train(c, (['skating', 'shooting', 'passing', 'defence'] as const)[i % 4]), trained: false };
    for (const p of c.squad) expect(rating(p)).toBeLessThanOrEqual(p.top! + 0.25);
  });
});

describe('rotation and style on the ice', () => {
  const skills = (c: Career, id: string) => matchConfig(c, SHORT).squads![0].lines.flat().find((m) => m.id === id)!.skills;

  it('tires who plays, rests who does not, and tired legs are slower in the engine', () => {
    const c = fresh();
    const bench = c.squad.find((p) => p.position !== 'G' && !c.lineup.includes(p.id))!;
    const next = settle(settle(c, SHORT), SHORT);
    expect(player(next, c.lineup[0]).load).toBeGreaterThan(player(next, c.lineup[3]).load!);
    expect(player(next, bench.id).load).toBe(0);
    const same = { ...next, form: c.form };
    expect(skills(same, c.lineup[0]).skating).toBeLessThan(skills(c, c.lineup[0]).skating);
    expect(settle(c, SHORT).squad.some((p) => p.load! > 10)).toBe(true);
  });

  it('puts a skater on a strange position at a price, and the page shows what the engine gets', () => {
    const c = fresh();
    const moved = assign(c, 2, c.lineup[0]);
    expect(skills(c, c.lineup[0]).skating - skills(moved, c.lineup[0]).skating).toBe(8);
    for (const x of [c, moved]) {
      x.lineup.forEach((id, slot) => {
        const s = skills(x, id);
        expect(Math.abs(today(x, player(x, id), slot) - (s.skating + s.shooting + s.passing + s.defence) / 4)).toBeLessThanOrEqual(1);
      });
    }
  });

  it('updates team energy immediately on a manual lineup change', () => {
    const base = fresh();
    const c = { ...base, fatigue: 80, squad: base.squad.map(p => ({ ...p, load: base.lineup.includes(p.id) ? 80 : 0 })) };
    const bench = c.squad.find(p => p.position !== 'G' && !c.lineup.includes(p.id))!;
    const moved = assign(c, 0, bench.id);
    expect(moved.fatigue).toBe(tiredness(moved));
    expect(moved.fatigue).toBeLessThan(c.fatigue);
  });

  it('finds the best legs without playing anybody twice', () => {
    let c = settle(settle(settle(fresh(4, 5), SHORT), SHORT), SHORT);
    const before = teamRating(c, (p, slot) => today(c, p, slot));
    c = rotate(c);
    sound(c);
    expect(teamRating(c, (p, slot) => today(c, p, slot))).toBeGreaterThanOrEqual(before);
    c.lineup.forEach((id, slot) => expect(player(c, id).position).toBe(SLOT_POSITIONS[slot]));
  });

  it('plays the chosen tactic and style, and another style is another match', () => {
    const c = fresh();
    const trap: Career = { ...c, tactic: 'defensive', office: { ...c.office!, style: 'trap' } };
    expect(matchConfig(trap, SHORT)).toMatchObject({ tactics: ['defensive', 'balanced'], identities: ['trap', 'forecheck'] });
    expect(playedMatch(matchConfig(trap, 60)).events).not.toEqual(playedMatch(matchConfig({ ...trap, office: c.office }, 60)).events);
  });

  it('books a match led by the manager and a simulated one the same way', () => {
    const c = fresh();
    const led = commit(c, nextFixture(c)!.id, playedMatch(matchConfig(c, SHORT)));
    const simulated = settle(c, SHORT);
    expect(led.fixtures).toEqual(simulated.fixtures);
    expect(led.office).toEqual(simulated.office);
    expect(led.budget).toBe(simulated.budget);
    expect(commit(led, nextFixture(c)!.id, playedMatch(matchConfig(c, SHORT)))).toBe(led);
  });
});

describe('the summer', () => {
  it('settles once, and the plan is what gets booked', () => {
    const over = playSeason(fresh(6));
    expect(settlement(fresh())).toEqual([]);
    expect(nextOffice(fresh(), {}, false).career.season).toBe(1);
    const cash = cashAfter(over);
    const sums = Object.values(account(over)).reduce((a, b) => a + b, 0);
    expect(over.office!.opening + sums).toBe(cash);
    const renewals = proposal(over);
    const { after, wages, squad } = plan(over, renewals);
    const next = nextOffice(over, renewals, true).career;
    expect(next.budget).toBe(after);
    expect(next.office!.opening).toBe(cash);
    expect(next.history).toHaveLength(1);
    expect(next.history[0]).toMatchObject({ season: 1, place: placement(over)!.place, cash });
    expect(next.long).toBe(true);
    expect(seasonDays(next)).toBe(10);
    expect(wageBill(next)).toBe(wages);
    expect(next.squad.length).toBe(squad);
    expect(nextOffice(over, renewals, true).career).toEqual(next); // looking twice changes nothing
    expect(nextOffice(next, renewals, true).career).toBe(next);
    sound(next);
    reload(next);
  });

  it('lets contracts run out, renews others and keeps running ones', () => {
    const over = playSeason(fresh(6));
    const [stays, goes] = expiring(over);
    const next = nextOffice(over, { [stays.id]: 3, [goes.id]: 0 }, false).career;
    const { wage, bonus } = demand(over, stays, 3);
    expect(player(next, stays.id)).toMatchObject({ deal: 3, wage, age: stays.age! + 1 });
    expect(next.office!.books).toContainEqual({ id: `bonus-${stays.id}`, kind: 'bonus', amount: -bonus });
    expect(player(next, goes.id)).toBeUndefined();
    const running = over.squad.find((p) => p.deal === 2)!;
    expect(player(next, running.id)).toMatchObject({ deal: 1, wage: running.wage });
  });

  it('fills every hole if everybody goes, in both formats', () => {
    for (const format of [3, 5] as const) {
      let c = fresh(9, format);
      for (let season = 1; season <= 3; season++) {
        while (nextFixture(c)) c = settle(c, SHORT);
        const expected = plan(c, {});
        c = nextOffice(c, {}, false).career;
        expect(wageBill(c)).toBe(expected.wages);
        expect(c.squad.length).toBe(expected.squad);
        sound(c);
        reload(c);
      }
      expect(c.season).toBe(4);
      expect(matchConfig(c, SHORT).squads![0].lines.flat()).toHaveLength(format === 5 ? 10 : 6);
    }
  });

  it('refuses what cannot be paid', () => {
    const over = playSeason(fresh(6));
    const costly = { ...over, squad: over.squad.map((p) => ({ ...p, deal: 1, age: 25, skills: { skating: 90, shooting: 90, passing: 90, defence: 90 } })), budget: -200_000 };
    const all = Object.fromEntries(costly.squad.map((p) => [p.id, 3]));
    const refused = nextOffice(costly, all, false);
    expect(refused.problem).toMatch(/Handgeld/);
    expect(refused.career).toBe(costly);
    expect(nextOffice(costly, proposal(costly), false).problem).toBeUndefined();
  });

  it('goes up after winning and down after losing, with other opponents', () => {
    const won = finish(fresh(7), true);
    expect(placement(won)!.place).toBe(1);
    const up = nextOffice(won, proposal(won), false).career;
    expect(up.tiers.SCR).toBe(1);
    expect(up.history[0].move).toBe('up');
    expect(up.goals[0].id).toBe('stay');
    const lost = finish(fresh(7), false);
    expect(placement(lost)!.relegated).toBe(true);
    expect(account(lost).fall).toBeGreaterThan(0);
    const down = nextOffice(lost, proposal(lost), false).career;
    expect(down.tiers.SCR).toBe(3);
    const foes = (c: Career) => new Set<ClubId>(c.fixtures.flatMap((f) => [f.home, f.away]));
    for (const c of [up, down]) {
      expect(foes(c).size).toBe(5);
      expect([...foes(c)].every((id) => c.tiers[id] === c.tiers.SCR)).toBe(true);
      sound(c);
      reload(c);
    }
  });

  it('lets a broke club start again: the board covers once and stops the buying for a season', () => {
    const lost = { ...finish(fresh(7), false), budget: -90_000, trust: 5 };
    expect(cashAfter(lost)).toBe(FLOOR);
    const next = nextOffice(lost, proposal(lost), false).career;
    expect(next.office!.frozen).toBe(true);
    expect(next.trust).toBeGreaterThanOrEqual(10);
    expect(marketOf(next).every((a) => !!offerFor(next, a.id, 2)!.problem)).toBe(true);
    expect(promote(next, youthOf(next)[0].id).problem).toBeUndefined();
    const solvent = { ...finish(next, true), budget: 50_000 };
    expect(nextOffice(solvent, proposal(solvent), false).career.office!.frozen).toBe(false);
  });

  it('makes the old slower and stops at the end of a career', () => {
    const over = playSeason(fresh(6));
    const aged = { ...over, squad: over.squad.map((p) => (p.id === 'h-3' ? { ...p, age: 36, deal: 1 } : p.id === 'h-2' ? { ...p, age: 34, deal: 3 } : p)) };
    const next = nextOffice(aged, { 'h-3': 3 }, false).career;
    expect(player(next, 'h-3')).toBeUndefined();
    expect(rating(player(next, 'h-2'))).toBeLessThan(rating(player(aged, 'h-2')));
  });
});

it('a manager for five seasons: transfers, youth, contracts, leagues, reload at every turn', () => {
  let c = fresh(21);
  const spent: number[] = [];
  for (let season = 1; season <= 5; season++) {
    const boys = youthOf(c);
    c = reload(promote(scout(c, boys[0].id).career, boys[0].id).career);
    const agent = marketOf(c).find((a) => a.position !== 'G' && !offerFor(c, a.id, 2)!.problem);
    if (agent) c = reload(sign(c, agent.id).career);
    spent.push(account(c).fee ?? 0);
    while (nextFixture(c)) {
      c = reload(settle(startMatch(rotate(train(c, c.fatigue > 35 ? 'recovery' : 'shooting'))), SHORT));
      sound(c);
    }
    expect(c.office!.books.filter((b) => b.kind === 'wages')).toHaveLength(seasonDays(c));
    expect(aims(c)).toHaveLength(3);
    const tier = nextTiers(c).SCR;
    c = reload(nextOffice(c, proposal(c), season % 2 === 0).career);
    expect(c.tiers.SCR).toBe(tier);
    sound(c);
  }
  expect(c.season).toBe(6);
  expect(spent.filter((v) => v < 0).length).toBeGreaterThan(1);
  expect(seasonsOf(c).map((h) => h.season)).toEqual([1, 2, 3, 4, 5]);
});

describe('damaged saves', () => {
  it.each<[string, (c: any) => void]>([
    ['the same skater twice', (c) => (c.lineup[1] = c.lineup[0])],
    ['a goalie in the lineup', (c) => (c.lineup[0] = 'h-g')],
    ['one person twice in the squad', (c) => c.squad.push(c.squad[0])],
    ['a contract for ever', (c) => (c.squad[0].deal = 99)],
    ['a booking made twice', (c) => c.office.books.push(c.office.books[0])],
    ['an unknown kind of money', (c) => (c.office.books[0].kind = 'gift')],
    ['a balance not supported by the books', (c) => (c.budget += 1)],
    ['a corrupted booking amount', (c) => (c.office.books[0].amount += 1)],
    ['an unknown style', (c) => (c.office.style = 'toString')],
    ['markup in a booking', (c) => (c.office.books[0].id = '<b>')],
  ])('are refused with %s', (_, change) => {
    const c = JSON.parse(serialize(settle(fresh(), SHORT)));
    expect(parseSave(JSON.stringify(c)).career).not.toBeNull();
    change(c);
    expect(parseSave(JSON.stringify(c)).career).toBeNull();
  });
});
