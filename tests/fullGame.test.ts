import { describe, expect, it } from 'vitest';
import { matchConfig, newCareer, commit, nextFixture, quickMatch } from '../src/career/career';
import { CLUBS, IDENTITIES } from '../src/career/data';
import { withDifficulty } from '../src/career/difficulty';
import { parseSave, serialize } from '../src/career/save';
import { createMatch, step } from '../src/sim/match';
import { endPenalty, penalise, penaltySeconds } from '../src/sim/penalties';
import { early, standsOffside } from '../src/sim/rules';
import { pullGoalies, isExtra } from '../src/sim/pulled';
import { callChange, changeAtStoppage } from '../src/sim/shifts';
import { simulateMatch } from '../src/sim/simulate';
import { activeSkaters, attackDir, skaterById } from '../src/sim/state';
import { idleCommand, type Identity, type MatchState } from '../src/sim/types';
import { dist, distToSegment } from '../src/sim/vec';
import { parseSettings } from '../src/ui/settings';
import { cmd, eventsOf, givePuck, place, playedMatch, scenario, stepFor } from './helpers';

const choice = { position: 'W' as const, number: 19, handedness: 'L' as const };
const five = (seed = 3, over = {}) => createMatch({ seed, mode: 'team', periodSeconds: 90, periods: 3, format: 5, rules: true, ...over });
const onIce = (m: MatchState, team: 0 | 1) => activeSkaters(m, team).filter((s) => s.leaving < 0);


describe('five against five', () => {
  it('puts complete lines on the ice, each place once, and changes them as a whole', () => {
    const m = five(5, { autoplay: true });
    let changes = 0;
    for (let i = 0; i < 60 * 900 && m.phase !== 'final'; i++) {
      step(m, idleCommand());
      for (const team of [0, 1] as const) {
        const list = activeSkaters(m, team);
        const { box } = m.teams[team];
        const goalie = m.skaters.some((s) => s.team === team && s.role === 'G' && s.onIce);
        expect(list.length).toBeLessThanOrEqual((box ? 4 : 5) + (goalie ? 0 : 1));
        if (goalie) expect(new Set(list.map((s) => s.slot)).size).toBe(list.length);
      }
    }
    changes = eventsOf(m, 'shiftEnd').length;
    expect(m.phase).toBe('final');
    expect(changes).toBeGreaterThan(20);
  });

  it('lines up at the dot with two wings outside and two defenders behind', () => {
    const m = five();
    for (const team of [0, 1] as const) {
      const at = (slot: number) => onIce(m, team).find((s) => s.slot === slot)!.pos;
      const dir = attackDir(m, team);
      expect(Math.sign(at(1).z)).toBe(-Math.sign(at(3).z));
      expect(Math.sign(at(2).z)).toBe(-Math.sign(at(4).z));
      for (const slot of [2, 4]) expect(at(slot).x * dir).toBeLessThan(at(0).x * dir - 2);
    }
  });

  it('is the same match with the same seed, and three against three has no trace of it', () => {
    const config = { seed: 9, mode: 'team' as const, periodSeconds: 60, periods: 3, format: 5 as const, rules: true };
    expect(simulateMatch(config).events).toEqual(simulateMatch(config).events);
    const small = simulateMatch({ ...config, format: undefined, rules: undefined });
    expect(small.skaters).toHaveLength(14);
    expect(eventsOf(small, 'offside').length + eventsOf(small, 'icing').length).toBe(0);
    expect(simulateMatch(config).skaters).toHaveLength(22);
  });

  it('keeps a long shot and a straight run beatable but never certain', () => {
    const rate = (from: { x: number; z: number }, aim: number) => {
      let goals = 0;
      for (let seed = 1; seed <= 60; seed++) {
        const m = five(seed, { mode: 'player' });
        scenario(m, ['h-christopher', 'a-g']);
        place(m, 'h-christopher', from.x, from.z, Math.atan2(-from.z, 26 - from.x));
        givePuck(m, 'h-christopher');
        stepFor(m, 0.5, cmd({ shoot: true }));
        stepFor(m, 1.2, cmd({ move: { x: 0, z: aim } }));
        goals += m.score[0];
      }
      return goals / 60;
    };
    for (const [x, z, aim] of [[9, 0, 1], [18, 0, 1], [19, 6, -1], [22, 2, -1]]) expect(rate({ x, z }, aim)).toBeLessThan(0.75);
    expect(rate({ x: 18, z: 0 }, 1)).toBeGreaterThan(0.02);
  });
});

describe('offside', () => {
  const setup = () => {
    const m = five(4, { mode: 'player' });
    scenario(m, ['h-christopher', 'h-g', 'a-g', onIce(m, 0).find((s) => s.role === 'D')!.id]);
    const mate = activeSkaters(m, 0).find((s) => s.id !== 'h-christopher')!;
    return { m, mate };
  };

  it('is called when the puck is carried in behind a team mate', () => {
    const { m, mate } = setup();
    place(m, 'h-christopher', 5, 0);
    givePuck(m, 'h-christopher');
    for (let i = 0; i < 90 && m.phase === 'play'; i++) {
      place(m, mate.id, 14, -6);
      step(m, cmd({ move: { x: 1, z: 0 } }));
    }
    expect(eventsOf(m, 'offside')[0]).toMatchObject({ team: 0, actor: mate.id });
    expect(m.phase).toBe('faceoff');
    expect(Math.abs(m.spot.x)).toBeLessThan(7.14); // outside the zone
  });

  it('is not called when everybody enters behind the puck', () => {
    const { m, mate } = setup();
    place(m, 'h-christopher', 5, 0);
    givePuck(m, 'h-christopher');
    for (let i = 0; i < 70; i++) {
      place(m, mate.id, -4, -6);
      step(m, cmd({ move: { x: 1, z: 0 } }));
    }
    expect(eventsOf(m, 'offside')).toHaveLength(0);
  });

  it('waits after a pass and lets play go on once everybody is back out', () => {
    const { m, mate } = setup();
    place(m, 'h-christopher', 12, 5);
    place(m, mate.id, -2, 0);
    m.puck.owner = null;
    m.puck.pos = { x: 6, z: -8 };
    m.puck.vel = { x: 8, z: 0 };
    m.puck.lastTouch = mate.id;
    expect(standsOffside(m, skaterById(m, 'h-christopher'))).toBe(true); // the hint is on before the call
    stepFor(m, 0.4);
    expect(m.offside).toBe(0);
    expect(m.phase).toBe('play');
    place(m, 'h-christopher', 5, 5);
    place(m, mate.id, 4, 0);
    step(m, idleCommand());
    expect(m.offside).toBeNull();
    expect(early(m, 0)).toHaveLength(0);
    expect(eventsOf(m, 'offside')).toHaveLength(0);
  });

  it('does not exist in the quick game', () => {
    const m = createMatch({ seed: 4, mode: 'player', periodSeconds: 90, periods: 3 });
    const mate = activeSkaters(m, 0).find((s) => s.id !== 'h-christopher')!;
    scenario(m, ['h-christopher', mate.id, 'a-g']);
    place(m, 'h-christopher', 5, 0);
    givePuck(m, 'h-christopher');
    for (let i = 0; i < 60; i++) {
      place(m, mate.id, 14, -6);
      step(m, cmd({ move: { x: 1, z: 0 } }));
    }
    expect(eventsOf(m, 'offside')).toHaveLength(0);
  });
});

describe('icing', () => {
  const launch = (x: number, chaser: number, short = false) => {
    const m = five(4, { mode: 'player' });
    const foe = onIce(m, 1).find((s) => s.role === 'D')!;
    const box = onIce(m, 0).find((s) => s.role === 'C')!;
    scenario(m, ['h-christopher', foe.id]);
    if (short) m.teams[0].box = { id: box.id, role: 'C', left: 20 };
    place(m, 'h-christopher', x, 9);
    place(m, foe.id, chaser, 9);
    m.puck.pos = { x: 20, z: 10 };
    m.puck.vel = { x: 16, z: 0 };
    m.puck.owner = null;
    m.puck.lastTouch = 'h-christopher';
    m.sent = { id: 'h-christopher', team: 0 };
    for (let i = 0; i < 60 && m.phase === 'play'; i++) step(m, idleCommand());
    return m;
  };

  it('brings the faceoff back to the own end when a defender gets there first', () => {
    const m = launch(-10, 12);
    expect(eventsOf(m, 'icing')[0]).toMatchObject({ team: 0, actor: 'h-christopher' });
    expect(m.spot).toMatchObject({ x: -20, z: 7 });
  });

  it('is waved off when the own skater is closer, and for a short-handed team', () => {
    expect(eventsOf(launch(16, -10), 'icing')).toHaveLength(0);
    expect(eventsOf(launch(-10, 12, true), 'icing')).toHaveLength(0);
  });

  it('only counts pucks from the own half', () => {
    const m = five(4, { mode: 'player' });
    scenario(m, ['h-christopher']);
    place(m, 'h-christopher', 3, 9);
    givePuck(m, 'h-christopher');
    step(m, cmd({ pass: true, move: { x: 1, z: 0 } }));
    expect(m.sent).toBeNull();
    place(m, 'h-christopher', -3, 9);
    givePuck(m, 'h-christopher');
    m.skaters.find((s) => s.id === 'h-christopher')!.pickupLock = 0;
    step(m, cmd({ pass: true, move: { x: 1, z: 0 } }));
    expect(m.sent).toEqual({ id: 'h-christopher', team: 0 });
  });
});

describe('a man more', () => {
  it.each([3, 5] as const)('returns exactly the missing place in %i against %i', (format) => {
    for (const slot of format === 5 ? [0, 1, 2, 3, 4] : [0, 1, 2]) {
      const m = createMatch({ seed: 6, mode: 'team', periodSeconds: 120, periods: 3, format, rules: format === 5, autoplay: true });
      while (m.phase !== 'play') step(m, idleCommand());
      const bad = activeSkaters(m, 1).find((s) => s.slot === slot)!;
      m.foul = { actor: bad.id, target: 'h-christopher', reason: 'behind', z: 1 };
      expect(penalise(m)).toBe(true);
      expect(activeSkaters(m, 1)).toHaveLength(format - 1);
      expect(m.teams[1].box!.left).toBe(penaltySeconds(m));
      endPenalty(m, 1);
      const back = activeSkaters(m, 1);
      expect(back).toHaveLength(format);
      expect(new Set(back.map((s) => s.slot)).size).toBe(format);
    }
  });

  it.each([3, 5] as const)('gives the power play clearly more shots in %i against %i', (format) => {
    const shots = [0, 0];
    for (let seed = 1; seed <= 40; seed++) {
      const m = createMatch({ seed, mode: 'team', periodSeconds: 180, periods: 3, format, rules: format === 5, autoplay: true });
      while (m.phase !== 'play') step(m, idleCommand());
      m.foul = { actor: activeSkaters(m, 1)[seed % format].id, target: 'h-christopher', reason: 'behind', z: 1 };
      penalise(m);
      const from = m.events.length;
      for (let i = 0; i < 60 * 80 && m.teams[1].box; i++) step(m, idleCommand());
      for (const e of m.events.slice(from)) if (e.type === 'shot') shots[e.team]++;
    }
    expect(shots[0]).toBeGreaterThan(shots[1] * 1.8);
  });
});

describe('play identities', () => {
  it('belong to every club and more than one kind is met in the first season', () => {
    for (const c of CLUBS) expect(IDENTITIES[c.identity].answer.length).toBeGreaterThan(10);
    const met = new Set(['NOR', 'TAL', 'STE', 'MOR'].map((id) => CLUBS.find((c) => c.id === id)!.identity));
    expect(met.size).toBe(4);
  });

  /** Averages a value over the ticks of a few equal matches. */
  const watch = (identity: Identity, value: (m: MatchState) => number | null, format: 3 | 5 = 3) => {
    let sum = 0;
    let n = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const m = createMatch({ seed, mode: 'team', periodSeconds: 90, periods: 2, autoplay: true, identities: ['balanced', identity], format, rules: format === 5 });
      while (m.phase !== 'final') {
        step(m, idleCommand());
        const v = m.phase === 'play' ? value(m) : null;
        if (v !== null) {
          sum += v;
          n++;
        }
      }
    }
    return sum / n;
  };
  const deep = (m: MatchState, limit: number) => {
    const o = m.puck.owner ? skaterById(m, m.puck.owner) : null;
    return o?.team === 0 && o.role !== 'G' && m.puck.pos.x * attackDir(m, 1) > limit;
  };

  it.each([3, 5] as const)('takes the first pass away when forechecking (%i)', (format) => {
    // How far the best placed man besides the presser is from the line to the closest receiver.
    const lane = (m: MatchState) => {
      if (!deep(m, 17)) return null;
      const carrier = skaterById(m, m.puck.owner!);
      const mates = onIce(m, 0).filter((s) => s !== carrier).sort((a, b) => dist(a.pos, carrier.pos) - dist(b.pos, carrier.pos));
      const rest = onIce(m, 1).sort((a, b) => dist(a.pos, carrier.pos) - dist(b.pos, carrier.pos)).slice(1);
      return mates.length && rest.length ? Math.min(...rest.map((s) => distToSegment(s.pos, carrier.pos, mates[0].pos))) : null;
    };
    expect(watch('forecheck', lane, format)).toBeLessThan(watch('balanced', lane, format) - 0.3);
  });

  it('leaves somebody up front when countering', () => {
    const furthest = (m: MatchState) => {
      const o = m.puck.owner ? skaterById(m, m.puck.owner) : null;
      return o?.team === 0 && m.puck.pos.x * attackDir(m, 0) > 10 ? Math.max(...onIce(m, 1).map((s) => s.pos.x * attackDir(m, 1))) : null;
    };
    expect(watch('counter', furthest)).toBeGreaterThan(watch('balanced', furthest) + 3);
  });

  it('keeps a trapping team behind the puck in the full game', () => {
    const depth = (m: MatchState) => (deep(m, 13) ? onIce(m, 1).reduce((a, s) => a + s.pos.x * attackDir(m, 1), 0) / Math.max(1, onIce(m, 1).length) : null);
    expect(watch('trap', depth, 5)).toBeLessThan(watch('balanced', depth, 5) - 1);
  });

  it('changes nothing about strength: the skills of a club stay the ones in its data', () => {
    const c = newCareer('player', 5, choice);
    const { squads, identities } = matchConfig(c, 120);
    const foe = CLUBS.find((x) => squads![1].goalie.name === x.players[6])!;
    expect(identities![1]).toBe(foe.identity);
    expect(squads![1].lines[0][1].skills).toEqual(foe.skills);
  });
});

describe('careers and settings', () => {
  it('keeps old careers and settings at three against three', () => {
    const c = newCareer('player', 5, choice);
    expect(c.format).toBeUndefined();
    expect(matchConfig(c, 120).format).toBeUndefined();
    expect(matchConfig(c, 120).rules).toBeUndefined();
    expect(parseSave(serialize(c)).career).toEqual(c);
    expect(parseSettings('{}').format).toBe(3);
    expect(parseSettings('{"format":5}').format).toBe(5);
    expect(parseSettings('{"format":7}').format).toBe(3);
  });

  it('plays and saves a career of five against five for both modes', () => {
    for (const mode of ['player', 'manager'] as const) {
      let c = newCareer(mode, 8, { ...choice, number: 61 }, 5);
      expect(parseSave(serialize(c)).career).toEqual(c);
      const config = withDifficulty(matchConfig(c, 45), 'schwer');
      expect(config).toMatchObject({ format: 5, rules: true });
      for (const squad of config.squads!) {
        for (const line of squad.lines) expect(line).toHaveLength(5);
        const all = [...squad.lines.flat(), squad.goalie];
        expect(new Set(all.map((p) => p.id)).size).toBe(11);
        expect(new Set(all.map((p) => p.number)).size).toBe(11);
      }
      c = commit(c, nextFixture(c)!.id, playedMatch(config));
      expect(c.reports).toHaveLength(1);
      expect(c.format).toBe(5);
      expect(parseSave(serialize(c)).career).toEqual(c);
    }
    expect(parseSave(serialize({ ...newCareer('player', 1, choice), format: 4 as never })).career).toBeNull();
    expect(quickMatch(1, choice, 60, 5).config.format).toBe(5);
  });

  it('gets harder with the difficulty', () => {
    const c = newCareer('player', 5, choice, 5);
    const skill = (d: 'leicht' | 'normal' | 'schwer') => withDifficulty(matchConfig(c, 60), d).squads![1].lines[0][4].skills.skating;
    expect(skill('leicht')).toBeLessThan(skill('normal'));
    expect(skill('normal')).toBeLessThan(skill('schwer'));
  });
});


describe('rules at exact crossing ticks', () => {
  it('calls icing even when a defender can collect the puck in the crossing tick', () => {
    const m = five(4, { mode: 'player' });
    const foe = onIce(m, 1).find(s => s.role === 'D')!;
    scenario(m, ['h-christopher', foe.id]);
    place(m, 'h-christopher', -3, 3);
    place(m, foe.id, 26.25, 3, Math.PI);
    Object.assign(m.puck, { owner: null, pos: { x: 26.02, z: 3 }, vel: { x: 12, z: 0 }, lastTouch: 'h-christopher' });
    m.sent = { id: 'h-christopher', team: 0 };
    m.lastX = 26.02;
    step(m, idleCommand());
    expect(eventsOf(m, 'icing')).toHaveLength(1);
    expect(m.phase).toBe('faceoff');
    expect(m.spot.x).toBe(-20);
  });
  it.each([12, 5])('checks delayed offside before a shot enters the net, teammate at %s', x => {
    const m = five(4, { mode: 'player' });
    const mate = onIce(m, 0).find(s => s.role === 'D')!;
    scenario(m, ['h-christopher', mate.id]);
    place(m, 'h-christopher', x, 5);
    place(m, mate.id, 0, -5);
    Object.assign(m.puck, { owner: null, pos: { x: 25.95, z: 0 }, vel: { x: 15, z: 0 }, lastTouch: mate.id, shooter: mate.id });
    m.lastX = 25.95;
    m.offside = 0;
    step(m, idleCommand());
    expect(m.score[0]).toBe(x === 12 ? 0 : 1);
    expect(eventsOf(m, 'offside')).toHaveLength(x === 12 ? 1 : 0);
    expect(m.phase).toBe(x === 12 ? 'faceoff' : 'goal');
  });
  it('detects an early teammate receiving a pass in the blue-line crossing tick', () => {
    const m = five(4, { mode: 'player' });
    const mate = onIce(m, 0).find(s => s.role === 'D')!;
    scenario(m, ['h-christopher', mate.id]);
    place(m, 'h-christopher', 0, -5);
    place(m, mate.id, 7.8, 5);
    Object.assign(m.puck, { owner: null, pos: { x: 7.06, z: 5 }, vel: { x: 12, z: 0 }, intended: mate.id, lastTouch: 'h-christopher', passFrom: 'h-christopher' });
    m.lastX=7.06;
    step(m, idleCommand());
    expect(eventsOf(m, 'offside')).toHaveLength(1);
    expect(eventsOf(m, 'passComplete')).toHaveLength(0);
    expect(m.phase).toBe('faceoff');
  });
});


it.each([3,5] as const)('punishes an empty-net skater and restores the correct slot across line change (%i)', format => {
  for (const change of [false,true]) for (const extraOffender of [false,true]) {
    const m = createMatch({seed:6, mode:'team', periodSeconds:120, periods:3, format, rules:format===5, autoplay:true});
    m.period=3; m.clock=10; m.score=[0,1];
    givePuck(m, activeSkaters(m,0)[0].id); m.puck.pos={x:0,z:0};
    pullGoalies(m);
    expect(activeSkaters(m,0)).toHaveLength(format+1);
    const extra=activeSkaters(m,0).find(s=>isExtra(m,s))!;
    const offender=extraOffender ? extra : activeSkaters(m,0).find(s=>s.id!==extra.id&&s.slot===extra.slot)!;
    if(change)callChange(m,0);
    m.foul={actor:offender.id,target:activeSkaters(m,1)[0].id,reason:'behind',z:1};
    expect(penalise(m)).toBe(true);
    expect(m.skaters.find(s=>s.team===0&&s.role==='G')!.onIce).toBe(true);
    expect(activeSkaters(m,0)).toHaveLength(format-1);
    expect(activeSkaters(m,0).some(s=>s.slot===extra.slot)).toBe(false);
    expect(offender.onIce).toBe(false);
    callChange(m,0); changeAtStoppage(m);
    expect(activeSkaters(m,0)).toHaveLength(format-1);
    expect(offender.onIce).toBe(false);
    endPenalty(m,0);
    const back=activeSkaters(m,0);
    expect(back).toHaveLength(format);
    expect(new Set(back.map(s=>s.slot)).size).toBe(format);
    expect(back.find(s=>s.slot===extra.slot)?.line).toBe(m.teams[0].line);
  }
});
