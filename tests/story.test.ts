import { describe, expect, it } from 'vitest';
import { newCareer, nextFixture, settle, startMatch, train, type Career, type Stage } from '../src/career/career';
import { parseSave, serialize } from '../src/career/save';
import { decide, ending, review, sceneFor } from '../src/career/story';

const SHORT = 20;
const fresh = (mode: 'player' | 'manager' = 'player') => newCareer(mode, 11, { position: 'W', number: 19, handedness: 'L' });

/** Plays the season by simulation, always taking the given option (0 or 1). */
function season(pick: 0 | 1): Career {
  let c = fresh();
  while (nextFixture(c)) {
    c = decide(c, sceneFor(c)!.options[pick].id)!.career;
    c = settle(c, SHORT);
  }
  return c;
}

/** A finished season with a chosen last match and trust. */
function ended(stage: Stage, won: boolean, trust: number): Career {
  const c = fresh();
  return { ...c, trust, matchday: 7, fixtures: [...c.fixtures, { id: 'x', matchday: 6, stage, home: 'SCR', away: 'NOR', score: won ? [2, 1] : [1, 2] }] };
}

describe('scenes', () => {
  it('has a different scene with two choices before each of the six matches', () => {
    for (const pick of [0, 1] as const) {
      const titles = new Set<string>();
      let c = fresh();
      while (nextFixture(c)) {
        const s = sceneFor(c)!;
        titles.add(s.title);
        expect(s.options).toHaveLength(2);
        expect(`${s.place}${s.told}${s.quote}`).not.toMatch(/undefined|null/);
        const made = decide(c, s.options[pick].id)!;
        expect(made.after).toBeTruthy();
        expect(made.changes.length).toBeGreaterThan(0);
        c = settle(made.career, SHORT);
      }
      expect(titles.size).toBe(6);
      expect(sceneFor(c)).toBeNull();
    }
  });

  it('books a decision once, also after a reload', () => {
    const c = decide(fresh(), 'simple')!.career;
    expect(c.trust).toBe(53);
    const loaded = parseSave(serialize(c)).career!;
    expect(sceneFor(loaded)).toBeNull();
    expect(decide(loaded, 'stand')).toBeNull();
    expect(decide(fresh(), 'nonsense')).toBeNull();
  });

  it('stays out of the manager career and of a match that was left', () => {
    expect(sceneFor(fresh('manager'))).toBeNull();
    expect(sceneFor(startMatch(fresh()))).toBeNull();
  });

  it('remembers the ankle', () => {
    const day3 = { ...fresh(), matchday: 3 };
    const hidden = decide(day3, 'hide')!;
    expect(hidden.changes).toContain('Knöchel angeschlagen');
    expect(hidden.career.strain).toBeGreaterThan(0);
    const told = decide(day3, 'tell')!.career;
    expect(told.lineup.indexOf('h-christopher')).toBeGreaterThanOrEqual(3);
    const next = (c: Career) => decide({ ...c, matchday: 4, trust: 50 }, 'video')!.career.trust;
    expect(next(told)).toBeGreaterThan(next(hidden.career));
    expect(settle(told, SHORT).strain).toBe(0);
  });

  it('pays back the evening on the bus when he speaks up', () => {
    const c = { ...season(0), matchday: 5 };
    const form = (day2: string) => decide({ ...c, form: 50, decisions: { day2 } }, 'speak')!.career.form;
    expect(form('sit')).toBeGreaterThan(form('sleep'));
  });
});

describe('ending', () => {
  it('depends on the last match and on trust', () => {
    expect(ending(fresh())).toBeNull();
    expect(ending(ended('final', true, 20))!.id).toBe('champion');
    expect(ending(ended('final', false, 20))!.id).toBe('arrived');
    expect(ending(ended('third', false, 70))!.id).toBe('arrived');
    expect(ending(ended('third', false, 30))!.id).toBe('apprentice');
    expect(ending(ended('relegation', true, 80))!.id).toBe('arrived');
    expect(ending(ended('relegation', false, 90))).toMatchObject({ id: 'apprentice', place: 'Abgestiegen' });
  });

  it('adds the season up from the reports', () => {
    const c = train(season(1), 'shooting');
    const r = review(c);
    expect(r.goals).toBe(c.reports.reduce((n, x) => n + x.stats!.goals, 0));
    expect(r.tasks[1]).toBe(13);
    expect(r.best).not.toBeNull();
    expect(parseSave(serialize(c)).career).toEqual(c);
  });
});
