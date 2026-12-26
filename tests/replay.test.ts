import { describe, expect, it } from 'vitest';
import { Recorder } from '../src/render/replay';
import { step } from '../src/sim/match';
import { cmd, newMatch } from './helpers';

/** Runs a CPU match until a goal has been celebrated for a moment. */
function untilGoal(recorder: Recorder) {
  const m = newMatch({ autoplay: true, periodSeconds: 600 });
  while (!(m.phase === 'goal' && m.timer < 0.05)) {
    step(m, cmd());
    recorder.record(m);
  }
  return m;
}

describe('replay', () => {
  it('shows the seconds before the goal and the puck crossing the line', () => {
    const recorder = new Recorder();
    const m = untilGoal(recorder);
    const before = JSON.stringify(m.puck);
    const frames = recorder.cut(m)!;
    expect(frames.length).toBeGreaterThan(60);
    expect(frames.length).toBeLessThanOrEqual(165);
    expect(Math.abs(frames[0].puck.pos.x)).toBeLessThan(26);
    expect(frames.some((f) => Math.abs(f.puck.pos.x) > 26)).toBe(true);
    for (let i = 1; i < frames.length; i++) expect(frames[i].tick - frames[i - 1].tick).toBe(1);
    frames[0].puck.pos.x = 99;
    expect(JSON.stringify(m.puck)).toBe(before);
  });

  it('has nothing to show right after a faceoff or a reset', () => {
    const recorder = new Recorder();
    const m = newMatch();
    recorder.record(m);
    expect(recorder.cut(m)).toBeNull();
    const scored = untilGoal(recorder);
    recorder.reset();
    expect(recorder.cut(scored)).toBeNull();
  });
});
