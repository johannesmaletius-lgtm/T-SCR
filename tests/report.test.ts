import { describe, expect, it } from 'vitest';
import { coachFeedback, grades, periodTalk, playerStats } from '../src/sim/report';
import type { EventType, MatchEvent } from '../src/sim/types';

const ME = 'h-christopher';
let id = 0;
const ev = (type: EventType, over: Partial<MatchEvent> = {}): MatchEvent => ({
  id: ++id, time: id, period: 1, type, team: 0, pos: { x: 0, z: 0 }, ...over,
});

const events: MatchEvent[] = [
  ev('shot', { actor: ME }),
  ev('save', { team: 1, actor: 'a-g', target: ME }),
  ev('shot', { actor: ME }),
  ev('goal', { actor: ME, assists: ['h-2'], onIce: [ME, 'h-2', 'a-1'] }),
  ev('goal', { actor: 'h-2', assists: [ME], onIce: [ME, 'h-2', 'a-1'] }),
  ev('goal', { team: 1, actor: 'a-1', assists: [], onIce: [ME, 'a-1'] }),
  ev('pass', { actor: ME }),
  ev('pass', { actor: ME }),
  ev('pass', { actor: ME }),
  ev('pass', { actor: ME }),
  ev('passComplete', { actor: ME, target: 'h-2' }),
  ev('passComplete', { actor: ME, target: 'h-2' }),
  ev('passComplete', { actor: ME, target: 'h-2' }),
  ev('interception', { team: 1, actor: 'a-1', target: ME }),
  ev('takeaway', { actor: ME, target: 'a-1' }),
  ev('takeaway', { team: 1, actor: 'a-1', target: ME }),
  ev('check', { actor: ME, target: 'a-1', onCarrier: true }),
  ev('check', { actor: ME, target: 'a-2', onCarrier: false }),
  ev('shiftEnd', { actor: ME, seconds: 38 }),
  ev('shiftEnd', { actor: ME, seconds: 66 }),
];

describe('post-match report', () => {
  const stats = playerStats(events, ME);

  it('derives every number from the event ledger', () => {
    expect(stats).toEqual({
      goals: 1, assists: 1, shots: 2, shotsOnGoal: 2, passes: 4, passesCompleted: 3,
      takeaways: 1, turnovers: 2, checks: 2, hitsWithoutPuck: 1, penalties: 0, plusMinus: 1,
      shifts: 2, iceTime: 104, longShifts: 1, longestShift: 66,
    });
  });

  it('grades offence, defence, teamwork and discipline from 1 to 10', () => {
    const g = grades(stats);
    for (const value of Object.values(g)) {
      expect(value).toBeGreaterThanOrEqual(1);
      expect(value).toBeLessThanOrEqual(10);
    }
    const quiet = grades(playerStats([], ME));
    expect(g.offence).toBeGreaterThan(quiet.offence);
    expect(g.discipline).toBeLessThan(quiet.discipline);
  });

  it('gives concrete feedback that quotes what happened', () => {
    const text = coachFeedback(stats).join(' ');
    expect(text).toContain('3 von 4 Pässen');
    expect(text).toContain('66');
  });

  it('does not praise a player who never had the puck', () => {
    const text = coachFeedback(playerStats([], ME)).join(' ');
    expect(text).not.toMatch(/stark|gut gemacht|sehr gut/i);
  });
});

describe('the break', () => {
  it('talks about the period that just ended', () => {
    const at = (type: EventType, period: number, over: Partial<MatchEvent> = {}) => ev(type, { period, actor: ME, ...over });
    expect(periodTalk([at('goal', 1), at('pass', 2), at('passComplete', 2)], ME, 1)).toMatch(/Tor/);
    expect(periodTalk([at('goal', 1), at('pass', 2), at('passComplete', 2)], ME, 2)).toMatch(/schießen/);
    expect(periodTalk([at('check', 1, { onCarrier: false })], ME, 1)).toMatch(/ohne Scheibe/);
    expect(periodTalk([], ME, 1)).toMatch(/kein Pass/);
  });
});
