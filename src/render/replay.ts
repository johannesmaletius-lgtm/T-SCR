import type { MatchState, Phase, Skater } from '../sim/types';

const LENGTH = 200; // ticks kept: a good three seconds
export const REPLAY_SPEED = 0.42;
const SHOWN = 135; // ticks shown before the puck crosses the line
const AFTER = 30; // and after it

type Frame = Pick<MatchState, 'tick' | 'timer' | 'period' | 'clock'> & { phase: Phase; skaters: Skater[]; puck: MatchState['puck'] };

const copy = (m: MatchState): Frame => ({
  tick: m.tick, timer: m.timer, period: m.period, clock: m.clock, phase: m.phase,
  skaters: m.skaters.map((s) => ({ ...s, pos: { ...s.pos }, vel: { ...s.vel } })),
  puck: { ...m.puck, pos: { ...m.puck.pos }, vel: { ...m.puck.vel } },
});

/** Remembers the last seconds of a match so that a goal can be shown again. Never touches the match. */
export class Recorder {
  private frames: Frame[] = [];

  reset() {
    this.frames = [];
  }

  record(m: MatchState) {
    if (m.phase !== 'play' && m.phase !== 'goal') return void (this.frames = []);
    // The celebration is not part of the replay and must not push the build-up out.
    if (this.frames.length > AFTER && this.frames[this.frames.length - 1 - AFTER].phase === 'goal') return;
    this.frames.push(copy(m));
    if (this.frames.length > LENGTH) this.frames.shift();
  }

  /** The last goal as a list of match states, or null when too little was recorded. */
  cut(m: MatchState): MatchState[] | null {
    const line = this.frames.findIndex((f) => f.phase === 'goal');
    if (line < 40) return null;
    return this.frames.slice(Math.max(0, line - SHOWN), line + AFTER).map((f) => ({ ...m, ...f, phase: 'play', events: [] }));
  }
}
