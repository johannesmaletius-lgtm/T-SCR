import { describe, expect, it } from 'vitest';
import { commit, matchConfig, newCareer, nextFixture, train } from '../src/career/career';
import { playedMatch } from './helpers';
import { backupKey, loadBackup, loadCareer, parseSave, replaceCareer, serialize, storeCareer, type Store } from '../src/career/save';

const fresh = (mode: 'player' | 'manager' = 'player') => newCareer(mode, 5, { position: 'D', number: 4, handedness: 'R' });
const memory = (): Store & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
};

describe('saves', () => {
  it('comes back exactly as it was, mid-season', () => {
    let c = train(fresh(), 'skating');
    c = commit(c, nextFixture(c)!.id, playedMatch(matchConfig(c, 20)));
    expect(parseSave(serialize(c)).career).toEqual(c);
  });

  it('continues a finished season from before the playoffs', () => {
    let c = fresh();
    for (let i = 0; i < 4; i++) c = commit(c, nextFixture(c)!.id, playedMatch(matchConfig(c, 20)));
    const { decisions, ...rest } = c;
    const reports = c.reports.map(({ duel, trust, tasks, ...r }) => r);
    const old = { ...rest, reports, version: 1, fixtures: c.fixtures.filter((f) => !f.stage) };
    const loaded = parseSave(JSON.stringify(old)).career!;
    expect(loaded.fixtures).toEqual(c.fixtures);
    expect(['semi', 'qualifier']).toContain(nextFixture(loaded)!.stage);
    expect(parseSave('{"version":1}').problem).toMatch(/gültiger/);
  });

  it('keeps the decisions of the four-chapter story and drops the old wording of tasks', () => {
    let c = fresh();
    for (let i = 0; i < 2; i++) c = commit(c, nextFixture(c)!.id, playedMatch(matchConfig(c, 20)));
    const { decisions, ...rest } = c;
    const one = parseSave(JSON.stringify({ ...rest, version: 1, choices: { 1: 'quiet', 2: 'team', 3: 'silent' } })).career!;
    expect(one.decisions).toEqual({ day1: 'quiet', day2: 'team', day3: 'silent' });
    expect(one.reports[0].tasks).toHaveLength(3);
    const reports = c.reports.map((r) => ({ ...r, tasks: [{ label: 'Keine Strafe', done: true }] }));
    const two = parseSave(JSON.stringify({ ...c, version: 2, strain: 8, reports })).career!;
    expect(two.reports[0].tasks).toBeUndefined();
    expect(parseSave(serialize(two)).career).toEqual(two);
    expect(parseSave(JSON.stringify({ ...c, decisions: { day1: 5 } })).career).toBeNull();
  });

  it('keeps player and manager careers apart', () => {
    const store = memory();
    storeCareer(store, fresh('player'));
    const manager = fresh('manager');
    storeCareer(store, { ...manager, budget: 1234, office: { ...manager.office!, opening: 1234 } });
    expect(loadCareer(store, 'player').career!.budget).not.toBe(1234);
    expect(loadCareer(store, 'manager').career!.budget).toBe(1234);
  });

  it.each([
    ['not JSON', 'hello'],
    ['an empty object', '{}'],
    ['another version', JSON.stringify({ ...fresh(), version: 99 })],
    ['a lineup with an unknown player', JSON.stringify({ ...fresh(), lineup: ['x', 'h-2', 'h-3', 'h-4', 'h-5', 'h-6'] })],
    ['a player twice in the lineup', JSON.stringify({ ...fresh(), lineup: ['h-2', 'h-2', 'h-3', 'h-4', 'h-5', 'h-6'] })],
    ['a season without the next match', JSON.stringify({ ...fresh(), fixtures: [] })],
    ['a number as text', JSON.stringify({ ...fresh(), budget: '5' })],
    ['markup in a name', serialize(fresh()).replace('J. Almsteiner', '<img src=x onerror=alert(1)>')],
  ])('rejects %s', (_, text) => {
    const result = parseSave(text);
    expect(result.career).toBeNull();
    expect(result.problem).toBeTruthy();
  });

  it('rejects results that contradict each other', () => {
    let c = fresh();
    for (let i = 0; i < 2; i++) c = commit(c, nextFixture(c)!.id, playedMatch(matchConfig(c, 20)));
    expect(parseSave(serialize(c)).career).toEqual(c);
    const [first, ...others] = c.reports;
    const broken: object[] = [
      { reports: others }, { reports: [first, first] }, { reports: [{ ...first, us: first.us + 1 }, ...others] },
      { matchday: 1 }, { matchday: 2.5 }, { matchday: 1e9 }, { trust: 500 }, { form: -1 }, { sore: 1e6 }, { budget: 1e300 },
      { playing: first.fixtureId }, { fixtures: [...c.fixtures, c.fixtures[0]] },
      { squad: c.squad.map((p) => ({ ...p, skills: { ...p.skills, skating: 1e9 } })) },
      { decisions: { '<b>': 'x' } },
    ];
    for (const part of broken) expect(parseSave(JSON.stringify({ ...c, ...part })).career, JSON.stringify(part).slice(0, 60)).toBeNull();
  });

  it('keeps what an import replaces, and replaces nothing without room for that', () => {
    const store = memory();
    const old = { ...fresh(), seed: 1 }, next = { ...fresh(), seed: 2 };
    storeCareer(store, old);
    expect(loadBackup(store, 'player')).toBeNull();
    expect(replaceCareer(store, next, old)).toBe(true);
    expect(loadCareer(store, 'player').career).toEqual(next);
    expect(loadBackup(store, 'player')).toEqual(old);
    const full: Store = { getItem: store.getItem, setItem: (k, v) => { if (k === backupKey('player')) throw Error('full'); store.setItem(k, v); } };
    expect(replaceCareer(full, old, next)).toBe(false);
    expect(loadCareer(store, 'player').career).toEqual(next);
  });

  it('reports a damaged slot without touching it', () => {
    const store = memory();
    store.setItem('t-scr.career.player.v1', '{"broken"');
    const loaded = loadCareer(store, 'player');
    expect(loaded.career).toBeNull();
    expect(loaded.problem).toBeTruthy();
    expect(store.data.get('t-scr.career.player.v1')).toBe('{"broken"');
  });

  it('says nothing about an empty slot', () => {
    expect(loadCareer(memory(), 'manager')).toEqual({ career: null });
  });
});
