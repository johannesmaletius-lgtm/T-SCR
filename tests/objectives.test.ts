import { describe, expect, it } from 'vitest';
import { taskNames, tasksFor } from '../src/career/objectives';
import type { EventType, MatchEvent } from '../src/sim/types';

const ME = 'h-christopher';
let id = 0;
const ev = (type: EventType, over: Partial<MatchEvent> = {}): MatchEvent => ({ id: ++id, time: id, period: 1, type, team: 0, pos: { x: 0, z: 0 }, actor: ME, ...over });
const done = (day: number, events: MatchEvent[], score: [number, number] = [0, 0]) => tasksFor(day, events, score).map((t) => t.done);

describe('tasks', () => {
  it('gives every matchday its own set, nothing is done at the start', () => {
    const sets = [1, 2, 3, 4, 5, 6].map((d) => taskNames(d).join());
    expect(new Set(sets).size).toBe(6);
    for (let d = 1; d <= 6; d++) expect(done(d, []).some(Boolean)).toBe(false);
  });

  it('ticks off a completed pass, the way back to the bench and a clean match', () => {
    const events = [ev('passComplete'), ev('shiftEnd', { seconds: 30 })];
    expect(done(1, events)).toEqual([true, true, true]);
    expect(done(1, [...events, ev('penalty')])).toEqual([true, true, false]);
  });

  it('counts up to the target and shows it', () => {
    const save = () => ev('save', { actor: 'a-g', team: 1, target: ME });
    expect(tasksFor(2, [save(), save()], [0, 0])[0]).toEqual({ label: 'Schüsse aufs Tor 2/3', done: false });
    expect(done(2, [save(), save(), save(), save()])[0]).toBe(true);
    expect(taskNames(2)[0]).toBe('Schüsse aufs Tor: 3');
  });

  it('knows who leads', () => {
    expect(done(6, [], [2, 1])[1]).toBe(true);
    expect(done(6, [], [1, 1])[1]).toBe(false);
  });
});
