import { describe, expect, it } from 'vitest';
import { commit, matchConfig, newCareer, nextFixture, settle, startMatch, train, type Career } from '../src/career/career';
import { parseSave, serialize } from '../src/career/save';
import { after, choose, ending, endingOf, reply, rivalOf, scene, tasksFor, trustFrom } from '../src/career/story';
import { checkTask, taskText } from '../src/career/tasks';
import { PLAYER_ID } from '../src/sim/state';
import { simulateMatch } from '../src/sim/simulate';
import type { Position } from '../src/sim/types';
import { newMatch } from './helpers';

const SHORT = 20;
const fresh = (position: Position = 'W') => newCareer('player', 11, { position, number: 19, handedness: 'L' });
const playNext = (c: Career) => commit(c, nextFixture(c)!.id, simulateMatch(matchConfig(c, SHORT)));
const to = (day: number, c = fresh()) => {
  while (c.matchday < day) c = playNext(choose(c, scene(c).options[0].id));
  return c;
};
const line = (c: Career, id: string) => (c.lineup.indexOf(id) < 0 ? 0 : c.lineup.indexOf(id) < 3 ? 1 : 2);

describe('the rival', () => {
  it.each(['C', 'W', 'D'] as const)('plays the same position (%s) in the other line all season', (position) => {
    let c = fresh(position);
    const rival = rivalOf(c);
    expect(rival.position).toBe(position);
    for (let day = 1; day <= 4; day++) {
      expect(line(c, PLAYER_ID) + line(c, rival.id)).toBe(3);
      expect(c.lineup.indexOf(PLAYER_ID) % 3).toBe(c.lineup.indexOf(rival.id) % 3);
      if (day === 1) expect(line(c, PLAYER_ID)).toBe(1);
      if (day === 2) expect(line(c, PLAYER_ID)).toBe(2);
      c = playNext(c);
    }
  });

  it('gets the longer shifts when he is on the first line', () => {
    const [first, second] = matchConfig(fresh()).shifts!;
    expect(first).toBeGreaterThan(second);
    expect(matchConfig(newCareer('manager', 1, fresh().choice)).shifts).toBeUndefined();
  });
});

describe('decisions', () => {
  it('count once and change trust, form or the tasks', () => {
    const c = fresh();
    const chosen = choose(c, 'quiet');
    expect(chosen.trust).toBe(c.trust + 2);
    expect(reply(chosen)).not.toBeNull();
    expect(choose(chosen, 'answer')).toBe(chosen);
    expect(choose(c, 'nonsense')).toBe(c);
    expect(choose(newCareer('manager', 1, c.choice), 'quiet').choices).toEqual({});
    const away = to(2);
    expect(tasksFor(choose(away, 'self'))).not.toEqual(tasksFor(choose(away, 'team')));
  });

  it('survive a reload between the choice and the match', () => {
    const c = choose(fresh(), 'quiet');
    const back = parseSave(serialize(c)).career!;
    expect(back).toEqual(c);
    expect(choose(back, 'answer')).toBe(back);
  });

  it.each(['C', 'W', 'D'] as const)('telling Carsten sits the rival (%s) out for one match', (position) => {
    const told = choose(to(3, fresh(position)), 'tell');
    const rival = rivalOf(told).id;
    expect(line(told, rival)).toBe(0);
    expect(line(told, PLAYER_ID)).toBe(1);
    expect(new Set(told.lineup).size).toBe(6);
    expect(parseSave(serialize(told)).career).toEqual(told);
    const next = playNext(told);
    expect(next.reports[2].duel).toBeUndefined();
    expect(line(next, rival)).toBeGreaterThan(0);
    expect(new Set(next.lineup).size).toBe(6);
  });

  it('keeping quiet lets him play hurt, for that match only', () => {
    const c = to(3);
    const rival = rivalOf(c).id;
    const skating = (x: Career) => matchConfig(x).squads![0].lines.flat().find((p) => p.id === rival)!.skills.skating;
    const silent = choose(c, 'silent');
    expect(skating(silent)).toBeLessThan(skating(c));
    expect(skating(playNext(silent))).toBe(skating(c));
  });
});

describe('after a match', () => {
  it('books tasks and the duel, and the talk refers to them', () => {
    const c = to(2);
    const [r] = c.reports;
    expect(r.tasks!.map((t) => t.id)).toEqual(['pass', 'bench', 'clean']);
    expect(r.duel).toHaveLength(2);
    expect(r.trust).toBeDefined();
    const done = { ...r, tasks: r.tasks!.map((t) => ({ ...t, done: true })) };
    expect(after(c, done, 1)[0].says).toMatch(/drei erledigt/);
    expect(after(c, { ...r, tasks: [{ id: 'pass', done: false }] }, 1)[0].says).toMatch(/Nächstes Mal/);
  });

  it('rewards tasks and a better match than the rival', () => {
    const all = [{ done: true }, { done: true }, { done: true }];
    const none = all.map(() => ({ done: false }));
    expect(trustFrom(all, [7, 6])).toBeGreaterThan(trustFrom(all, [5, 6]));
    expect(trustFrom(none)).toBeLessThan(0);
  });

  it('goes on when a match was abandoned', () => {
    const c = settle(startMatch(choose(fresh(), 'quiet')), SHORT);
    expect(c.matchday).toBe(2);
    expect(after(c, c.reports[0], 1)).toHaveLength(2);
  });

  it('training pays: a trained rookie is better on the last matchday, not worse', () => {
    const skating = (x: Career) => matchConfig(x).squads![0].lines.flat().find((p) => p.id === PLAYER_ID)!.skills.skating;
    let trained = fresh();
    let idle = fresh();
    for (let day = 1; day < 4; day++) {
      trained = playNext(train(trained, 'skating'));
      idle = playNext(idle);
    }
    expect(skating({ ...trained, form: 50 })).toBeGreaterThan(skating({ ...idle, form: 50 }));
  });
});

describe('endings', () => {
  it('follow from trust', () => {
    const c = to(5);
    const ids = [90, 55, 10].map((trust) => endingOf({ ...c, trust }));
    expect(ids).toEqual(['starter', 'contract', 'loan']);
    for (const trust of [90, 55, 10]) expect(ending({ ...c, trust }).lines).toHaveLength(2);
  });
});

describe('older saves', () => {
  it('load without decisions and go on mid-season', () => {
    const { choices: _, ...old } = to(3);
    old.reports = old.reports.map(({ tasks: _t, duel: _d, trust: _v, ...r }) => r);
    const loaded = parseSave(JSON.stringify(old)).career!;
    expect(loaded.choices).toEqual({});
    expect(after(loaded, loaded.reports[1], 2)).toHaveLength(2);
    expect(playNext(loaded).matchday).toBe(4);
  });

  it('are rejected with a broken story part', () => {
    expect(parseSave(JSON.stringify({ ...fresh(), choices: { 1: 5 } })).career).toBeNull();
    expect(parseSave(JSON.stringify({ ...fresh(), choices: null })).career).toBeNull();
  });
});

describe('tasks', () => {
  it('count from the ledger and settle avoidance only at the end', () => {
    const m = newMatch();
    expect(checkTask('clean', m).done).toBe(false);
    expect(checkTask('passes', m).text).toContain('0/8');
    for (let i = 0; i < 8; i++) m.events.push({ id: 100 + i, time: 1, period: 1, type: 'passComplete', team: 0, pos: { x: 0, z: 0 }, actor: PLAYER_ID });
    expect(checkTask('passes', m).done).toBe(true);
    m.phase = 'final';
    expect(checkTask('clean', m).done).toBe(true);
    expect(checkTask('win', m).done).toBe(false);
  });

  it('ask for less in short periods', () => {
    expect(taskText('passes', 180)).toContain('12');
    expect(taskText('shots', 60)).toBe('Ein Schuss aufs Tor');
  });
});
