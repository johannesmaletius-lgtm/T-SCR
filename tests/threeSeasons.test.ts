import { describe, expect, it } from 'vitest';
import { christopherOf, commit, matchConfig, newCareer, nextFixture, seasonDays, settle, startMatch, train, type Career } from '../src/career/career';
import { seasonOver } from '../src/career/chapters';
import { newProfile, payOnce, payStep } from '../src/career/profile';
import { parseSave, serialize } from '../src/career/save';
import { nextSeason, offersOf, recordOf, seasonsOf } from '../src/career/seasons';
import { decide, ending, review, sceneFor } from '../src/career/story';
import { hub, table } from '../src/ui/careerScreens';
import { history, outlook, summer } from '../src/ui/seasonScreens';
import { dressingRoom, ending as endingScreen, review as reviewScreen, scene as sceneScreen } from '../src/ui/storyScreens';
import { playedMatch } from './helpers';

const SHORT = 20;
const fresh = (seed: number, position: 'C' | 'W' | 'D') => newCareer('player', seed, { position, number: 19, handedness: 'L' });
/** Through the save file and back, as after every click in the game. */
function reload(c: Career): Career {
  const loaded = parseSave(serialize(c)).career!;
  expect(loaded).toEqual(c);
  return loaded;
}

describe('three seasons in a row', () => {
  /** Every match really simulated; every third one is left to the CPU. */
  it.each([[1, 'C'], [2, 'W'], [3, 'D']] as const)('run to the end with seed %i', (seed, position) => {
    let c = fresh(seed, position);
    let profile = newProfile();
    const paid: number[] = [];
    for (let season = 1; season <= 3; season++) {
      while (!seasonOver(c)) {
        const before = c.reports.length;
        c = train(c, before % 2 ? 'recovery' : 'passing');
        const scene = sceneFor(c)!;
        expect(sceneScreen(scene)).not.toMatch(/undefined|NaN/);
        c = reload(decide(c, scene.options[before % 2].id)!.career);
        const id = nextFixture(c)!.id;
        const started = reload(startMatch(c, { periodSeconds: SHORT, difficulty: 'normal' }));
        const left = (before + season) % 3 === 0;
        c = left ? settle(started, SHORT) : commit(started, id, playedMatch(matchConfig(started, SHORT)));
        const r = c.reports[before];
        expect(!!r.auto).toBe(left);
        expect(commit(c, id, playedMatch(matchConfig(started, SHORT)))).toBe(c); // never twice
        if (r.pay !== undefined) {
          const next = payOnce(profile, c.seed, payStep(season, c.reports.length), r.pay, r.overall![1]);
          expect(next.money).toBe(profile.money + r.pay);
          profile = next;
          paid.push(r.pay);
        }
        c = reload(c);
        for (const html of [dressingRoom(c), table(c), ...(seasonOver(c) ? [] : [hub(c, '', 0)])]) expect(html).not.toMatch(/undefined|NaN/);
      }
      expect(c.reports).toHaveLength(seasonDays(c));
      const offers = offersOf(c);
      const chosen = offers[(seed + season) % offers.length].club;
      for (const html of [endingScreen(ending(c)!, false, []), reviewScreen(c, review(c), 70, recordOf(c).moments), summer(c, chosen, true), history(seasonsOf(c), 70)]) expect(html).not.toMatch(/undefined|NaN/);
      const skills = christopherOf(c).skills;
      c = reload(nextSeason(c, chosen, season === 1));
      expect(christopherOf(c).skills).toEqual(skills);
      expect(c).toMatchObject({ season: season + 1, club: chosen });
      expect(outlook(c)).not.toMatch(/undefined|NaN/);
    }
    expect(c.history.map((h) => h.season)).toEqual([1, 2, 3]);
    expect(c.history.map((h) => h.matches)).toEqual([6, 10, 6]);
    expect(paid.length).toBe(c.history.reduce((n, h) => n + h.played, 0));
  }, 120_000);
});
