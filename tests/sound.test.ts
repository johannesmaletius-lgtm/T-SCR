import { describe, expect, it } from 'vitest';
import { cueFor } from '../src/audio/cues';
import type { EventType, MatchEvent } from '../src/sim/types';

const event = (type: EventType, team: 0 | 1 = 0): MatchEvent => ({ id: 1, time: 0, period: 1, type, team, pos: { x: 0, z: 0 } });

describe('sound cues', () => {
  it('gives every hit of the puck and every call of the referee a sound', () => {
    const heard = (['pass', 'shot', 'save', 'check', 'takeaway', 'faceoff', 'whistle', 'periodEnd', 'matchEnd'] as const).map((t) => cueFor(event(t)));
    expect(heard).toEqual(['stick', 'shot', 'save', 'hit', 'stick', 'stick', 'whistle', 'horn', 'horn']);
  });

  it('cheers our goals and groans at theirs', () => {
    expect(cueFor(event('goal', 0))).toBe('goal');
    expect(cueFor(event('goal', 1))).toBe('against');
  });

  it('stays quiet for bookkeeping entries', () => {
    for (const type of ['shiftStart', 'shiftEnd', 'passComplete', 'interception', 'call'] as const) {
      expect(cueFor(event(type))).toBeNull();
    }
  });
});
