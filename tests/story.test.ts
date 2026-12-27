import { describe, expect, it } from 'vitest';
import { commit, matchConfig, newCareer, nextFixture, startMatch, train, type Career, type Stage } from '../src/career/career';
import { parseSave, serialize } from '../src/career/save';
import { contractOf, decide, ending, reactions, review, rivalOf, sceneFor, tasksFor, trustFrom } from '../src/career/story';
import { checkTask, taskText } from '../src/career/tasks';
import type { MatchEvent } from '../src/sim/types';
import { PLAYER_ID } from '../src/sim/state';
import type { Position } from '../src/sim/types';
import { newMatch, playedMatch } from './helpers';

const SHORT = 20;
const POSITIONS = ['C', 'W', 'D'] as const;
const fresh = (position: Position = 'W', mode: 'player' | 'manager' = 'player') => newCareer(mode, 11, { position, number: 19, handedness: 'L' });
const playNext = (c: Career) => commit(c, nextFixture(c)!.id, playedMatch(matchConfig(c, SHORT)));
const choose = (c: Career, id: string) => decide(c, id)!.career;
const to = (day: number, c = fresh(), pick: 0 | 1 = 0) => {
  while (c.matchday < day) c = playNext(choose(c, sceneFor(c)!.options[pick].id));
  return c;
};
const line = (c: Career, id: string) => (c.lineup.indexOf(id) < 0 ? 0 : c.lineup.indexOf(id) < 3 ? 1 : 2);
const skating = (c: Career, id: string) => matchConfig(c).squads![0].lines.flat().find((p) => p.id === id)!.skills.skating;

/** A finished season with a chosen last match and trust. */
function ended(stage: Stage, won: boolean, trust: number): Career {
  const c = fresh();
  return { ...c, trust, matchday: 7, fixtures: [...c.fixtures, { id: 'x', matchday: 6, stage, home: 'SCR', away: 'NOR', score: won ? [2, 1] : [1, 2] }] };
}

describe('scenes', () => {
  it.each(POSITIONS.flatMap((p) => [[p, 0], [p, 1]] as const))('has a different scene with two choices before each of the six matches (%s, %i)', (position, pick) => {
    const titles = new Set<string>();
    let c = fresh(position);
    while (nextFixture(c)) {
      const s = sceneFor(c)!;
      titles.add(s.title);
      expect(s.options).toHaveLength(2);
      const made = decide(c, s.options[pick].id)!;
      expect(made.after).toBeTruthy();
      expect(made.changes.length).toBeGreaterThan(0);
      c = playNext(made.career);
      const said = reactions(c, c.reports[c.reports.length - 1], c.reports.length);
      expect(said).toHaveLength(2);
      expect(JSON.stringify([s, made.after, said])).not.toMatch(/undefined|null/);
    }
    expect(titles.size).toBe(6);
    expect(sceneFor(c)).toBeNull();
    expect(parseSave(serialize(c)).career).toEqual(c);
  });

  it('books a decision once, also after a reload', () => {
    const c = choose(fresh(), 'simple');
    expect(c.trust).toBe(53);
    const loaded = parseSave(serialize(c)).career!;
    expect(sceneFor(loaded)).toBeNull();
    expect(decide(loaded, 'stand')).toBeNull();
    expect(decide(fresh(), 'nonsense')).toBeNull();
  });

  it('stays out of the manager career and of a match that was left', () => {
    expect(sceneFor(fresh('W', 'manager'))).toBeNull();
    expect(sceneFor(startMatch(fresh()))).toBeNull();
  });

  it('lets the decision set the tasks', () => {
    const c = to(2);
    expect(tasksFor(choose(c, 'sit'))).not.toEqual(tasksFor(choose(c, 'sleep')));
  });

  it('pays back the evening on the bus when he speaks up', () => {
    const c = to(5);
    const form = (day2: string) => choose({ ...c, form: 50, decisions: { day2 } }, 'speak').form;
    expect(form('sit')).toBeGreaterThan(form('sleep'));
  });
});

describe('the rival', () => {
  it.each(POSITIONS)('plays the same position (%s) in the other line all season', (position) => {
    let c = fresh(position);
    const { id } = rivalOf(c);
    expect(rivalOf(c).position).toBe(position);
    for (let day = 1; day <= 6; day++) {
      expect(line(c, PLAYER_ID) + line(c, id)).toBe(3);
      expect(c.lineup.indexOf(PLAYER_ID) % 3).toBe(c.lineup.indexOf(id) % 3);
      if (day < 3) expect(line(c, PLAYER_ID)).toBe(day);
      c = playNext(c);
    }
  });

  it('gets the longer shifts on the first line', () => {
    const [first, second] = matchConfig(fresh()).shifts!;
    expect(first).toBeGreaterThan(second);
    expect(matchConfig(fresh('W', 'manager')).shifts).toBeUndefined();
  });

  it.each(POSITIONS)('sits out one match when Carsten knows about the knee (%s)', (position) => {
    const told = choose(to(3, fresh(position)), 'tell');
    const { id } = rivalOf(told);
    expect(line(told, id)).toBe(0);
    expect(line(told, PLAYER_ID)).toBe(1);
    expect(new Set(told.lineup).size).toBe(6);
    const next = playNext(told);
    expect(next.reports[2].duel).toBeUndefined();
    expect(line(next, id)).toBeGreaterThan(0);
    expect(new Set(next.lineup).size).toBe(6);
  });

  it('plays hurt when nobody says anything, and it comes out later', () => {
    const c = to(3);
    const { id } = rivalOf(c);
    const silent = choose(c, 'silent');
    expect(skating(silent, id)).toBeLessThan(skating(c, id));
    const next = playNext(silent);
    expect(skating(next, id)).toBe(skating(c, id));
    expect(choose({ ...next, trust: 50 }, 'video').trust).toBeLessThan(50);
  });
});

describe('after a match', () => {
  it('books tasks and the duel, and the talk refers to them', () => {
    const c = to(2);
    const [r] = c.reports;
    expect(r.tasks!.map((t) => t.id)).toEqual(['pass', 'bench', 'clean']);
    expect(r.duel).toHaveLength(2);
    expect(r.trust).toBeDefined();
    expect(reactions(c, { ...r, tasks: r.tasks!.map((t) => ({ ...t, done: true })) }, 1)[0].says).toMatch(/drei erledigt/);
    expect(reactions(c, { ...r, tasks: [{ id: 'pass', done: false }] }, 1)[0].says).toMatch(/Nächstes Mal/);
  });

  it('rewards tasks and a better match than the rival', () => {
    const all = [{ done: true }, { done: true }];
    expect(trustFrom(all, [7, 6])).toBeGreaterThan(trustFrom(all, [5, 6]));
    expect(trustFrom(all.map(() => ({ done: false })))).toBeLessThan(0);
  });

  it('training pays: a trained rookie is better later on, not worse', () => {
    let trained = fresh();
    let idle = fresh();
    for (let day = 1; day < 6; day++) {
      trained = playNext(train(trained, 'skating'));
      idle = playNext(idle);
    }
    expect(skating({ ...trained, form: 50 }, PLAYER_ID)).toBeGreaterThan(skating({ ...idle, form: 50 }, PLAYER_ID));
  });
});

describe('ending', () => {
  it('depends on the last match and on trust', () => {
    expect(ending(fresh())).toBeNull();
    expect(ending(ended('final', true, 20))!.id).toBe('champion');
    expect(ending(ended('final', false, 50))!.id).toBe('arrived');
    expect(ending(ended('final', false, 20))!.id).toBe('apprentice');
    expect(ending(ended('third', false, 75))!.id).toBe('arrived');
    expect(ending(ended('third', false, 50))!.id).toBe('apprentice');
    expect(ending(ended('relegation', true, 80))!.id).toBe('arrived');
    expect(ending(ended('relegation', false, 90))).toMatchObject({ id: 'apprentice', place: 'Abgestiegen' });
  });

  it('decides the starting place by trust', () => {
    expect([90, 55, 10].map((trust) => contractOf({ ...fresh(), trust }))).toEqual(['starter', 'contract', 'loan']);
  });

  it('adds the season up from the reports', () => {
    let c = to(6, fresh(), 1);
    c = playNext(choose(c, 'self'));
    const r = review(c);
    expect(r.goals).toBe(c.reports.reduce((n, x) => n + x.stats!.goals, 0));
    expect(r.tasks[1]).toBe(17);
    expect(r.duels[1]).toBe(5); // the rival was out once
    expect(r.best).not.toBeNull();
  });
});

describe('tasks', () => {
  const pass = (id: number) => ({ id, time: 1, period: 1, type: 'passComplete' as const, team: 0 as const, pos: { x: 0, z: 0 }, actor: PLAYER_ID });

  it('count from the ledger and settle avoidance only at the end', () => {
    const m = newMatch();
    expect(checkTask('clean', m).done).toBe(false);
    for (let i = 0; i < 40; i++) m.events.push(pass(100 + i));
    expect(checkTask('passes', m).done).toBe(true);
    m.phase = 'final';
    expect(checkTask('clean', m).done).toBe(true);
    expect(checkTask('win', m).done).toBe(false);
    m.events.push({ ...pass(200), type: 'penalty' });
    expect(checkTask('clean', m).done).toBe(false);
  });

  it('count time with the puck, shots during own shifts and power plays', () => {
    const m = newMatch(); // two-minute periods
    m.events.length = 0;
    let id = 0;
    const add = (type: MatchEvent['type'], team: 0 | 1, over: Partial<MatchEvent> = {}) => m.events.push({ id: id++, time: 1, period: 1, type, team, pos: { x: 0, z: 0 }, ...over });
    add('carry', 0, { actor: PLAYER_ID, seconds: 7 });
    add('carry', 0, { actor: 'somebody', seconds: 30 });
    expect(checkTask('hold', m).done).toBe(false);
    add('carry', 0, { actor: PLAYER_ID, seconds: 5.5 });
    expect(checkTask('hold', m).done).toBe(true);

    for (let i = 0; i < 9; i++) add('shot', 1); // while he sits on the bench
    add('shiftStart', 0, { actor: PLAYER_ID });
    for (let i = 0; i < 5; i++) add('shot', 1);
    expect(checkTask('shield', m).done).toBe(false); // open until the end
    m.phase = 'final';
    expect(checkTask('shield', m).done).toBe(true);
    add('shot', 1);
    expect(checkTask('shield', m).done).toBe(false);

    expect(checkTask('powerplay', m).done).toBe(true); // there never was one
    add('penalty', 1);
    expect(checkTask('powerplay', m).done).toBe(false);
    add('shot', 0);
    expect(checkTask('powerplay', m).done).toBe(true);
  });

  it('ask for less in short periods', () => {
    expect(taskText('shots', 60)).toBe('Ein Schuss aufs Tor');
    expect(taskText('shots', 180)).not.toBe(taskText('shots', 60));
  });
});
