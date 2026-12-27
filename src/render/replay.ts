import type { Angle } from './director';
import type { MatchState, Phase, Skater } from '../sim/types';

const LENGTH = 200; // ticks kept: a good three seconds
const SHOWN = 135; // ticks shown before the puck crosses the line
const AFTER = 30; // and after it

/** The build-up first, then the goal itself again, slower and from behind the net. Ticks count from the puck crossing the line. */
const TAKES = [
  { angle: 'corner', from: -SHOWN, to: 12, speed: 0.62 },
  { angle: 'net', from: -42, to: AFTER - 1, speed: 0.34 },
] as const satisfies { angle: Angle; from: number; to: number; speed: number }[];

export interface Moment {
  at: number; // position in the recorded frames, with a fraction
  angle: Angle;
  t: number; // seconds since the cut
  speed: number;
}

const lengths = (frames: number) => TAKES.map(({ from, to, speed }) => (to - Math.max(from, AFTER - frames)) / 60 / speed);

/** Seconds the replay of so many recorded frames takes. */
export const replayLength = (frames: number) => lengths(frames).reduce((a, b) => a + b, 0);

/** Which recorded frame to show after `t` seconds, and from where. */
export function replayMoment(frames: number, t: number): Moment {
  const line = frames - AFTER;
  const [first] = lengths(frames);
  const i = t < first ? 0 : 1;
  const { angle, from, to, speed } = TAKES[i];
  const since = t - (i ? first : 0);
  return { at: Math.min(line + to, Math.max(0, line + from) + since * 60 * speed), angle, t: since, speed };
}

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
