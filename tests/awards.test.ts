import { describe, expect, it } from 'vitest';
import { AWARDS, awardsFor, seasonAwards, shootoutAwards, starsOf } from '../src/career/awards';
import { grant, newProfile, parseProfile } from '../src/career/profile';
import { createShootout } from '../src/sim/shootout';
import type { MatchEvent, MatchState } from '../src/sim/types';
import { newMatch } from './helpers';

const ME = 'h-christopher';
let ids = 0;
const event = (type: MatchEvent['type'], team: 0 | 1, over: Partial<MatchEvent> = {}): MatchEvent => ({ id: ids++, time: ids, period: 1, type, team, pos: { x: 0, z: 0 }, ...over });
const goal = (team: 0 | 1, actor: string, over: Partial<MatchEvent> = {}) => event('goal', team, { actor, onIce: [actor], ...over });

/** A finished match with exactly these entries; the score follows from the goals. */
function finished(events: MatchEvent[], over: Partial<MatchState> = {}): MatchState {
  const m = newMatch();
  const count = (team: number) => events.filter((e) => e.type === 'goal' && e.team === team).length;
  return Object.assign(m, { phase: 'final', events, score: [count(0), count(1)] }, over);
}

const foe = () => newMatch().skaters.find((s) => s.team === 1 && s.role !== 'G')!.id;
const goalieOf = (team: number) => newMatch().skaters.find((s) => s.team === team && s.role === 'G')!.id;

describe('awards', () => {
  it('have their own names and all pay', () => {
    expect(new Set(AWARDS.map((a) => a.id)).size).toBe(AWARDS.length);
    expect(AWARDS.every((a) => a.money > 0 && a.how)).toBe(true);
  });

  it('count what Christopher did, not what a team mate did', () => {
    const mate = newMatch().skaters.find((s) => s.team === 0 && s.id !== ME && s.role !== 'G')!.id;
    expect(awardsFor(finished([goal(0, mate)]))).not.toContain('goal');
    expect(awardsFor(finished([goal(0, ME)]))).toContain('goal');
  });

  it('see a hat-trick, a one-timer and a goal in overtime', () => {
    expect(awardsFor(finished([goal(0, ME), goal(0, ME)]))).not.toContain('hattrick');
    expect(awardsFor(finished([goal(0, ME), goal(0, ME), goal(0, ME)]))).toContain('hattrick');
    expect(awardsFor(finished([goal(0, ME, { oneTimer: true })]))).toContain('oneTimer');
    expect(awardsFor(finished([goal(0, ME, { period: 4 })], { period: 4 }))).toContain('overtime');
  });

  it('see a win after being two behind, and only then', () => {
    const f = foe();
    const down = [goal(1, f), goal(1, f)];
    expect(awardsFor(finished([...down, goal(0, ME), goal(0, ME), goal(0, ME)]))).toContain('comeback');
    expect(awardsFor(finished([...down, goal(0, ME)]))).not.toContain('comeback');
    expect(awardsFor(finished([goal(0, ME), goal(1, f), goal(0, ME)]))).not.toContain('comeback');
  });

  it('see a clean sheet, a fair win and a win against strong opponents', () => {
    const m = finished([goal(0, ME)]);
    expect(awardsFor(m)).toEqual(expect.arrayContaining(['shutout', 'fair']));
    expect(awardsFor(m)).not.toContain('hard');
    expect(awardsFor(m, 'schwer')).toContain('hard');
    expect(awardsFor(finished([goal(0, ME), event('penalty', 0, { actor: ME })]))).not.toContain('fair');
  });

  it('give nothing for an unfinished match', () => {
    expect(awardsFor(finished([goal(0, ME)], { phase: 'play' }))).toEqual([]);
  });

  it('look at the shootout and at the season', () => {
    const s = createShootout({ seed: 3 });
    expect(shootoutAwards(s)).toEqual([]);
    Object.assign(s, { winner: 0, results: [[true, true, true], [false, false, false]] });
    expect(shootoutAwards(s)).toEqual(['shootout', 'wall']);
    s.results[1] = [true, false, false, false];
    expect(shootoutAwards(s)).toEqual(['shootout']);
    expect(seasonAwards(79.9, false)).toEqual([]);
    expect(seasonAwards(80, true)).toEqual(['champion', 'overall80']);
  });
});

describe('awards in the profile', () => {
  it('are paid once', () => {
    const first = grant(newProfile(), ['goal', 'fair']);
    const sum = AWARDS.filter((a) => a.id === 'goal' || a.id === 'fair').reduce((n, a) => n + a.money, 0);
    expect(first.profile.money).toBe(sum);
    expect(first.fresh.map((a) => a.id).sort()).toEqual(['fair', 'goal']);
    const again = grant(first.profile, ['goal', 'nope']);
    expect(again.profile).toBe(first.profile);
    expect(again.fresh).toEqual([]);
  });

  it('survive a reload, and an old profile starts with none', () => {
    const { profile } = grant(newProfile(), ['goal']);
    expect(parseProfile(JSON.stringify(profile))).toEqual(profile);
    expect(parseProfile('{"version":1,"money":70,"owned":["heim"],"worn":"heim","best":60}').awards).toEqual([]);
    expect(parseProfile('{"version":1,"money":70,"awards":["goal","nope",3,"goal"]}').awards).toEqual(['goal']);
  });
});

describe('three stars', () => {
  it('puts the scorer first and names the club and the reason', () => {
    const stars = starsOf(finished([goal(0, ME), goal(0, ME), goal(1, foe())]));
    expect(stars).toHaveLength(3);
    expect(stars[0]).toMatchObject({ id: ME, team: 0, why: '2 Tore' });
    expect(new Set(stars.map((s) => s.id)).size).toBe(3);
  });

  it('honours a goalie who stood on his head', () => {
    const g = goalieOf(1);
    const saves = Array.from({ length: 30 }, () => event('save', 1, { actor: g, target: ME }));
    expect(starsOf(finished([...saves, goal(1, foe())]))[0]).toMatchObject({ id: g, why: '30 Paraden' });
  });
});
