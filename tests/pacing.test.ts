import { describe, expect, it } from 'vitest';
import { matchConfig, newCareer, nextFixture, commit, train } from '../src/career/career';
import { decide, sceneFor } from '../src/career/story';
import { REPLAY_SPEED } from '../src/render/replay';
import { ENTRANCE } from '../src/render/director';
import { windForward } from '../src/sim/flow';
import { createMatch, step } from '../src/sim/match';
import { idleCommand } from '../src/sim/types';

const BENCH_SPEED = 6; // as in main.ts
const REPLAY = 165 / 60 / REPLAY_SPEED;
const INTERMISSION = 14; // reading the score, Carsten's line and the tasks
const AFTER = 5; // last camera shot
const BETWEEN = 95; // report, dressing room, training, scene, decision, briefing
const FRAME = 5 * 60 + 60; // opening, creation and practice; ending and review

/** Seconds a player spends in a season, with the CPU standing in at the controls. */
function season(seed: number, pace: number) {
  let c = newCareer('player', seed, { position: 'W', number: 19, handedness: 'L' });
  let total = FRAME;
  while (nextFixture(c)) {
    c = train(decide(c, sceneFor(c)!.options[0].id)!.career, 'recovery');
    const m = createMatch({ ...matchConfig(c, pace * 60), autoplay: true });
    let seconds = ENTRANCE + AFTER + BETWEEN;
    while (m.phase !== 'final') {
      const { phase, period } = m;
      const bench = windForward(m, true, false);
      step(m, idleCommand());
      seconds += 1 / 60 / (bench ? BENCH_SPEED : 1);
      if (phase === 'play' && m.phase === 'goal') seconds += REPLAY;
      if (phase === 'intermission' && m.period !== period) seconds += INTERMISSION;
    }
    total += seconds;
    c = commit(c, nextFixture(c)!.id, m);
  }
  return total / 60;
}

describe('pacing', () => {
  it('takes about an hour at the default length', () => {
    const runs = [1, 2, 3].map((seed) => season(seed, 3));
    for (const minutes of runs) {
      expect(minutes).toBeGreaterThan(50);
      expect(minutes).toBeLessThan(70);
    }
  }, 60_000);
});
