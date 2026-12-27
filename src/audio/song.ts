/** Our own little organ tune after a goal: two calls and an answer. Seconds and Hertz. */
export interface Note {
  at: number;
  seconds: number;
  pitch: number;
}

const BEAT = 0.17;
const semitone = (n: number) => 261.63 * 2 ** (n / 12); // above middle C
const note = (beat: number, beats: number, n: number): Note => ({ at: 0.35 + beat * BEAT, seconds: beats * BEAT * 0.92, pitch: semitone(n) });

export const GOAL_SONG: Note[] = [
  note(0, 1, 7), note(1, 1, 7), note(2, 2, 12),
  note(4, 1, 9), note(5, 1, 9), note(6, 2, 14),
  note(8, 1, 16), note(9, 1, 14), note(10, 1, 12), note(11, 4, 19),
  // the left hand
  note(2, 2, 0), note(2, 2, 4), note(6, 2, 2), note(6, 2, 5), note(11, 4, 0), note(11, 4, 7),
];
