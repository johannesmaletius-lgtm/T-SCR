import { describe, expect, it } from 'vitest';
import { skaterById, step } from '../src/sim/match';
import { emptyNet } from '../src/sim/pulled';
import { attackDir } from '../src/sim/state';
import { faceoffTaker } from '../src/sim/stoppage';
import type { MatchState, TeamId } from '../src/sim/types';
import { cmd, eventsOf, givePuck, newMatch, place, stepFor } from './helpers';

const ME = 'h-christopher';
const skatersOf = (m: MatchState, team: TeamId) => m.skaters.filter((s) => s.team === team && s.onIce && s.role !== 'G');
const goalie = (m: MatchState, team: TeamId) => m.skaters.find((s) => s.team === team && s.role === 'G')!;

/** Late in the last period, one behind, our centre has the puck in their half. */
function late(over: { score?: [number, number]; clock?: number; period?: number } = {}) {
  const m = newMatch({ periodSeconds: 180 });
  while (m.phase !== 'play') step(m, cmd());
  m.period = over.period ?? 3;
  m.score = over.score ?? [1, 2];
  m.clock = over.clock ?? 30;
  const carrier = skatersOf(m, 0).find((s) => s.id !== ME)!;
  for (const s of skatersOf(m, 1)) place(m, s.id, -15 * attackDir(m, 0), 8);
  place(m, carrier.id, 6 * attackDir(m, 0), 0);
  givePuck(m, carrier.id);
  step(m, cmd());
  return m;
}

describe('pulled goalie', () => {
  it('brings a fourth skater when we are behind late in the last period', () => {
    const m = late();
    expect(goalie(m, 0).onIce).toBe(false);
    expect(goalie(m, 1).onIce).toBe(true);
    expect(skatersOf(m, 0)).toHaveLength(4);
    expect(emptyNet(m, 0)).toBe(true);
    expect(eventsOf(m, 'goalieOut')).toHaveLength(1);
  });

  it.each([
    ['too early', { clock: 80 }],
    ['level', { score: [2, 2] as [number, number] }],
    ['ahead', { score: [3, 2] as [number, number] }],
    ['hopelessly behind', { score: [0, 4] as [number, number] }],
    ['not the last period', { period: 2 }],
    ['overtime', { period: 4 }],
  ])('stays in when it is %s', (_, over) => {
    expect(goalie(late(over), 0).onIce).toBe(true);
  });

  it('puts Christopher on if he was sitting', () => {
    const m = newMatch({ periodSeconds: 180 });
    while (m.phase !== 'play') step(m, cmd());
    const me = skaterById(m, ME);
    const mate = m.skaters.find((s) => s.team === 0 && s.role === me.role && s.id !== ME)!;
    me.onIce = false;
    mate.onIce = true;
    for (const s of m.skaters) if (s.team === 0 && s.line !== null) s.onIce = s.line === mate.line;
    m.teams[0].line = mate.line!;
    Object.assign(m, { period: 3, score: [1, 2], clock: 30 });
    const carrier = skatersOf(m, 0)[0];
    place(m, carrier.id, 6, 0);
    givePuck(m, carrier.id);
    step(m, cmd());
    expect(me.onIce).toBe(true);
  });

  it('sends him back with the next faceoff once we are level', () => {
    const m = late();
    m.score = [2, 2];
    m.phase = 'goal';
    m.timer = 0.01;
    stepFor(m, 0.1);
    expect(goalie(m, 0).onIce).toBe(true);
    expect(skatersOf(m, 0)).toHaveLength(3);
    expect(new Set(skatersOf(m, 0).map((s) => s.role)).size).toBe(3);
  });

  it('gives every skater his own place at a faceoff', () => {
    const m = late();
    m.phase = 'goal';
    m.timer = 0.01;
    stepFor(m, 0.1);
    expect(goalie(m, 0).onIce).toBe(false);
    const all = m.skaters.filter((s) => s.onIce);
    for (const a of all) for (const b of all) if (a !== b) expect(Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z)).toBeGreaterThan(0.9);
  });

  it('leaves the draw to the centre of the line, also when the fourth man is a centre', () => {
    const m = late();
    const extra = m.skaters.find((s) => s.team === 0 && s.onIce && s.line !== null && s.line !== m.teams[0].line)!;
    extra.onIce = false;
    m.skaters.find((s) => s.team === 0 && s.role === 'C' && s.line === extra.line)!.onIce = true;
    m.skaters.reverse(); // whatever the order of the list
    expect(faceoffTaker(m, 0)!.line).toBe(m.teams[0].line);
  });

  it('survives line changes and penalties: never more than four, never two goalies missing for long', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const m = newMatch({ seed, periodSeconds: 120, autoplay: true, decisive: true });
      while (m.phase !== 'final' && m.tick < 60 * 60 * 14) {
        step(m, cmd());
        for (const team of [0, 1] as TeamId[]) {
          const n = skatersOf(m, team).length;
          const full = m.teams[team].box ? 2 : 3;
          expect(n).toBeGreaterThanOrEqual(full);
          expect(n).toBeLessThanOrEqual(emptyNet(m, team) ? 4 : 3);
        }
      }
      expect(m.phase).toBe('final');
    }
  });

  it('makes opponents shoot at the empty net from far away', () => {
    let goals = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const m = newMatch({ seed, periodSeconds: 180 });
      while (m.phase !== 'play') step(m, cmd());
      Object.assign(m, { period: 3, score: [1, 2], clock: 30 });
      goalie(m, 0).onIce = false;
      const foe = skatersOf(m, 1)[0];
      for (const s of skatersOf(m, 0)) place(m, s.id, 12, 9);
      place(m, foe.id, 2, 0, Math.PI);
      givePuck(m, foe.id);
      stepFor(m, 4);
      goals += m.score[1] - 2;
    }
    expect(goals).toBeGreaterThanOrEqual(8);
  });
});
